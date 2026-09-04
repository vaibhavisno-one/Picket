import Anthropic from "@anthropic-ai/sdk";
const client = new Anthropic({ apiKey: "test" });

// Test prompt->messages and Bearer prefix
export async function withPrompt() {
  return (client as any).messages.create({
    model: "claude-2",
    prompt: "Hello",
  });
}

export async function withMessages() {
  return client.messages.create({
    model: "claude-3-opus-20240229",
    messages: [{ role: "user", content: "Hello" }],
  });
}
