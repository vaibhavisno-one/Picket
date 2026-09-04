import OpenAI from "openai";
const client = new OpenAI();

// Legacy completions.create — should be migrated to chat.completions.create
export async function oldCompletion(prompt: string) {
  return client.completions.create({
    model: "gpt-3.5-turbo",
    prompt,
  } as any);
}
