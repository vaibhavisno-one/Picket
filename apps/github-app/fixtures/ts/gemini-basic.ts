import { GoogleGenerativeAI } from "@google/generative-ai";

const ai = new GoogleGenerativeAI(process.env.GEMINI_API_KEY!);
const model = ai.getGenerativeModel({ model: "gemini-1.5-flash" });

export async function basicGemini() {
  const result = await model.generateContent("Hello");
  return result.response.text();
}
