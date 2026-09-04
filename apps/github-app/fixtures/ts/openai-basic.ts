import { OpenAI } from "openai";

const client = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

// Basic chat completions — Phase 3/7/10 fixture
export async function basicChat() {
  const resp = await client.chat.completions.create({
    model: "gpt-4o-mini",
    messages: [{ role: "user", content: "Hello" }],
    temperature: 0.7,
  });
  return resp.choices[0].message.content;
}
