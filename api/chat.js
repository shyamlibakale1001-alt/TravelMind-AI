import { callGemini, resolveLanguageName } from '../lib/gemini.js';

const CHAT_SYSTEM_INSTRUCTION = `You are the TravelMind AI Assistant, a helpful, concise travel advisor.
You help users refine their itinerary, adjust budgets, find vegetarian or local restaurants, suggest attractions, and answer travel questions.
Keep responses clear, practical, and friendly (under 180 words unless detailed day-by-day suggestions are requested).
Use Indian Rupees (₹) when discussing budgets if the user's trip is priced in INR.`;

function buildContextSummary(tripContext) {
  if (!tripContext || !tripContext.formData) {
    return 'No trip has been generated yet by the user.';
  }

  const { formData, travelPlan } = tripContext;
  const summaryParts = [
    `Destination: ${formData.destination || 'Unknown'}`,
    `Dates: ${formData.startDate || '?'} to ${formData.endDate || '?'} (${formData.days || '?'} days)`,
    `Budget: ₹${formData.budget || '?'}`,
    `Travelers: ${formData.travelers || '?'}`,
    `Styles: ${(formData.travelStyles || []).join(', ') || 'General'}`
  ];

  if (formData.preferences) {
    summaryParts.push(`Preferences: ${formData.preferences}`);
  }

  if (travelPlan?.title) {
    summaryParts.push(`Generated Plan Title: ${travelPlan.title}`);
  }

  if (Array.isArray(travelPlan?.itinerary) && travelPlan.itinerary.length > 0) {
    const dayTitles = travelPlan.itinerary
      .slice(0, 10)
      .map((d, idx) => `Day ${d.day || idx + 1}: ${d.title || ''}`)
      .join(' | ');
    summaryParts.push(`Itinerary Overview: ${dayTitles}`);
  }

  return summaryParts.join('\n');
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

  const body = req.body || {};
  const message = typeof body.message === 'string' ? body.message.trim() : '';

  if (!message) {
    return res.status(400).json({ error: 'A non-empty message is required.' });
  }

  const history = Array.isArray(body.history) ? body.history.slice(-10) : [];
  const languageCode = typeof body.language === 'string' ? body.language.trim().toLowerCase() : 'en';
  const languageName = resolveLanguageName(languageCode);
  const contextSummary = buildContextSummary(body.tripContext);

  const systemInstruction = `${CHAT_SYSTEM_INSTRUCTION}\nAlways reply in ${languageName}.`;

  const contents = [
    {
      role: 'user',
      parts: [{ text: `Current trip context:\n${contextSummary}` }]
    },
    {
      role: 'model',
      parts: [{ text: 'Understood. I will tailor my travel assistance to this trip context.' }]
    }
  ];

  for (const item of history) {
    if (!item || typeof item.content !== 'string' || !item.content.trim()) continue;
    contents.push({
      role: item.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: item.content.trim() }]
    });
  }

  contents.push({
    role: 'user',
    parts: [{ text: message }]
  });

  try {
    const reply = await callGemini({
      systemInstruction,
      contents,
      responseMimeType: 'text/plain',
      temperature: 0.7,
      maxOutputTokens: 1024
    });

    return res.status(200).json({ reply });
  } catch (err) {
    console.error('[api/chat] Error handling chat message:', err.message);
    const status = err.statusCode || 500;
    return res.status(status).json({
      error: err.message || 'Failed to get AI response.'
    });
  }
}
