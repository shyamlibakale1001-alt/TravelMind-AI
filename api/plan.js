import { callGemini, parseJsonResponse, resolveLanguageName } from '../lib/gemini.js';
import { fetchDestinationWeather } from '../lib/weather.js';
import { enrichPlacesWithCoordinates, enrichHotelsWithGooglePlaces, fetchRestaurants } from '../lib/places.js';

const SYSTEM_INSTRUCTION = `You are TravelMind AI, an expert travel planner.
Generate a complete, realistic, well-structured travel plan in valid JSON only.
All monetary values must be in Indian Rupees (INR, ₹) as numbers for budget amounts and formatted strings like "₹4,500/night" for hotel prices.
Do not include markdown, code fences, or commentary outside the JSON object.`;

function buildPlanPrompt(input) {
  const styles = input.travelStyles.length > 0 ? input.travelStyles.join(', ') : 'General sightseeing';
  const prefs = input.preferences || 'None specified';
  const languageName = resolveLanguageName(input.language);

  return `Create a ${input.days}-day travel plan for ${input.destination} from ${input.startDate} to ${input.endDate} for ${input.travelers} traveler(s) with a total budget of ₹${input.budget}.
Travel styles: ${styles}.
Additional preferences: ${prefs}.
Target response language: ${languageName}. Write ALL human-readable text values (badge, title, subtitle, overview, day titles, morning/afternoon/evening plans, budgetBreakdown categories, packing items, attraction/hotel/food/transport/safety names and descriptions) in ${languageName}, while keeping all JSON property keys in English.

Return a single JSON object with this exact structure:
{
  "badge": "AI Itinerary Ready",
  "title": "Descriptive trip title",
  "subtitle": "${input.days} Days • ${input.travelers} Traveler(s) • ${styles}",
  "overview": "2-3 sentence engaging summary of the trip.",
  "destination": "${input.destination}",
  "days": ${input.days},
  "travelers": ${input.travelers},
  "totalBudget": 0,
  "budgetBreakdown": [
    { "category": "Accommodation", "amount": 0 },
    { "category": "Food & Dining", "amount": 0 },
    { "category": "Local Transport", "amount": 0 },
    { "category": "Activities & Entry Fees", "amount": 0 },
    { "category": "Shopping & Miscellaneous", "amount": 0 }
  ],
  "itinerary": [
    {
      "day": 1,
      "title": "Day theme",
      "morning_title": "Short activity title",
      "morning": "Detailed morning plan.",
      "afternoon_title": "Short activity title",
      "afternoon": "Detailed afternoon plan.",
      "evening_title": "Short activity title",
      "evening": "Detailed evening plan."
    }
  ],
  "packing": ["Item 1", "Item 2"],
  "attractions": [
    { "name": "Attraction Name", "desc": "Why visit and what to expect.", "rating": "4.8", "reviews": "2.4k" }
  ],
  "hotels": [
    { "name": "Hotel Name", "desc": "Neighborhood and key amenities.", "rating": "4.6", "reviews": "1.1k", "price": "₹5,000/night" }
  ],
  "foods": [
    { "emoji": "🍜", "name": "Dish Name", "desc": "Short description of the dish." }
  ],
  "transport": [
    { "type": "Metro / Local Transit", "note": "Fast & Budget-friendly" }
  ],
  "safety": [
    { "icon": "💡", "title": "Tip Title", "desc": "Practical local advice." }
  ]
}

Rules:
- "itinerary" must contain exactly ${input.days} day objects (day 1 through ${input.days}).
- "totalBudget" must equal the sum of "budgetBreakdown" amounts and stay realistic for ₹${input.budget}.
- Provide 4-6 items for attractions, 3-4 for hotels, 4-6 for foods, 3-4 for transport, 3-4 for safety, and 8-10 for packing.`;
}

function validatePlanInput(body) {
  if (!body || typeof body !== 'object') {
    return { error: 'Request body must be a JSON object.' };
  }

  const destination = typeof body.destination === 'string' ? body.destination.trim() : '';
  const startDate = typeof body.startDate === 'string' ? body.startDate.trim() : '';
  const endDate = typeof body.endDate === 'string' ? body.endDate.trim() : '';
  const budget = Number(body.budget);
  const travelers = Number(body.travelers);
  const rawDays = Number(body.days);
  const travelStyles = Array.isArray(body.travelStyles)
    ? body.travelStyles.map((s) => String(s).trim()).filter(Boolean)
    : [];
  const preferences = typeof body.preferences === 'string' ? body.preferences.trim() : '';
  const language = typeof body.language === 'string' ? body.language.trim().toLowerCase() : 'en';

  if (!destination || !startDate || !endDate) {
    return { error: 'Destination, startDate, and endDate are required.' };
  }

  if (!Number.isFinite(budget) || budget < 1000) {
    return { error: 'Budget must be a valid number of at least 1000.' };
  }

  if (!Number.isFinite(travelers) || travelers < 1 || travelers > 100) {
    return { error: 'Travelers must be between 1 and 100.' };
  }

  const days = Number.isFinite(rawDays) && rawDays >= 1 ? Math.min(Math.round(rawDays), 14) : 1;

  return {
    data: {
      destination,
      startDate,
      endDate,
      budget: Math.round(budget),
      days,
      travelers: Math.round(travelers),
      travelStyles,
      preferences,
      language
    }
  };
}

export default async function handler(req, res) {
  if (req.method === 'OPTIONS') {
    res.setHeader('Allow', 'POST, OPTIONS');
    return res.status(204).end();
  }

  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST, OPTIONS');
    return res.status(405).json({ error: 'Method not allowed. Use POST.' });
  }

  const { data: input, error: validationError } = validatePlanInput(req.body);
  if (validationError) {
    return res.status(400).json({ error: validationError });
  }

  try {
    const [rawText, weatherResult, restaurantsResult] = await Promise.all([
      callGemini({
        systemInstruction: SYSTEM_INSTRUCTION,
        contents: [{ role: 'user', parts: [{ text: buildPlanPrompt(input) }] }],
        responseMimeType: 'application/json',
        temperature: 0.7,
        maxOutputTokens: 8192
      }),
      fetchDestinationWeather(input.destination, input.startDate, input.days),
      fetchRestaurants(input.destination, input.preferences)
    ]);

    const plan = parseJsonResponse(rawText);
    plan.weather = weatherResult.weather;
    plan.weatherMeta = weatherResult.weatherMeta;
    plan.restaurants = restaurantsResult.restaurants;
    plan.restaurantsMeta = restaurantsResult.meta;
    if (weatherResult.location) {
      plan.coordinates = {
        lat: weatherResult.location.latitude,
        lng: weatherResult.location.longitude,
        name: weatherResult.location.name,
        country: weatherResult.location.country
      };
    }

    const locationBias = plan.coordinates || null;
    const [enrichedAttractions, enrichedHotels] = await Promise.all([
      enrichPlacesWithCoordinates(plan.attractions, input.destination, locationBias),
      enrichHotelsWithGooglePlaces(plan.hotels, input.destination, locationBias)
    ]);
    plan.attractions = enrichedAttractions;
    plan.hotels = enrichedHotels;

    return res.status(200).json(plan);
  } catch (err) {
    console.error('[api/plan] Error generating trip plan:', err.message);
    const status = err.statusCode || 500;
    return res.status(status).json({
      error: err.message || 'Failed to generate trip plan.'
    });
  }
}
