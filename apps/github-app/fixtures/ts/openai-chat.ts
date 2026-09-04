import { OpenAI } from "openai";
const client = new OpenAI();

// Fixture for chat.completions.create with prompt→messages migration testing
export async function legacyPrompt() {
  // Old style that should be migrated: prompt -> messages
  const resp = await client.completions.create({
    model: "gpt-3.5-turbo",
    prompt: "Hello world",
    temperature: 0.9,
  } as any);
  return resp;
}

export async function modernChat() {
  const resp = await client.chat.completions.create({
    model: "gpt-4",
    messages: [{ role: "user", content: "Hello" }],
    temperature: 0.7,
  });
  return resp;
}
