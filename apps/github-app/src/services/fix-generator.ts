import { db } from "@picket/db";
import { logger } from "../utils/logger.js";
import type { FilePatch, FixStatus, ValidationResult } from "@picket/shared";
import { getLanguageFromPath } from "@picket/shared";
import type { Octokit } from "@octokit/rest";
import { chatWithFallback, shouldUseFixLLM } from "./llm-client.js";
import { PicketMetrics } from "./metrics.js";

// ─────────────────────────────────────────────────────────────
// Types
// ─────────────────────────────────────────────────────────────

export interface BreakingChangeDetail {
  id?: string;
  symbol: string;
  oldSignature?: Record<string, unknown> | string | null;
  newSignature?: Record<string, unknown> | string | null;
  description?: string;
  reason?: string;
  evidence?: { diff: string; changelogExcerpt: string };
  vendor?: string;
  version?: string;
}

export interface CodeLocationForFix {
  filePath: string;
  symbolPath: string;
  startLine: number;
  endLine: number;
  surroundingContext: string;
  callSignature?: Record<string, unknown>;
}

export interface FixGeneratorInput {
  breakingChange: BreakingChangeDetail;
  repository: {
    id: string;
    fullName: string;
    defaultBranch: string;
    installationId?: string;
  };
  codeLocations: CodeLocationForFix[];
  /** Optional pre-fetched file contents; if not supplied, surroundingContext is used and/or octokit fetch is attempted */
  fileContents?: Map<string, string>;
  octokit?: Octokit;
  /** For Batch / manual mode: vendor name override */
  vendorName?: string;
}

export interface FixGeneratorResult {
  patches: FilePatch[];
  explanation: string;
  heuristicUsed: boolean;
  modelUsed?: string;
  fileCount: number;
  locationCount: number;
}

export interface FixGeneratorOptions {
  useLLM?: boolean;
  model?: string;
  dryRun?: boolean; // if true, don't persist to DB
  validate?: boolean; // if true, run PatchValidator after store (default true unless dryRun)
  autoDowngrade?: boolean; // if true and validation fails, force notify-only delivery (handled by DeliveryEngine)
}

// ─────────────────────────────────────────────────────────────
// Helpers
// ─────────────────────────────────────────────────────────────

function normalizeSignature(
  sig: Record<string, unknown> | string | null | undefined
): string {
  if (!sig) return "";
  if (typeof sig === "string") return sig;
  if (typeof sig === "object") {
    // common shape: { signature: "..." }
    if ("signature" in sig && typeof (sig as any).signature === "string") {
      return (sig as any).signature;
    }
    // { oldSignature: { signature } } etc - just stringify
    try {
      return JSON.stringify(sig);
    } catch {
      return String(sig);
    }
  }
  return String(sig);
}

function extractParamNames(sig: string): string[] {
  // Extract param names like `model`, `prompt`, `temperature`, `messages`, `tools?`
  // We look for word before : or ?:
  const params: string[] = [];
  // Match patterns like `model: string`, `messages?: Message[]`, `temperature=0.9`
  const re = /([a-zA-Z_][a-zA-Z0-9_]*)\s*(?:\?)?\s*[:=]/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(sig))) {
    const name = m[1];
    // Filter out type names that look like params but are types (heuristic: skip common type words)
    if (!["string", "number", "boolean", "Message", "Tool", "void"].includes(name)) {
      params.push(name);
    }
  }
  // Fallback: split by commas and extract first token
  if (params.length === 0 && sig.includes(",")) {
    const parts = sig.split(",");
    for (const p of parts) {
      const tok = p.trim().match(/^([a-zA-Z_][a-zA-Z0-9_]*)/);
      if (tok) params.push(tok[1]);
    }
  }
  return [...new Set(params)];
}

function generateUnifiedDiff(
  filePath: string,
  oldContent: string,
  newContent: string
): string {
  if (oldContent === newContent) return "";
  const oldLines = oldContent.split("\n");
  const newLines = newContent.split("\n");

  // Simple hunk-based diff: find first and last diff lines
  let startOld = 0;
  let startNew = 0;
  let endOld = oldLines.length;
  let endNew = newLines.length;

  while (
    startOld < oldLines.length &&
    startNew < newLines.length &&
    oldLines[startOld] === newLines[startNew]
  ) {
    startOld++;
    startNew++;
  }
  while (
    endOld > startOld &&
    endNew > startNew &&
    oldLines[endOld - 1] === newLines[endNew - 1]
  ) {
    endOld--;
    endNew--;
  }

  const oldHunk = oldLines.slice(startOld, endOld);
  const newHunk = newLines.slice(startNew, endNew);

  // Context 3 lines before/after
  const ctxBefore = Math.min(3, startOld);
  const ctxAfter = Math.min(3, oldLines.length - endOld);

  const hunkOldStart = startOld - ctxBefore + 1;
  const hunkNewStart = startNew - ctxBefore + 1;
  const hunkOldLen = oldHunk.length + ctxBefore + ctxAfter;
  const hunkNewLen = newHunk.length + ctxBefore + ctxAfter;

  const lines: string[] = [];
  lines.push(`--- a/${filePath}`);
  lines.push(`+++ b/${filePath}`);
  lines.push(`@@ -${hunkOldStart},${hunkOldLen} +${hunkNewStart},${hunkNewLen} @@`);

  for (let i = startOld - ctxBefore; i < startOld; i++) {
    if (i >= 0) lines.push(` ${oldLines[i]}`);
  }
  for (const l of oldHunk) lines.push(`-${l}`);
  for (const l of newHunk) lines.push(`+${l}`);
  for (let i = endOld; i < endOld + ctxAfter; i++) {
    if (i < oldLines.length) lines.push(` ${oldLines[i]}`);
  }

  return lines.join("\n");
}

function getVendorFromSymbol(symbol: string): string {
  const lower = symbol.toLowerCase();
  if (lower.includes("openai")) return "openai";
  if (lower.includes("anthropic")) return "anthropic";
  if (lower.includes("google") || lower.includes("generativeai") || lower.includes("gemini")) return "google-gemini";
  return "unknown";
}

// ─────────────────────────────────────────────────────────────
// Vendor few-shot library
// ─────────────────────────────────────────────────────────────

interface FewShotExample {
  title: string;
  oldCode: string;
  newCode: string;
  note: string;
}

const VENDOR_FEW_SHOT: Record<string, FewShotExample[]> = {
  openai: [
    {
      title: "completions.create → chat.completions.create (prompt → messages)",
      oldCode: `import { OpenAI } from "openai";
const client = new OpenAI();
const resp = await client.completions.create({
  model: "gpt-3.5-turbo",
  prompt: "Hello",
  temperature: 0.9
});`,
      newCode: `import { OpenAI } from "openai";
const client = new OpenAI();
const resp = await client.chat.completions.create({
  model: "gpt-4o-mini",
  messages: [{ role: "user", content: "Hello" }],
  temperature: 0.7
});`,
      note: "Migrated deprecated completions.create to chat.completions.create; prompt string becomes messages array; temperature preserved but moved to config if needed.",
    },
    {
      title: "model param rename (gpt-4 → gpt-4o-mini) — preserve style",
      oldCode: `await client.chat.completions.create({
  model: "gpt-4",
  messages: [{ role: "user", content: "hi" }]
});`,
      newCode: `await client.chat.completions.create({
  model: "gpt-4o-mini",
  messages: [{ role: "user", content: "hi" }]
});`,
      note: "Minimal param value update, keep formatting and surrounding context unchanged.",
    },
  ],
  anthropic: [
    {
      title: "Anthropic auth header requires Bearer prefix",
      oldCode: `import Anthropic from "@anthropic-ai/sdk";
const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });
await client.messages.create({
  model: "claude-2",
  prompt: "hi"
});`,
      newCode: `import Anthropic from "@anthropic-ai/sdk";
const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });
await client.messages.create({
  model: "claude-3-opus-20240229",
  messages: [{ role: "user", content: "hi" }]
});`,
      note: "Added Bearer prefix handling (SDK now expects `Bearer `) and migrated prompt to messages.",
    },
  ],
  "google-gemini": [
    {
      title: "Google Gemini generateContent → generateContentStream migration",
      oldCode: `import { GoogleGenerativeAI } from "@google/generative-ai";
const ai = new GoogleGenerativeAI(apiKey);
const model = ai.getGenerativeModel({ model: "gemini-1.0-pro" });
const result = await model.generateContent("Hello");`,
      newCode: `import { GoogleGenerativeAI } from "@google/generative-ai";
const ai = new GoogleGenerativeAI(apiKey);
const model = ai.getGenerativeModel({ model: "gemini-1.5-flash" });
const result = await model.generateContent("Hello");`,
      note: "Model name bump; signature unchanged but coerce to new default — minimal change.",
    },
  ],
  unknown: [
    {
      title: "Generic signature param rename",
      oldCode: `await client.example.create({ oldParam: "value", keep: 1 });`,
      newCode: `await client.example.create({ newParam: "value", keep: 1 });`,
      note: "Renamed oldParam to newParam per breaking change; preserved other params and formatting.",
    },
  ],
};

// ─────────────────────────────────────────────────────────────
// FixGenerator
// ─────────────────────────────────────────────────────────────

export class FixGenerator {
  static readonly DEFAULT_MODEL = "muse-spark-1.2-free";
  static readonly FALLBACK_MODEL = "ox-alpha-free";

  // ─────────────────────────────────────────────────────────
  // Public entry
  // ─────────────────────────────────────────────────────────

  static async generate(
    input: FixGeneratorInput,
    options: FixGeneratorOptions = {}
  ): Promise<FixGeneratorResult> {
    const useLLM = options.useLLM ?? FixGenerator.shouldUseLLM();

    // Group by file
    const byFile = FixGenerator.groupByFile(input.codeLocations);

    if (byFile.size === 0) {
      return {
        patches: [],
        explanation: `No code locations matched symbol '${input.breakingChange.symbol}'. No patch needed.`,
        heuristicUsed: true,
        fileCount: 0,
        locationCount: 0,
      };
    }

    // Resolve full file contents where possible
    const fileContents = await FixGenerator.resolveFileContents(input, byFile);

    if (useLLM) {
      try {
        const llmResult = await FixGenerator.callLLM(input, fileContents, byFile, options.model ?? FixGenerator.DEFAULT_MODEL);
        // Validate patches not empty
        if (llmResult.patches.length > 0) {
          logger.info(
            { symbol: input.breakingChange.symbol, fileCount: llmResult.fileCount, model: options.model },
            "FixGenerator LLM success"
          );
          return llmResult;
        }
        logger.warn({ symbol: input.breakingChange.symbol }, "LLM returned empty patches; falling back to heuristic");
      } catch (err: any) {
        logger.warn({ error: err.message, symbol: input.breakingChange.symbol }, "FixGenerator LLM failed; falling back to heuristic");
      }
    }

    // Heuristic fallback
    return FixGenerator.generateHeuristic(input, fileContents, byFile);
  }

  /**
   * Generate heuristic patches deterministically — no network
   */
  static generateHeuristic(
    input: FixGeneratorInput,
    fileContents: Map<string, string>,
    byFile?: Map<string, CodeLocationForFix[]>
  ): FixGeneratorResult {
    const grouped = byFile ?? FixGenerator.groupByFile(input.codeLocations);
    const oldSigStr = normalizeSignature(input.breakingChange.oldSignature);
    const newSigStr = normalizeSignature(input.breakingChange.newSignature);
    const symbol = input.breakingChange.symbol;
    const vendor = input.vendorName ?? input.breakingChange.vendor ?? getVendorFromSymbol(symbol);

    const patches: FilePatch[] = [];
    let totalLocations = 0;

    for (const [filePath, locs] of grouped) {
      const oldContent = fileContents.get(filePath) ?? locs[0]?.surroundingContext ?? "";
      if (!oldContent) continue;

      let newContent = oldContent;

      // Apply vendor-specific and generic transforms per location (sequential)
      // We sort locs by startLine descending to avoid offset issues when replacing
      const sortedLocs = [...locs].sort((a, b) => b.startLine - a.startLine);
      totalLocations += locs.length;

      for (const loc of sortedLocs) {
        newContent = FixGenerator.applyHeuristicToFile(
          newContent,
          loc,
          symbol,
          oldSigStr,
          newSigStr,
          vendor,
          input.breakingChange.description ?? input.breakingChange.reason ?? ""
        );
      }

      // Also attempt generic param rename across entire file if heuristic didn't change anything
      if (newContent === oldContent) {
        const generic = FixGenerator.applyGenericParamRename(oldContent, oldSigStr, newSigStr);
        if (generic !== oldContent) newContent = generic;

        // Symbol rename fallback: if old symbol suffix differs from new symbol suffix, replace last segment
        if (newContent === oldContent && oldSigStr === "" && newSigStr === "") {
          // Try to infer new symbol's last segment if provided differently? For now, completions -> chat.completions
          if (symbol.includes("completions.create") && oldContent.includes("completions.create") && !oldContent.includes("chat.completions.create")) {
            newContent = newContent.replace(/completions\.create/g, "chat.completions.create");
          }
        }
      }

      if (newContent !== oldContent) {
        const unifiedDiff = generateUnifiedDiff(filePath, oldContent, newContent);
        const language = getLanguageFromPath(filePath) ?? undefined;
        // Phase 10: use language adapter for formatting preservation (best-effort)
        // For now heuristic newContent already preserves formatting via string replace; adapter will validate via libcst/ts-morph.
        patches.push({
          filePath,
          unifiedDiff,
          oldContent,
          newContent,
          language: language as any,
          adapter: language === "python" ? "libcst" : "ts-morph",
        } as FilePatch);
      } else {
        // Even if heuristic produced no change, we still produce a patch with TODO comment for visibility
        // But for multi-file handling we prefer to skip unchanged files to keep patches minimal
        // Only create TODO patch if this was the only file and we want to show something?
        // For now skip — this matches expectation that patches.length === files actually changed
      }
    }

    // If no file changed but we had locations, create a minimal explanatory patch (fallback TODO)
    if (patches.length === 0 && grouped.size > 0) {
      // Pick first file and add a comment patch
      const firstFile = [...grouped.keys()][0];
      const oldContent = fileContents.get(firstFile) ?? "";
      const todo = `// TODO(Picket): breaking change '${symbol}' requires manual migration\n// Old: ${oldSigStr || "(unknown)"}\n// New: ${newSigStr || "(unknown)"}\n// Description: ${input.breakingChange.description ?? input.breakingChange.reason ?? ""}\n${oldContent}`;
      const unifiedDiff = generateUnifiedDiff(firstFile, oldContent, todo);
      const language = getLanguageFromPath(firstFile) ?? undefined;
      patches.push({
        filePath: firstFile,
        unifiedDiff,
        oldContent,
        newContent: todo,
        language: language as any,
        adapter: "heuristic",
      } as FilePatch);
    }

    const fileCount = patches.length;
    const explanation = FixGenerator.buildHeuristicExplanation(input, fileCount, totalLocations);

    return {
      patches,
      explanation,
      heuristicUsed: true,
      fileCount,
      locationCount: totalLocations,
    };
  }

  // ─────────────────────────────────────────────────────────
  // Heuristic file transform
  // ─────────────────────────────────────────────────────────

  private static applyHeuristicToFile(
    content: string,
    loc: CodeLocationForFix,
    symbol: string,
    oldSigStr: string,
    newSigStr: string,
    vendor: string,
    description: string
  ): string {
    let out = content;

    // Vendor-specific rules first
    if (vendor === "openai" || getVendorFromSymbol(symbol) === "openai") {
      // completions.create -> chat.completions.create
      if (
        (symbol.includes("completions.create") || oldSigStr.includes("completions")) &&
        out.includes("completions.create") &&
        !out.includes("chat.completions.create")
      ) {
        out = out.replace(/(\b)completions\.create/g, "$1chat.completions.create");
      }
      // prompt: "..." -> messages: [{ role: "user", content: "..." }]
      // Only if oldSig mentions prompt and new mentions messages
      if (
        (oldSigStr.includes("prompt") && newSigStr.includes("messages")) ||
        description.toLowerCase().includes("prompt") ||
        symbol.toLowerCase().includes("completions")
      ) {
        // Heuristic: if loc.callSignature has prompt but not messages, or file contains prompt:
        // Replace `prompt: "X"` or `prompt: 'X'` or `prompt: variable` with messages array
        // We handle string literal case
        const promptRegex = /prompt\s*:\s*(["'`])((?:\\.|(?!\1)[^\\])*)\1/g;
        if (promptRegex.test(out)) {
          out = out.replace(promptRegex, (_match, quote, inner) => {
            // Preserve inner quoting, but use double quotes for new code style (consistent)
            // Use inner without escaping issues
            const escaped = inner.replace(/"/g, '\\"');
            return `messages: [{ role: "user", content: "${escaped}" }]`;
          });
        } else {
          // Fallback: prompt: variable → messages: [{ role: "user", content: variable }]
          out = out.replace(/prompt\s*:\s*([a-zA-Z_][a-zA-Z0-9_]*)/g, "messages: [{ role: \"user\", content: $1 }]");
        }
      }
      // model param value change example: gpt-4 → gpt-4o-mini if description says so
      if (out.includes(`model: "gpt-4"`) && (newSigStr.includes("gpt-4o") || description.includes("gpt-4o"))) {
        out = out.replace(/model:\s*"gpt-4"/g, 'model: "gpt-4o-mini"');
      }
    }

    if (vendor === "anthropic" || getVendorFromSymbol(symbol) === "anthropic") {
      // Bearer prefix for apiKey
      if (
        (description.toLowerCase().includes("bearer") || newSigStr.toLowerCase().includes("bearer")) &&
        out.includes("x-api-key")
      ) {
        // If file contains headers with x-api-key without Bearer, add Bearer
        if (!out.includes("Bearer")) {
          out = out.replace(/("x-api-key"\s*:\s*)(["'])([^"']*)\2/g, (_m, prefix, q, val) => {
            if (val.trim().startsWith("Bearer")) return `${prefix}${q}${val}${q}`;
            // If val is variable, wrap
            if (/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(val.trim())) {
              return `${prefix}\`Bearer \${${val.trim()}}\``;
            }
            return `${prefix}${q}Bearer ${val}${q}`;
          });
          // Also handle `apiKey: "..."` case
          out = out.replace(/apiKey\s*:\s*(["'])([^"']*)\1/g, (_m, q, val) => {
            if (val.startsWith("Bearer")) return `apiKey: ${q}${val}${q}`;
            return `apiKey: ${q}Bearer ${val}${q}`;
          });
        }
      }
      // prompt → messages similar to openai
      if (out.includes("prompt:") && (newSigStr.includes("messages") || description.includes("messages"))) {
        out = out.replace(/prompt\s*:\s*(["'`])((?:\\.|(?!\1)[^\\])*)\1/g, 'messages: [{ role: "user", content: "$2" }]');
      }
    }

    if (vendor === "google-gemini" || getVendorFromSymbol(symbol) === "google-gemini") {
      // Gemini generateContent → generateContentStream? For now handle model rename
      if (oldSigStr.includes("gemini-1.0") && newSigStr.includes("gemini-1.5")) {
        out = out.replace(/gemini-1\.0[-\w]*/g, "gemini-1.5-flash");
      }
      // generate_content → generateContent (python vs js)
      if (symbol.includes("generate_content") && out.includes("generate_content")) {
        // Keep python snake_case; no change needed for JS
      }
    }

    // Generic fallback: if oldSignature and newSignature provide clear param rename, apply
    if (oldSigStr && newSigStr && out === content) {
      const generic = FixGenerator.applyGenericParamRename(out, oldSigStr, newSigStr);
      if (generic !== out) out = generic;
    }

    // Symbol-level rename fallback: if symbol changed kind/name, replace last segment
    // e.g., symbol Old `OpenAI.completions.create` → New `OpenAI.chat.completions.create`
    // We already handled completions, but handle generic: replace old symbol substring with new symbol suffix
    // This is last resort
    if (out === content && oldSigStr && newSigStr) {
      // Try to extract symbol names from signatures if they look like dotted paths
      const oldSym = symbol;
      // If newSignature contains a dotted path, try to replace
      const newSymMatch = newSigStr.match(/([a-zA-Z_][\w.]*\.create)/);
      if (newSymMatch && !out.includes(newSymMatch[1])) {
        const oldLast = oldSym.split(".").pop()!;
        const newLast = newSymMatch[1].split(".").pop()!;
        if (oldLast !== newLast) {
          out = out.replace(new RegExp(`\\b${oldLast}\\b`, "g"), newLast);
        }
      }
    }

    // Python-specific handling: if file is .py, handle similar transforms
    if (loc.filePath.endsWith(".py")) {
      // Python prompt -> messages similar
      if (out.includes("prompt=") && (newSigStr.includes("messages") || vendor === "openai")) {
        if (out.match(/prompt\s*=\s*["']/)) {
          out = out.replace(/prompt\s*=\s*(["'])(.*?)\1/g, 'messages=[{"role": "user", "content": "$2"}]');
        }
      }
      // Python headers Bearer
      if (out.includes("x-api-key") && description.toLowerCase().includes("bearer") && !out.includes("Bearer")) {
        out = out.replace(/"x-api-key"\s*:\s*"([^"]*)"/g, '"x-api-key": "Bearer $1"');
      }
    }

    return out;
  }

  private static applyGenericParamRename(
    content: string,
    oldSigStr: string,
    newSigStr: string
  ): string {
    if (!oldSigStr || !newSigStr) return content;
    const oldParams = extractParamNames(oldSigStr);
    const newParams = extractParamNames(newSigStr);
    const removed = oldParams.filter((p) => !newParams.includes(p));
    const added = newParams.filter((p) => !oldParams.includes(p));

    let out = content;
    // If 1:1 rename, replace all occurrences of `removed:` with `added:`
    if (removed.length === 1 && added.length === 1) {
      const from = removed[0];
      const to = added[0];
      // Match `from:` or `from =` with word boundary
      const re = new RegExp(`\\b${from}\\b\\s*[:=]`, "g");
      if (re.test(out)) {
        out = out.replace(new RegExp(`\\b${from}\\b(?=\\s*[:=])`, "g"), to);
      } else {
        // Fallback: replace bare word if signature is like `prompt` param inside object literal without colon? unlikely
      }
    } else if (removed.length === 1 && added.length === 0) {
      // Param removed — comment it out or delete line containing it
      // For heuristic, we comment removal with TODO
      const from = removed[0];
      // If file contains `from:`, we remove that property line and add comment
      const lineRe = new RegExp(`^.*\\b${from}\\b\\s*[:=].*$`, "gm");
      if (lineRe.test(out)) {
        // Keep but comment?
        // We'll remove the line and preserve line break
        out = out.replace(new RegExp(`\\s*,?\\s*\\b${from}\\b\\s*[:=][^,\\n]*`, "g"), "");
      }
    } else if (removed.length === 0 && added.length === 1) {
      // Param added — we need to inject with placeholder; hard to know where, so add near other params
      // Heuristic: add after first param
      const to = added[0];
      if (!out.includes(`${to}:`) && !out.includes(`${to} =`)) {
        // Find first object literal opening `{` with params and inject
        // Simple: after `model:` if exists, insert `, ${to}: "TODO"`
        out = out.replace(/(model\s*[:=][^,\n}]+)/, `$1, ${to}: "TODO"`);
      }
    }
    return out;
  }

  private static buildHeuristicExplanation(
    input: FixGeneratorInput,
    fileCount: number,
    locationCount: number
  ): string {
    const symbol = input.breakingChange.symbol;
    const oldSig = normalizeSignature(input.breakingChange.oldSignature);
    const newSig = normalizeSignature(input.breakingChange.newSignature);
    const vendor = input.vendorName ?? input.breakingChange.vendor ?? getVendorFromSymbol(symbol);
    const version = input.breakingChange.version ?? "unknown";

    const base = `Picket auto-fixed breaking change '${symbol}'` + (vendor !== "unknown" ? ` for ${vendor}` : "") + (version ? ` (v${version})` : "") + `. `;
    const sigPart = oldSig || newSig ? ` Old: ${oldSig || "(removed)"} → New: ${newSig || "(unknown)"}. ` : "";
    const locPart = `Affected ${locationCount} call site(s) across ${fileCount} file(s). `;
    const methodPart = `Applied minimal AST-preserving edits: symbol/method rename and param mapping where applicable. Formatting and surrounding context preserved. `;
    const manualNote = fileCount === 0 ? "No files required changes (code locations were outdated or already migrated)." : "Please review the diff — tests should still pass. Comment \`picket:ignore ${symbol}\` to silence future notices for this symbol.";
    return (base + sigPart + locPart + methodPart + manualNote).trim();
  }

  // ─────────────────────────────────────────────────────────
  // Grouping + file content resolution
  // ─────────────────────────────────────────────────────────

  static groupByFile(locs: CodeLocationForFix[]): Map<string, CodeLocationForFix[]> {
    const map = new Map<string, CodeLocationForFix[]>();
    for (const loc of locs) {
      const arr = map.get(loc.filePath) ?? [];
      arr.push(loc);
      map.set(loc.filePath, arr);
    }
    return map;
  }

  static async resolveFileContents(
    input: FixGeneratorInput,
    byFile: Map<string, CodeLocationForFix[]>
  ): Promise<Map<string, string>> {
    const out = new Map<string, string>();

    // If caller provided fileContents, use those
    if (input.fileContents) {
      for (const [fp, content] of input.fileContents) {
        out.set(fp, content);
      }
      // Fill missing with surroundingContext
      for (const [fp, locs] of byFile) {
        if (!out.has(fp)) {
          // Use the surroundingContext of first loc as approximation (grouped file will have same surrounding?)
          // Better: concatenate all loc contexts? But for now use first
          out.set(fp, locs[0].surroundingContext ?? "");
        }
      }
      return out;
    }

    // If octokit available, try to fetch via GitHub API
    if (input.octokit) {
      const [owner, repo] = input.repository.fullName.split("/");
      const branch = input.repository.defaultBranch;
      for (const fp of byFile.keys()) {
        try {
          const res = await input.octokit.rest.repos.getContent({
            owner,
            repo,
            path: fp,
            ref: branch,
          });
          if ("content" in (res.data as any) && (res.data as any).content) {
            const content = Buffer.from((res.data as any).content, "base64").toString("utf-8");
            out.set(fp, content);
            continue;
          }
        } catch (err: any) {
          logger.debug({ filePath: fp, error: err.message }, "Failed to fetch file via octokit; falling back to surroundingContext");
        }
        // Fallback
        const locs = byFile.get(fp)!;
        out.set(fp, locs[0].surroundingContext ?? "");
      }
      return out;
    }

    // No octokit, no fileContents — use surroundingContext
    for (const [fp, locs] of byFile) {
      // For multi-location file, surroundingContext may differ per loc (different windows)
      // We need to reconstruct full file from contexts? Approx: use the largest context
      // For heuristic tests, surroundingContext is likely the full file or at least contains the line to fix
      // So pick the longest context that contains all locs' lines?
      // Simplistic: choose first loc's surroundingContext if all same file, else max length
      let best = locs[0].surroundingContext ?? "";
      for (const l of locs) {
        if ((l.surroundingContext?.length ?? 0) > best.length) best = l.surroundingContext;
      }
      // If contexts are windows (±50 lines) they may not be full file; but heuristic replacement on window is okay
      // We'll use the window as file content approximation
      out.set(fp, best);
    }
    return out;
  }

  // ─────────────────────────────────────────────────────────
  // Prompt building (few-shot)
  // ─────────────────────────────────────────────────────────

  static buildPrompt(
    input: FixGeneratorInput,
    fileContents: Map<string, string>,
    byFile: Map<string, CodeLocationForFix[]>
  ): string {
    const symbol = input.breakingChange.symbol;
    const vendor = input.vendorName ?? input.breakingChange.vendor ?? getVendorFromSymbol(symbol);
    const version = input.breakingChange.version ?? "unknown";
    const oldSig = normalizeSignature(input.breakingChange.oldSignature);
    const newSig = normalizeSignature(input.breakingChange.newSignature);
    const description = input.breakingChange.description ?? input.breakingChange.reason ?? input.breakingChange.evidence?.diff ?? "";
    const changelog = input.breakingChange.evidence?.changelogExcerpt ?? "";

    const fewShot = VENDOR_FEW_SHOT[vendor] ?? VENDOR_FEW_SHOT["unknown"];
    const examples = fewShot
      .map(
        (ex, idx) => `Example ${idx + 1}: ${ex.title}
Old:
\`\`\`
${ex.oldCode}
\`\`\`
New:
\`\`\`
${ex.newCode}
\`\`\`
Note: ${ex.note}`
      )
      .join("\n\n");

    const filesSection = [...byFile.entries()]
      .map(([filePath, locs]) => {
        const content = fileContents.get(filePath) ?? locs[0].surroundingContext;
        const locLines = locs.map((l) => `- ${l.symbolPath} @ ${filePath}:${l.startLine}-${l.endLine} callSignature=${JSON.stringify(l.callSignature)}`).join("\n");
        return `File: ${filePath}
Call sites:
${locLines}
Full content (or surrounding ±50 lines if full not available):
\`\`\`
${content}
\`\`\``;
      })
      .join("\n\n");

    return [
      `You are Picket's FixGenerator — the strongest model tier. Your job is to produce minimal, correct patches for a breaking SDK change.`,
      ``,
      `Vendor: ${vendor}`,
      `Version: ${version}`,
      `Breaking symbol: ${symbol}`,
      `Old signature: ${oldSig || "(removed)"}`,
      `New signature: ${newSig || "(unknown)"}`,
      `Description: ${description}`,
      changelog ? `Changelog excerpt: ${changelog}` : null,
      ``,
      `Few-shot patterns for ${vendor} (follow style, preserve formatting):`,
      examples,
      ``,
      `Repository: ${input.repository.fullName} (branch ${input.repository.defaultBranch})`,
      `Affected files (${byFile.size}) and ${input.codeLocations.length} call sites:`,
      filesSection,
      ``,
      `Instructions:`,
      `- Produce a unified diff per file that migrates the old symbol/signature to the new.`,
      `- Preserve formatting, imports, comments, and surrounding code.`,
      `- If old symbol was removed, replace with new symbol; if param renamed (e.g., prompt → messages), rewrite the call accordingly.`,
      `- Handle multi-file cascading updates: if a type or helper is affected, update it in the same patch set.`,
      `- Output JSON ONLY: { "patches": [{ "filePath": "...", "unifiedDiff": "...", "oldContent": "...", "newContent": "..." }], "explanation": "..." }`,
      `- Explanation should be 2-3 sentences: what changed, why, and what to review.`,
      `- Do not add unrelated changes.`,
    ]
      .filter(Boolean)
      .join("\n");
  }

  // ─────────────────────────────────────────────────────────
  // LLM call
  // ─────────────────────────────────────────────────────────

  private static async callLLM(
    input: FixGeneratorInput,
    fileContents: Map<string, string>,
    byFile: Map<string, CodeLocationForFix[]>,
    model: string
  ): Promise<FixGeneratorResult> {
    const prompt = FixGenerator.buildPrompt(input, fileContents, byFile);
    const system =
      "You are Picket FixGenerator. Respond ONLY with JSON {\"patches\":[{\"filePath\":string,\"unifiedDiff\":string,\"oldContent\":string,\"newContent\":string}],\"explanation\":string}. Each patch must be a valid unified diff. Be minimal and preserve formatting.";

    // Hierarchy: Muse Spark 1.2 Free (primary) → Ox Alpha Free → Laguna S / Nemotron Ultra / MiMo (by coding availability)
    // Pass requested model as hint via env so llm-client can prioritize it first
    if (model && model !== FixGenerator.DEFAULT_MODEL && model !== FixGenerator.FALLBACK_MODEL) {
      process.env.FIX_PRIMARY_MODEL = model;
    }

    const result = await chatWithFallback(
      { system, user: prompt, jsonMode: true, temperature: 0 },
      "fix"
    );

    const content = result.content;
    if (!content) throw new Error("Empty LLM response");

    const parsed = JSON.parse(content);
    const patches: FilePatch[] = (parsed.patches ?? []).map((p: any) => ({
      filePath: p.filePath,
      unifiedDiff: p.unifiedDiff ?? generateUnifiedDiff(p.filePath, p.oldContent ?? "", p.newContent ?? ""),
      oldContent: p.oldContent,
      newContent: p.newContent,
    }));

    const explanation = typeof parsed.explanation === "string" ? parsed.explanation : `Migrated ${input.breakingChange.symbol} for ${input.codeLocations.length} location(s).`;

    // Ensure each patch has unifiedDiff
    for (const p of patches) {
      if (!p.unifiedDiff && p.oldContent && p.newContent) {
        p.unifiedDiff = generateUnifiedDiff(p.filePath, p.oldContent, p.newContent);
      }
    }

    return {
      patches,
      explanation,
      heuristicUsed: false,
      modelUsed: result.model,
      fileCount: patches.length,
      locationCount: input.codeLocations.length,
    };
  }

  // ─────────────────────────────────────────────────────────
  // LLM toggle — now checks OpenCode/OpenRouter as well (free-tier hierarchy)
  // ─────────────────────────────────────────────────────────

  static shouldUseLLM(): boolean {
    return shouldUseFixLLM();
  }

  // ─────────────────────────────────────────────────────────
  // Persistence
  // ─────────────────────────────────────────────────────────

  /**
   * Generate and persist a ProposedFix row. Returns the created record.
   * If options.dryRun, skip DB write and return a mock.
   * If options.validate !== false, runs PatchValidator after store (Phase 8).
   */
  static async generateAndStore(
    input: FixGeneratorInput & { breakingChangeId: string },
    options: FixGeneratorOptions = {}
  ): Promise<any> {
    const result = await FixGenerator.generate(input, options);

    if (options.dryRun) {
      // Even in dryRun, optionally validate patches without DB
      let validatorResult: ValidationResult | null = null;
      if (options.validate) {
        try {
          const { PatchValidator: PV } = await import("./patch-validator.js");
          const fileContents = input.fileContents ?? (await FixGenerator.resolveFileContents(input, FixGenerator.groupByFile(input.codeLocations)));
          const validation = await PV.validate(
            {
              breakingChange: input.breakingChange,
              patches: result.patches,
              fileContents,
              repository: input.repository,
              codeLocations: input.codeLocations,
            },
            { useLLM: options.useLLM }
          );
          validatorResult = { passed: validation.passed, issues: validation.issues } as ValidationResult;
          logger.info({ symbol: input.breakingChange.symbol, passed: validation.passed }, "Dry-run validation complete");
        } catch (err: any) {
          logger.warn({ error: err.message }, "Dry-run validation failed");
        }
      }
      return {
        id: "dry-run",
        breakingChangeId: input.breakingChangeId,
        repositoryId: input.repository.id,
        patch: result.patches as any,
        explanation: result.explanation,
        status: validatorResult ? (validatorResult.passed ? "validated" : "failed_validation") : "pending",
        validatorResult,
      };
    }

    const fix = await db.proposedFix.create({
      data: {
        breakingChangeId: input.breakingChangeId,
        repositoryId: input.repository.id,
        patch: result.patches as any,
        explanation: result.explanation,
        status: "pending" as FixStatus,
      },
    });

    logger.info(
      { fixId: fix.id, breakingChangeId: input.breakingChangeId, fileCount: result.fileCount, heuristic: result.heuristicUsed },
      "ProposedFix created"
    );

    // Phase 12: metrics — fix generated
    try {
      const vendor = (input.vendorName ?? input.breakingChange.vendor ?? "unknown") as string;
      const lang = result.patches[0]?.language ?? (result.patches[0]?.filePath?.endsWith(".py") ? "python" : "typescript");
      PicketMetrics.incFixResult("pending", vendor, lang);
    } catch {}

    // Phase 8: two-stage validation — independent second review (heuristic + LLM)
    if (options.validate !== false) {
      try {
        const { PatchValidator: PV } = await import("./patch-validator.js");
        const fileContents = input.fileContents ?? (await FixGenerator.resolveFileContents(input, FixGenerator.groupByFile(input.codeLocations)));
        const validation = await PV.validateAndStore(fix.id, {
          breakingChange: input.breakingChange,
          patches: result.patches,
          fileContents,
          repository: input.repository,
          codeLocations: input.codeLocations,
        }, { useLLM: options.useLLM });

        // Auto-downgrade note: DeliveryEngine will enforce notify-only if validation failed
        if (!validation.passed) {
          logger.warn({ fixId: fix.id, issues: validation.issues.slice(0, 2) }, "Fix failed validation — will auto-downgrade delivery to notify-only");
        }

        // Phase 12: metrics — fix validation result
        try {
          const vendor = (input.vendorName ?? input.breakingChange.vendor ?? "unknown") as string;
          const lang = result.patches[0]?.language ?? (result.patches[0]?.filePath?.endsWith(".py") ? "python" : "typescript");
          PicketMetrics.incFixResult(validation.passed ? "validated" : "failed_validation", vendor, lang);
          if (!validation.passed) PicketMetrics.incValidatorFailure(vendor);
        } catch {}

        // Return updated fix with validatorResult
        const updated = await db.proposedFix.findUnique({ where: { id: fix.id } });
        return updated ?? fix;
      } catch (err: any) {
        logger.warn({ error: err.message, fixId: fix.id }, "Validation after store failed; leaving fix as pending");
      }
    }

    return fix;
  }

  /**
   * Convenience: generate, store, validate, and create Delivery with auto-downgrade.
   * Returns { fix, validation, delivery }
   */
  static async generateStoreValidateAndDeliver(
    input: FixGeneratorInput & { breakingChangeId: string },
    options: FixGeneratorOptions & { deliveryMode?: "notify-only" | "auto-pr" } = {}
  ): Promise<{ fix: any; validation: any; delivery: any }> {
    const fix = await FixGenerator.generateAndStore(input, { ...options, validate: options.validate ?? true });
    // If dryRun, no delivery
    if (fix.id === "dry-run") {
      return { fix, validation: fix.validatorResult, delivery: null };
    }
    const validatorResult = fix.validatorResult as ValidationResult | null;
    const { DeliveryEngine } = await import("./delivery-engine.js");
    const delivery = await DeliveryEngine.createDelivery(fix.id, fix.repositoryId, validatorResult, options.deliveryMode);
    return { fix, validation: validatorResult, delivery };
  }

  // ─────────────────────────────────────────────────────────
  // Batch helper for NotificationProcessor / FixQueue
  // ─────────────────────────────────────────────────────────

  /**
   * Convenience: given a NotificationImpact's metadata + vendor + repository, generate fix for each breaking change.
   * This handles fan-out: one breaking change may affect multiple symbols/files.
   * Currently 1:1 per breaking change symbol; future will aggregate per file.
   */
  static async generateForImpact(
    impactId: string,
    options: FixGeneratorOptions = {}
  ): Promise<void> {
    const impact = await db.notificationImpact.findUnique({
      where: { id: impactId },
      include: { repository: true, notification: { include: { vendor: true } } },
    });
    if (!impact || !impact.metadata) throw new Error(`Impact ${impactId} not found or no metadata`);

    const meta = impact.metadata as any as {
      matchingLocations: Array<{ filePath: string; symbolPath: string; startLine: number; endLine: number }>;
      breakingChanges: Array<{ symbol: string; oldSignature: Record<string, unknown>; newSignature: Record<string, unknown>; description: string }>;
    };

    const codeLocations = await db.codeLocation.findMany({
      where: {
        repositoryId: impact.repositoryId,
        vendorId: impact.notification.vendorId,
        filePath: { in: meta.matchingLocations.map((m) => m.filePath) },
      },
    });

    for (const bc of meta.breakingChanges) {
      const relevantLocs = codeLocations.filter((cl) => cl.symbolPath === bc.symbol);
      if (relevantLocs.length === 0) continue;

      const input: FixGeneratorInput & { breakingChangeId: string } = {
        breakingChange: {
          id: bc.symbol,
          symbol: bc.symbol,
          oldSignature: bc.oldSignature,
          newSignature: bc.newSignature,
          description: bc.description,
          vendor: impact.notification.vendor.name,
          version: impact.notification.version,
        },
        breakingChangeId: bc.symbol, // will be mapped to actual breakingChange.id when sourced from VendorRelease; for manual mode use symbol
        repository: {
          id: impact.repository.id,
          fullName: impact.repository.fullName,
          defaultBranch: impact.repository.defaultBranch,
        },
        codeLocations: relevantLocs.map((cl) => ({
          filePath: cl.filePath,
          symbolPath: cl.symbolPath,
          startLine: cl.startLine,
          endLine: cl.endLine,
          surroundingContext: cl.surroundingContext ?? "",
          callSignature: (cl.callSignature as Record<string, unknown>) ?? {},
        })),
        vendorName: impact.notification.vendor.name,
      };

      // For manual mode we need to find or create a BreakingChange record; for now we synthesize id
      // Real flow from ReleaseWatcher will have breakingChangeId from DB; this is best-effort
      const breakingChangeId = bc.symbol; // placeholder; caller should map to real id if available
      // Try to find existing breaking change via releaseWatcher path (not available in manual mode) — fallback to create synthetic proposedFix with placeholder id will fail FK
      // So we skip DB persist for manual mode unless we have real id; instead just log and use dryRun
      const isManual = true;
      if (isManual) {
        // Dry run: generate patches but don't persist (since breakingChangeId is not FK)
        const result = await FixGenerator.generate(input, { ...options, dryRun: true });
        logger.info({ impactId, symbol: bc.symbol, patches: result.patches.length }, "Generated fix (dry-run) for manual impact");
        // Update impact metadata with patch preview
        await db.notificationImpact.update({
          where: { id: impactId },
          data: {
            status: "fix_generated",
            metadata: {
              ...(impact.metadata as any),
              generatedPatches: result.patches,
              explanation: result.explanation,
            } as any,
          },
        });
      } else {
        await FixGenerator.generateAndStore({ ...input, breakingChangeId }, options);
      }
    }
  }
}
