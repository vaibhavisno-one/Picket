import { GoogleGenerativeAI } from "@google/generative-ai";
const ai = new GoogleGenerativeAI("test");
const model = ai.getGenerativeModel({ model: "gemini-1.0-pro" });

export async function generate() {
  return model.generateContent("Hello world");
}

export async function generateStream() {
  return model.generateContentStream("Hello world");
}
