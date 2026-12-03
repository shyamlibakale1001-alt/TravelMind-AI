import { callGemini, parseJsonResponse, resolveLanguageName } from '../lib/gemini.js';

const COMMONS_API_URL = 'https://commons.wikimedia.org/w/api.php';

const SYSTEM_INSTRUCTION = `You are TravelMind AI, a visual travel discovery expert.
Recommend 4 to 6 real travel destinations that match the user's description and preferences.
Return valid JSON only, with no markdown fences or commentary.`;

function buildDiscoverPrompt({ query, preferences, language }) {
  const languageName = resolveLanguageName(language);
  const prefList = preferences.length > 0 ? preferences.join(', ') : 'Any';
  const userDesc = query || 'Inspiring travel destinations';

  return `User description: "${userDesc}"
Selected preferences: ${prefList}
Target language for descriptions: ${languageName}

Return a JSON object with this exact structure:
{
  "destinations": [
    {
      "name": "Destination Name (in ${languageName})",
      "location": "Country or Region (in ${languageName})",
      "plannerQuery": "Destination, Country (in English or standard map name for trip planning)",
      "imageSearchQuery": "Concise English landscape/travel photo search query, e.g. 'Santorini Greece sunset' or 'Kyoto Japan temple'",
      "description": "2-sentence overview of what makes this destination special (in ${languageName}).",
      "matchReason": "1-2 sentences explaining why it matches the user's preferences (in ${languageName})."
    }
  ]
}

Rules:
- Recommend 4 to 6 diverse, real destinations.
- Keep "imageSearchQuery" in English (2-4 words) so image search returns accurate scenic photography.
- Write "name", "location", "description", and "matchReason" in ${languageName}.`;
}

async function fetchDestinationImage(searchQuery) {
  if (!searchQuery) return null;
  try {
    const params = new URLSearchParams({
      action: 'query',
      generator: 'search',
      gsrnamespace: '6',
      gsrsearch: `${searchQuery} filetype:bitmap`,
      gsrlimit: '5',
      prop: 'imageinfo',
      iiprop: 'url|mime',
      iiurlwidth: '800',
      format: 'json'
    });

    const res = await fetch(`${COMMONS_API_URL}?${params.toString()}`, {
      headers: {
        'User-Agent': 'TravelMindAI/1.0 (https://github.com/travelmind-ai)'
      }
    });

    if (!res.ok) return null;
    const data = await res.json().catch(() => null);
    const pages = Object.values(data?.query?.pages || {});

    for (const page of pages) {
      const title = (page.title || '').toLowerCase();
      if (title.includes('map') || title.includes('flag') || title.includes('logo')) continue;
      const info = page.imageinfo?.[0];
      if (!info) continue;
      if (info.mime && !['image/jpeg', 'image/png', 'image/webp'].includes(info.mime)) continue;
      if (info.thumburl || info.url) {
        return info.thumburl || info.url;
      }
    }

    return null;
  } catch (err) {
    console.warn('[api/discover] Image lookup failed:', err.message);
    return null;
  }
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
  const query = typeof body.query === 'string' ? body.query.trim() : '';
  const preferences = Array.isArray(body.preferences)
    ? body.preferences.map((p) => String(p).trim()).filter(Boolean)
    : [];
  const language = typeof body.language === 'string' ? body.language.trim().toLowerCase() : 'en';

  if (!query && preferences.length === 0) {
    return res.status(400).json({ error: 'Please describe your ideal destination or select at least one preference.' });
  }

  try {
    const rawText = await callGemini({
      systemInstruction: SYSTEM_INSTRUCTION,
      contents: [{ role: 'user', parts: [{ text: buildDiscoverPrompt({ query, preferences, language }) }] }],
      responseMimeType: 'application/json',
      temperature: 0.8,
      maxOutputTokens: 4096
    });

    const parsed = parseJsonResponse(rawText);
    const rawList = Array.isArray(parsed?.destinations) ? parsed.destinations.slice(0, 6) : [];

    const destinations = await Promise.all(
      rawList.map(async (dest) => {
        const searchTerms = dest.imageSearchQuery || `${dest.plannerQuery || dest.name}`;
        const imageUrl = await fetchDestinationImage(searchTerms);
        return {
          name: dest.name || 'Destination',
          location: dest.location || '',
          plannerQuery: dest.plannerQuery || dest.name || '',
          description: dest.description || '',
          matchReason: dest.matchReason || '',
          imageUrl
        };
      })
    );

    return res.status(200).json({ destinations });
  } catch (err) {
    console.error('[api/discover] Error:', err.message);
    const status = err.statusCode || 500;
    return res.status(status).json({
      error: err.message || 'Failed to discover destinations.'
    });
  }
}
