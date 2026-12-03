/**
 * Shared Google Gemini API client for TravelMind AI serverless functions.
 * Reads credentials exclusively from process.env.GEMINI_API_KEY.
 */

const DEFAULT_MODEL = 'gemini-3.5-flash-lite';
const GEMINI_API_BASE = 'https://generativelanguage.googleapis.com/v1beta/models';

const LANGUAGE_NAMES = {
  en: 'English',
  hi: 'Hindi',
  mr: 'Marathi',
  es: 'Spanish',
  fr: 'French',
  de: 'German'
};

export function resolveLanguageName(code) {
  return LANGUAGE_NAMES[code] || 'English';
}

export async function callGemini({
  systemInstruction,
  contents,
  responseMimeType = 'text/plain',
  temperature = 0.7,
  maxOutputTokens = 8192
}) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    const err = new Error('Server configuration error: GEMINI_API_KEY is not set.');
    err.statusCode = 500;
    throw err;
  }

  const rawModel = (process.env.GEMINI_MODEL || DEFAULT_MODEL).trim();
  const model = rawModel.replace(/^models\//, '');
  const endpoint = `${GEMINI_API_BASE}/${encodeURIComponent(model)}:generateContent`;

  const payload = {
    contents,
    generationConfig: {
      temperature,
      maxOutputTokens,
      responseMimeType
    }
  };

  if (systemInstruction) {
    payload.systemInstruction = {
      parts: [{ text: systemInstruction }]
    };
  }

  const response = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-goog-api-key': apiKey
    },
    body: JSON.stringify(payload)
  });

  const result = await response.json().catch(() => null);

  if (!response.ok) {
    const apiMessage = result?.error?.message || `Gemini API error (${response.status})`;
    const err = new Error(apiMessage);
    err.statusCode = response.status >= 500 ? 502 : response.status;
    throw err;
  }

  const candidate = result?.candidates?.[0];
  const text = candidate?.content?.parts
    ?.map((part) => part.text || '')
    .join('')
    .trim();

  if (!text) {
    const reason = candidate?.finishReason || 'EMPTY_RESPONSE';
    const err = new Error(`Gemini returned no content (reason: ${reason}).`);
    err.statusCode = 502;
    throw err;
  }

  return text;
}

export function parseJsonResponse(rawText) {
  const trimmed = rawText.trim();
  const fencedMatch = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  const jsonString = fencedMatch ? fencedMatch[1].trim() : trimmed;
  return JSON.parse(jsonString);
}
