import dotenv from 'dotenv';
dotenv.config();

export async function generateEventDescription(inputData, customClient = null) {
  const { title, location, notes } = inputData || {};
  const prompt = `Generate a club event description for: Title: ${title}, Location: ${location}, Notes: ${notes || 'None'}.`;

  const fallbackDescription = `Join us for ${title || 'our club event'} at ${location || 'campus'}! ${notes || ''}`.trim();

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey && !customClient) {
    return fallbackDescription;
  }

  const modelName = process.env.MODEL_NAME || 'gemini-3.5-flash-lite';

  const clientToUse = customClient || (async (body, signal) => {
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${modelName}:generateContent`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey
      },
      body: JSON.stringify(body),
      signal
    });
    if (!res.ok) {
      throw new Error(`API error: ${res.status}`);
    }
    return await res.json();
  });

  const controller = new AbortController();
  const timeoutMs = 5000;
  let timer;

  const timeoutPromise = new Promise((_, reject) => {
    timer = setTimeout(() => {
      controller.abort();
      reject(new Error('Model request timed out'));
    }, timeoutMs);
    if (timer.unref) timer.unref();
  });

  let result;
  try {
    const requestBody = {
      contents: [
        {
          parts: [{ text: prompt }]
        }
      ]
    };

    const responsePromise = clientToUse(requestBody, controller.signal);
    const data = await Promise.race([responsePromise, timeoutPromise]);

    const generatedText = data?.candidates?.[0]?.content?.parts?.[0]?.text;

    if (typeof generatedText === 'string' && generatedText.trim().length >= 5 && generatedText.trim().length <= 2000) {
      result = generatedText.trim();
    } else {
      result = fallbackDescription;
    }
  } catch (err) {
    result = fallbackDescription;
  } finally {
    clearTimeout(timer);
  }
  return result;
}
