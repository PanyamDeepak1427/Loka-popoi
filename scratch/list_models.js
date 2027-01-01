
const GEMINI_API_KEY = process.env.GEMINI_API_KEY || "your_gemini_api_key_here";

async function listModels() {
  const url = `https://generativelanguage.googleapis.com/v1beta/models?key=${GEMINI_API_KEY}`;
  try {
    const response = await fetch(url);
    const data = await response.json();
    const names = data.models
      .filter(m => m.supportedGenerationMethods.includes('generateContent'))
      .map(m => m.name);
    console.log(names.join('\n'));
  } catch (error) {
    console.error("Error listing models:", error);
  }
}

listModels();
