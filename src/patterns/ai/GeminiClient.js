const axios = require('axios');
const env = require('../../config/env');


// Thin adapter around Gemini's REST API. The key is sent as a header only and is never logged.
async function generateJson({ system, user }) {
  if (!env.GEMINI_API_KEY) throw new Error('GEMINI_API_KEY is not set');
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${env.GEMINI_MODEL}:generateContent`;

  let data;
  try {
    ({ data } = await axios.post(
      url,
      {
        systemInstruction: { parts: [{ text: system }] },
        contents: [{ role: 'user', parts: [{ text: user }] }],
        generationConfig: {
          responseMimeType: 'application/json',
          maxOutputTokens: 2048,
          temperature: 0.2,
          // Gemini 2.5 Flash spends output tokens on hidden thinking by default, which can cut the JSON short.
          thinkingConfig: { thinkingBudget: 0 },
        },
      },
      { headers: { 'x-goog-api-key': env.GEMINI_API_KEY }, timeout: 15000 },
    ));
  } catch (err) {
    // Axios errors include the request headers, which contain the key. Rethrow only the status and a short message.
    const status = err.response ? err.response.status : undefined;
    const safe = new Error(`Gemini request failed${status ? ` with HTTP ${status}` : ''}`);
    safe.status = status;
    throw safe;
  }

  const candidate = data && data.candidates && data.candidates[0];
  const text = ((candidate && candidate.content && candidate.content.parts) || [])
    .map((p) => p.text || '')
    .join('')
    .trim();
  if (!text) throw new Error(`empty AI response${candidate && candidate.finishReason ? ` (${candidate.finishReason})` : ''}`);

  // Some models wrap JSON in ```json fences even when asked not to.
  return text.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim();
}

module.exports = { generateJson };