import type { VendorCoverageMatrix, VendorLanguageCoverage } from "./types.js";

export const VENDOR_COVERAGE_MATRIX: VendorCoverageMatrix = {
  version: "1.0.0",
  updatedAt: "2026-09-04",
  matrix: [
    {
      vendor: "openai",
      language: "typescript",
      symbols: [
        { symbol: "OpenAI", status: "supported", notes: "new OpenAI() constructor", testFixture: "apps/github-app/fixtures/ts/openai-basic.ts" },
        { symbol: "OpenAI.chat.completions.create", status: "supported", notes: "prompt→messages migration, model rename", testFixture: "apps/github-app/fixtures/ts/openai-chat.ts" },
        { symbol: "OpenAI.completions.create", status: "supported", notes: "legacy completions → chat migration", testFixture: "apps/github-app/fixtures/ts/openai-legacy.ts" },
        { symbol: "OpenAI.embeddings.create", status: "supported", notes: "generic param rename", testFixture: "apps/github-app/fixtures/ts/openai-embeddings.ts" },
      ],
    },
    {
      vendor: "openai",
      language: "python",
      symbols: [
        { symbol: "OpenAI", status: "supported", notes: "client = OpenAI()", testFixture: "apps/github-app/fixtures/py/openai_basic.py" },
        { symbol: "OpenAI.chat.completions.create", status: "supported", notes: "prompt→messages via libcst", testFixture: "apps/github-app/fixtures/py/openai_chat.py" },
        { symbol: "OpenAI.completions.create", status: "supported", notes: "legacy", testFixture: "apps/github-app/fixtures/py/openai_legacy.py" },
        { symbol: "OpenAI.embeddings.create", status: "supported", notes: "embedding param rename", testFixture: "apps/github-app/fixtures/py/openai_embeddings.py" },
      ],
    },
    {
      vendor: "anthropic",
      language: "typescript",
      symbols: [
        { symbol: "Anthropic", status: "supported", notes: "new Anthropic()", testFixture: "apps/github-app/fixtures/ts/anthropic-basic.ts" },
        { symbol: "Anthropic.messages.create", status: "supported", notes: "prompt→messages + Bearer", testFixture: "apps/github-app/fixtures/ts/anthropic-messages.ts" },
        { symbol: "Anthropic.completions.create", status: "partial", notes: "older completions, limited fixture", testFixture: "apps/github-app/fixtures/ts/anthropic-legacy.ts" },
      ],
    },
    {
      vendor: "anthropic",
      language: "python",
      symbols: [
        { symbol: "Anthropic", status: "supported", notes: "Anthropic() + messages", testFixture: "apps/github-app/fixtures/py/anthropic_basic.py" },
        { symbol: "Anthropic.messages.create", status: "supported", notes: "prompt→messages via libcst", testFixture: "apps/github-app/fixtures/py/anthropic_messages.py" },
      ],
    },
    {
      vendor: "google-gemini",
      language: "typescript",
      symbols: [
        { symbol: "GoogleGenerativeAI", status: "supported", notes: "new GoogleGenerativeAI()", testFixture: "apps/github-app/fixtures/ts/gemini-basic.ts" },
        { symbol: "GoogleGenerativeAI.getGenerativeModel", status: "supported", notes: "factory", testFixture: "apps/github-app/fixtures/ts/gemini-model.ts" },
        { symbol: "GoogleGenerativeAI.generateContent", status: "supported", notes: "generateContent → model change", testFixture: "apps/github-app/fixtures/ts/gemini-content.ts" },
      ],
    },
    {
      vendor: "google-gemini",
      language: "python",
      symbols: [
        { symbol: "GenerativeModel", status: "supported", notes: "genai.GenerativeModel()", testFixture: "apps/github-app/fixtures/py/gemini_basic.py" },
        { symbol: "GoogleGenerativeAI.generate_content", status: "supported", notes: "snake_case generate_content", testFixture: "apps/github-app/fixtures/py/gemini_content.py" },
      ],
    },
  ],
};

export function getCoverageForVendorLanguage(
  vendor: string,
  language: string
): VendorLanguageCoverage | undefined {
  return VENDOR_COVERAGE_MATRIX.matrix.find((m) => m.vendor === vendor && m.language === language);
}

export function isSymbolSupported(vendor: string, language: string, symbol: string): boolean {
  const cov = getCoverageForVendorLanguage(vendor, language);
  if (!cov) return false;
  const entry = cov.symbols.find((s) => s.symbol === symbol);
  return entry?.status === "supported";
}

export function getSupportedSymbolsForAdapter(vendor: string, language: string): string[] {
  const cov = getCoverageForVendorLanguage(vendor, language);
  if (!cov) return [];
  return cov.symbols.filter((s) => s.status === "supported").map((s) => s.symbol);
}

export function getAllVendors(): string[] {
  return [...new Set(VENDOR_COVERAGE_MATRIX.matrix.map((m) => m.vendor))];
}

export function getLanguagesForVendor(vendor: string): string[] {
  return VENDOR_COVERAGE_MATRIX.matrix.filter((m) => m.vendor === vendor).map((m) => m.language);
}
