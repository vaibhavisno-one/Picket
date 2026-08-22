import { db } from "../src/index.js";

async function main() {
  console.log("Seeding database...");

  // Seed vendors
  const vendors = [
    {
      name: "openai",
      displayName: "OpenAI",
      packageNames: ["openai"],
      repoUrl: "https://github.com/openai/openai-node",
      releaseSources: {
        github: { owner: "openai", repo: "openai-node" },
        npm: { packageName: "openai" },
        pypi: { packageName: "openai" },
      },
    },
    {
      name: "anthropic",
      displayName: "Anthropic",
      packageNames: ["@anthropic-ai/sdk"],
      repoUrl: "https://github.com/anthropics/anthropic-sdk-typescript",
      releaseSources: {
        github: { owner: "anthropics", repo: "anthropic-sdk-typescript" },
        npm: { packageName: "@anthropic-ai/sdk" },
        pypi: { packageName: "anthropic" },
      },
    },
    {
      name: "google-gemini",
      displayName: "Google Gemini",
      packageNames: ["@google/generative-ai"],
      repoUrl: "https://github.com/google/generative-ai-js",
      releaseSources: {
        github: { owner: "google", repo: "generative-ai-js" },
        npm: { packageName: "@google/generative-ai" },
        pypi: { packageName: "google-generativeai" },
      },
    },
  ];

  for (const vendor of vendors) {
    await db.vendor.upsert({
      where: { name: vendor.name },
      create: vendor,
      update: vendor,
    });
    console.log(`Seeded vendor: ${vendor.name}`);
  }

  console.log("Database seeded successfully!");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await db.$disconnect();
  });