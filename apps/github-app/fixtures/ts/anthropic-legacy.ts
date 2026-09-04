import Anthropic from "@anthropic-ai/sdk";
const client = new Anthropic({ apiKey: "test" });

// Legacy completions
export async function legacyCompletion() {
  return (client as any).completions.create({
    model: "claude-2",
    prompt: "hi",
    max_tokens_to_sample: 100,
  });
}
