const axios = require('axios');
const env = require('../../config/env');

// Thin adapter around Gemini's REST API. Key is read from env and sent as a header only.
async function generateJson({ system, user }) {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${env.GEMINI_MODEL}:generateContent`;
  const { data } = await axios.post(
    url,
    {
      systemInstruction: { parts: [{ text: system }] },
      contents: [{ role: 'user', parts: [{ text: user }] }],
      generationConfig: { responseMimeType: 'application/json', maxOutputTokens: 600, temperature: 0.2 },
    },
    { headers: { 'x-goog-api-key': env.GEMINI_API_KEY }, timeout: 8000 },
  );
  const text = data && data.candidates && data.candidates[0] && data.candidates[0].content && data.candidates[0].content.parts[0].text;
  if (!text) throw new Error('empty AI response');
  return text;
}
module.exports = { generateJson };
