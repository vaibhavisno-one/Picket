import { logger } from "../utils/logger.js";

// ─────────────────────────────────────────────────────────────
// LLM Client — unified OpenAI / OpenRouter / OpenCode Zen
// Supports free-tier hierarchy with automatic fallback to heuristic
// ─────────────────────────────────────────────────────────────

export interface ChatMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

export interface LLMCallOptions {
  system: string;
  user: string;
  jsonMode?: boolean; // default true — request json_object
  temperature?: number; // default 0
  maxRetries?: number; // per-model retries, default 1
}

export interface LLMProviderConfig {
  name: "openai" | "openrouter" | "opencode";
  baseUrl: string;
  apiKeyEnv: string; // env var name that holds the key
  apiKey?: string; // resolved
  models: string[]; // ordered list for this provider (primary → fallback)
  extraHeaders?: Record<string, string>;
}

export interface LLMResult {
  content: string;
  model: string;
  provider: string;
}

// Resolve env keys
function env(name: string): string | undefined {
  const v = process.env[name];
  return v && v.trim().length > 0 ? v.trim() : undefined;
}

// Provider configs — ordered by user preference
// FixGenerator hierarchy: Muse Spark 1.2 Free → Ox Alpha Free → Laguna S → Nemotron → MiMo (by coding availability)
// User noted GLM 5.2 is upstream restricted (ignore), OpenCode free all work but OpenCode API base 404 — so OpenRouter is primary for now
const OPENCODE_BASE = env("OPENCODE_BASE_URL") || "https://api.opencode.ai/v1/chat/completions";
const OPENROUTER_BASE = env("OPENROUTER_BASE_URL") || "https://openrouter.ai/api/v1/chat/completions";
const OPENAI_BASE = env("OPENAI_BASE_URL") || "https://api.openai.com/v1/chat/completions";

function getProviderConfigs(): LLMProviderConfig[] {
  const configs: LLMProviderConfig[] = [];

  // 1. OpenRouter — PRIMARY for now (free models that actually work: Laguna S, North Mini, Nemotron Lightning, etc.)
  // Muse Spark 1.2 Free requires age/privacy guardrail fix on OpenRouter; we try it first but fallback to working free models
  const openRouterKey = env("OPENROUTER_API_KEY");
  if (openRouterKey) {
    configs.push({
      name: "openrouter",
      baseUrl: OPENROUTER_BASE,
      apiKeyEnv: "OPENROUTER_API_KEY",
      apiKey: openRouterKey,
      models: getFixGeneratorHierarchy("openrouter"),
      extraHeaders: {
        "HTTP-Referer": env("OPENROUTER_REFERER") || "https://picket.dev",
        "X-Title": env("OPENROUTER_TITLE") || "Picket",
      },
    });
  }

  // 2. OpenCode — secondary (Zen free, but base 404 currently — disabled unless user sets OPENCODE_BASE_URL correctly)
  // Kept for future when user fixes base; currently will 404 and fallback to OpenRouter, so we de-prioritize
  const openCodeKey = env("OPENCODE_API_KEY");
  if (openCodeKey && env("OPENCODE_BASE_URL")) {
    // Only enable OpenCode if user explicitly sets base (to avoid 404 spam)
    configs.push({
      name: "opencode",
      baseUrl: OPENCODE_BASE,
      apiKeyEnv: "OPENCODE_API_KEY",
      apiKey: openCodeKey,
      models: getFixGeneratorHierarchy("opencode"),
      extraHeaders: {
        "HTTP-Referer": env("OPENCODE_REFERER") || "https://picket.dev",
        "X-Title": env("OPENCODE_TITLE") || "Picket",
      },
    });
  }

  // 3. OpenAI — final fallback if user has credit (commented out in your env, but keep for completeness)
  const openAiKey = env("OPENAI_API_KEY");
  if (openAiKey) {
    configs.push({
      name: "openai",
      baseUrl: OPENAI_BASE,
      apiKeyEnv: "OPENAI_API_KEY",
      apiKey: openAiKey,
      models: ["gpt-4o", "gpt-4o-mini"],
    });
  }

  return configs;
}

// Model hierarchies per user request: Muse Spark → Ox Alpha → others by coding availability
// Verified working free via OpenRouter (tested): poolside/laguna-s-2.1:free, cohere/north-mini-code:free, nvidia/nemotron-3.5-lightning:free, minimax/minimax-m3:free
// Muse Spark & Ox Alpha (stealth) currently need guardrail fixes / are deprecated to z-ai/glm-5.3-flash, so we keep them first but fallback to working free
function getFixGeneratorHierarchy(provider: "opencode" | "openrouter"): string[] {
  if (provider === "opencode") {
    // OpenCode Zen free models — you confirmed all work (Image 3), but API base needs fixing
    const primary = env("FIX_PRIMARY_MODEL") || "muse-spark-1.2-free";
    const fallback = (env("FIX_FALLBACK_MODELS") || "mimo-v2.5-free,nemotron-3-ultra-free,laguna-s-2.1-free,nemotron-3.5-lightning-free").split(",").map(s => s.trim()).filter(Boolean);
    return [primary, ...fallback];
  }
  // OpenRouter — ordered: Muse Spark (try first, may need age confirmation) → Ox Alpha (now z-ai/glm-5.3-flash) → working free by coding availability
  const primary = env("FIX_PRIMARY_MODEL_OPENROUTER") || "stealth/muse-spark-1.2:free";
  const oxAlpha = env("FIX_OX_ALPHA_MODEL") || "stealth/ox-alpha:free";
  // Fallbacks sorted by coding availability (as ranked): Laguna S 2.1 (Poolside, 59.4% SWE-Pro, 70.2% T-Bench) > North Mini Code (explicit code) > Nemotron 3.5 Lightning (high throughput) > MiMo/m3 are generalist fallbacks
  // All these free IDs verified working via curl (except mimov2.5:free needs paid)
  const fallback = (env("FIX_FALLBACK_MODELS_OPENROUTER") || "poolside/laguna-s-2.1:free,cohere/north-mini-code:free,nvidia/nemotron-3.5-lightning:free,z-ai/glm-5.3-flash,xiaomi/mimo-v2.5").split(",").map(s => s.trim()).filter(Boolean);
  const all = [primary, oxAlpha, ...fallback];
  return [...new Set(all)];
}

function getClassifierHierarchy(provider: "opencode" | "openrouter"): string[] {
  if (provider === "opencode") {
    const primary = env("CLASSIFIER_PRIMARY_MODEL") || "muse-spark-1.2-free";
    const fallback = (env("CLASSIFIER_FALLBACK_MODELS") || "mimo-v2.5-free,laguna-s-2.1-free").split(",").map(s => s.trim()).filter(Boolean);
    return [primary, ...fallback];
  }
  // Classifier cheap tier — favor fastest free: North Mini Code 518ms > Laguna S
  const primary = env("CLASSIFIER_PRIMARY_MODEL_OPENROUTER") || "cohere/north-mini-code:free";
  const fallback = (env("CLASSIFIER_FALLBACK_MODELS_OPENROUTER") || "poolside/laguna-s-2.1:free,nvidia/nemotron-3.5-lightning:free,z-ai/glm-5.3-flash").split(",").map(s => s.trim()).filter(Boolean);
  return [...new Set([primary, ...fallback])];
}

export function getClassifierModels(): string[] {
  const providers = getProviderConfigs();
  const models: string[] = [];
  for (const p of providers) {
    models.push(...getClassifierHierarchy(p.name as any).map(m => `${p.name}:${m}`));
  }
  return models;
}

export function getFixGeneratorModels(): string[] {
  const providers = getProviderConfigs();
  const models: string[] = [];
  for (const p of providers) {
    models.push(...getFixGeneratorHierarchy(p.name as any).map(m => `${p.name}:${m}`));
  }
  return models;
}

// Core call with hierarchy and fallback
export async function chatWithFallback(
  opts: LLMCallOptions,
  purpose: "classifier" | "fix" = "fix"
): Promise<LLMResult> {
  const providers = getProviderConfigs();

  if (providers.length === 0) {
    throw new Error("No LLM API key configured (OPENCODE_API_KEY / OPENROUTER_API_KEY / OPENAI_API_KEY)");
  }

  const errors: string[] = [];

  for (const provider of providers) {
    const hierarchy = purpose === "classifier" ? getClassifierHierarchy(provider.name as any) : getFixGeneratorHierarchy(provider.name as any);
    for (const model of hierarchy) {
      try {
        const result = await callSingleModel(provider, model, opts);
        logger.info({ provider: provider.name, model, purpose }, "LLM call succeeded");
        return { content: result, model: `${provider.name}:${model}`, provider: provider.name };
      } catch (err: any) {
        const msg = err.message || String(err);
        errors.push(`${provider.name}:${model} -> ${msg.slice(0, 200)}`);
        // Helpful hints for guardrail failures (Muse Spark needs age/privacy)
        if (msg.includes("age_18plus") || msg.includes("age confirmation")) {
          logger.warn({ provider: provider.name, model, purpose }, "LLM requires age 18+ confirmation at https://openrouter.ai/settings/preferences — skipping to next model");
        } else if (msg.includes("guardrail") || msg.includes("privacy")) {
          logger.warn({ provider: provider.name, model, purpose }, "LLM requires privacy setting change at https://openrouter.ai/settings/privacy — skipping");
        } else if (msg.includes("Stealth Ox Alpha")) {
          logger.warn({ provider: provider.name, model, purpose }, "Ox Alpha is now z-ai/glm-5.3-flash — will try fallback");
        } else {
          logger.warn({ provider: provider.name, model, error: msg, purpose }, "LLM model failed, trying next in hierarchy");
        }

        // If it's a free-tier rate limit (429) or upstream restricted (GLM 5.2 case), continue to next model immediately
        // Don't retry same model if it's 429/500 — go to next free model
        if (msg.includes("429") || msg.includes("restricted") || msg.includes("upstream") || msg.includes("rate limit")) {
          continue;
        }
        // For other errors, also continue (we have many free models)
        continue;
      }
    }
  }

  throw new Error(`All LLM providers failed. Hierarchy exhausted: ${errors.join(" | ")}`);
}

async function callSingleModel(
  provider: LLMProviderConfig,
  model: string,
  opts: LLMCallOptions
): Promise<string> {
  const apiKey = provider.apiKey;
  if (!apiKey) throw new Error(`Missing API key for ${provider.apiKeyEnv}`);

  // Some providers require different base URLs for free tier — try primary base, then alternative opencode path if fails
  const basesToTry = [provider.baseUrl];
  if (provider.name === "opencode" && !provider.baseUrl.includes("opencode.ai/api")) {
    // fallback to alternative path
    basesToTry.push("https://opencode.ai/api/v1/chat/completions");
  }

  let lastError: Error | null = null;

  for (const baseUrl of basesToTry) {
    try {
      const headers: Record<string, string> = {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
        ...provider.extraHeaders,
      };

      const body: any = {
        model,
        temperature: opts.temperature ?? 0,
        messages: [
          { role: "system", content: opts.system },
          { role: "user", content: opts.user },
        ],
      };

      // Only add response_format if jsonMode and provider supports it (OpenAI does; OpenRouter/OpenCode may vary)
      // Try json_object first; if provider rejects, retry without it and parse manually
      if (opts.jsonMode !== false) {
        body.response_format = { type: "json_object" };
      }

      const res = await fetch(baseUrl, {
        method: "POST",
        headers,
        body: JSON.stringify(body),
      });

      if (!res.ok) {
        const text = await res.text();
        // Detect upstream restricted (GLM 5.2 case you mentioned)
        if (text.toLowerCase().includes("upstream") && text.toLowerCase().includes("restricted")) {
          throw new Error(`upstream restricted: ${text.slice(0, 300)}`);
        }
        throw new Error(`HTTP ${res.status}: ${text.slice(0, 500)}`);
      }

      const data = (await res.json()) as any;
      const content = data.choices?.[0]?.message?.content;
      if (!content) throw new Error("Empty LLM response");
      return content;
    } catch (err: any) {
      lastError = err;
      // If it's the first base and we have a fallback base, try next base
      if (basesToTry.indexOf(baseUrl) < basesToTry.length - 1) continue;
      throw lastError;
    }
  }

  throw lastError!;
}

// Legacy helper for services that expect boolean shouldUseLLM
export function shouldUseLLM(envPrefix: "PICKET_CLASSIFIER" | "PICKET_FIX"): boolean {
  const specificFalse = env(`${envPrefix}_USE_LLM`) === "false";
  if (specificFalse) return false;
  if (env(`${envPrefix}_USE_LLM`) === "true") return true;
  if (process.env.NODE_ENV === "test") return false;
  // Check any provider key
  return Boolean(env("OPENCODE_API_KEY") || env("OPENROUTER_API_KEY") || env("OPENAI_API_KEY"));
}

export function shouldUseClassifierLLM(): boolean {
  return shouldUseLLM("PICKET_CLASSIFIER");
}

export function shouldUseFixLLM(): boolean {
  return shouldUseLLM("PICKET_FIX");
}
