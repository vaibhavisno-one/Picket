import { GoogleGenerativeAI } from "@google/generative-ai";
const ai = new GoogleGenerativeAI("test-key");

export function createModel() {
  // Test factory: getGenerativeModel -> GenerativeModel instance
  const model = ai.getGenerativeModel({ model: "gemini-1.0-pro" });
  return model;
}

export async function upgradedModel() {
  const model = ai.getGenerativeModel({ model: "gemini-1.5-flash" });
  return model.generateContent("test");
}
