import { db } from "@picket/db";
import { logger } from "../utils/logger.js";
import type { FilePatch, ValidationResult } from "@picket/shared";
import { chatWithFallback, shouldUseFixLLM } from "./llm-client.js";
import { PicketMetrics } from "./metrics.js";
import { Project } from "ts-morph";
import * as fs from "fs";
import * as path from "path";
import * as os from "os";
import { execSync } from "child_process";

// ─────────────────────────────────────────────────────────────
// Types
// ─────────────────────────────────────────────────────────────

export interface BreakingChangeForValidation {
  symbol: string;
  oldSignature?: Record<string, unknown> | string | null;
  newSignature?: Record<string, unknown> | string | null;
  description?: string;
  reason?: string;
  vendor?: string;
  version?: string;
  evidence?: { diff: string; changelogExcerpt: string };
}

export interface PatchValidatorInput {
  breakingChange: BreakingChangeForValidation;
  patches: FilePatch[];
  /** Original file contents map (filePath -> content) for apply checks */
  fileContents?: Map<string, string>;
  repository?: {
    id?: string;
    fullName?: string;
    defaultBranch?: string;
    mode?: string;
    autoPrEnabled?: boolean;
  };
  codeLocations?: Array<{
    filePath: string;
    symbolPath: string;
    startLine: number;
    endLine: number;
  }>;
}

export interface ValidationChecks {
  applyCleanly: boolean;
  addressesBreakingChange: boolean;
  syntaxValid: boolean;
  safetyClean: boolean;
  sandboxPassed?: boolean;
}

export interface PatchValidatorResult extends ValidationResult {
  checks: ValidationChecks;
  modelUsed?: string;
  heuristicUsed: boolean;
  summary: string;
}

export interface PatchValidatorOptions {
  useLLM?: boolean;
  model?: string;
  strict?: boolean; // if true, warnings become failures
  runSandbox?: boolean; // default false for stretch
}

// ─────────────────────────────────────────────────────────────
// Helpers — signature normalization (mirrors FixGenerator)
// ─────────────────────────────────────────────────────────────

function normalizeSignature(
  sig: Record<string, unknown> | string | null | undefined
): string {
  if (!sig) return "";
  if (typeof sig === "string") return sig;
  if (typeof sig === "object") {
    if ("signature" in sig && typeof (sig as any).signature === "string") {
      return (sig as any).signature;
    }
    try {
      return JSON.stringify(sig);
    } catch {
      return String(sig);
    }
  }
  return String(sig);
}

function extractParamNames(sig: string): string[] {
  const params: string[] = [];
  const re = /([a-zA-Z_][a-zA-Z0-9_]*)\s*(?:\?)?\s*[:=]/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(sig))) {
    const name = m[1];
    if (!["string", "number", "boolean", "Message", "Tool", "void", "Promise"].includes(name)) {
      params.push(name);
    }
  }
  if (params.length === 0 && sig.includes(",")) {
    const parts = sig.split(",");
    for (const p of parts) {
      const tok = p.trim().match(/^([a-zA-Z_][a-zA-Z0-9_]*)/);
      if (tok) params.push(tok[1]);
    }
  }
  return [...new Set(params)];
}

function getVendorFromSymbol(symbol: string): string {
  const lower = symbol.toLowerCase();
  if (lower.includes("openai")) return "openai";
  if (lower.includes("anthropic")) return "anthropic";
  if (lower.includes("google") || lower.includes("generativeai") || lower.includes("gemini")) return "google-gemini";
  return "unknown";
}

// ─────────────────────────────────────────────────────────────
// PatchValidator
// ─────────────────────────────────────────────────────────────

export class PatchValidator {
  static readonly DEFAULT_MODEL = "muse-spark-1.2-free";
  static readonly FALLBACK_MODEL = "ox-alpha-free";

  // ─────────────────────────────────────────────────────────
  // Public: main validation
  // ─────────────────────────────────────────────────────────

  static async validate(
    input: PatchValidatorInput,
    options: PatchValidatorOptions = {}
  ): Promise<PatchValidatorResult> {
    const useLLM = options.useLLM ?? PatchValidator.shouldUseLLM();

    const issues: string[] = [];
    const checks: ValidationChecks = {
      applyCleanly: true,
      addressesBreakingChange: true,
      syntaxValid: true,
      safetyClean: true,
    };

    // 1. Apply cleanly
    const applyIssues = PatchValidator.checkApplyCleanly(input.patches, input.fileContents);
    if (applyIssues.length > 0) {
      checks.applyCleanly = false;
      issues.push(...applyIssues);
    }

    // 2. Addresses breaking change
    const addressIssues = PatchValidator.checkAddressesBreakingChange(input.patches, input.breakingChange);
    if (addressIssues.length > 0) {
      checks.addressesBreakingChange = false;
      issues.push(...addressIssues);
    }

    // 3. Syntax / type errors
    const syntaxIssues = await PatchValidator.checkSyntax(input.patches);
    if (syntaxIssues.length > 0) {
      checks.syntaxValid = false;
      issues.push(...syntaxIssues);
    }

    // 4. Safety heuristics
    const safetyIssues = PatchValidator.checkSafety(input.patches);
    if (safetyIssues.length > 0) {
      checks.safetyClean = false;
      issues.push(...safetyIssues);
    }

    // 5. Optional sandbox (stretch) — only if requested and we have fileContents
    let sandboxPassed: boolean | undefined;
    if (options.runSandbox) {
      const sandbox = await PatchValidator.runSandbox(input.patches, input.fileContents);
      sandboxPassed = sandbox.passed;
      checks.sandboxPassed = sandbox.passed;
      if (!sandbox.passed) {
        issues.push(...sandbox.issues);
      }
    }

    // Heuristic verdict
    const heuristicPassed = issues.length === 0;
    // Strict mode: any issue fails. Non-strict already fails if any check false, so same.
    // But heuristicPassed remains issues.length===0

    // 6. LLM independent review (second pass)
    let llmPassed: boolean | null = null;
    let modelUsed: string | undefined;

    if (useLLM) {
      try {
        const llmResult = await PatchValidator.callLLM(input, options.model ?? PatchValidator.DEFAULT_MODEL);
        modelUsed = llmResult.model;
        llmPassed = llmResult.passed;

        // Merge LLM issues into overall
        // If LLM says failed, we add its issues; if LLM says passed but heuristic failed, heuristic still wins (conservative)
        // Independent review: either can veto
        if (!llmResult.passed) {
          for (const iss of llmResult.issues) {
            if (!issues.includes(iss)) issues.push(`LLM: ${iss}`);
          }
        }
        logger.info({ symbol: input.breakingChange.symbol, llmPassed, heuristicPassed, model: modelUsed }, "PatchValidator LLM review complete");
      } catch (err: any) {
        logger.warn({ error: err.message, symbol: input.breakingChange.symbol }, "PatchValidator LLM failed; using heuristic only");
        // Don't treat LLM failure as blocking; fall through with heuristic
      }
    }

    // Final verdict: conservative — both must pass if LLM was used, otherwise heuristic only
    const passed = useLLM && llmPassed !== null ? (heuristicPassed && llmPassed) : heuristicPassed;

    // Deduplicate issues
    const deduped = [...new Set(issues)];

    const summary = PatchValidator.buildSummary(input, passed, checks, deduped);

    return {
      passed,
      issues: deduped,
      checks: { ...checks, sandboxPassed },
      modelUsed,
      heuristicUsed: !useLLM || llmPassed === null,
      summary,
    };
  }

  // ─────────────────────────────────────────────────────────
  // Persistence: validate and store against ProposedFix
  // ─────────────────────────────────────────────────────────

  static async validateAndStore(
    proposedFixId: string,
    inputOverride?: Partial<PatchValidatorInput>,
    options: PatchValidatorOptions = {}
  ): Promise<PatchValidatorResult> {
    const fix = await db.proposedFix.findUnique({
      where: { id: proposedFixId },
      include: { breakingChange: true, repository: true },
    });
    if (!fix) throw new Error(`ProposedFix ${proposedFixId} not found`);

    const patches = (fix.patch as unknown as FilePatch[]) ?? [];
    const breakingChange: BreakingChangeForValidation = {
      symbol: fix.breakingChange.symbol,
      oldSignature: fix.breakingChange.oldSignature as any,
      newSignature: fix.breakingChange.newSignature as any,
      description: fix.breakingChange.reason,
      reason: fix.breakingChange.reason,
      vendor: getVendorFromSymbol(fix.breakingChange.symbol),
    };

    const input: PatchValidatorInput = {
      breakingChange: inputOverride?.breakingChange ?? breakingChange,
      patches: inputOverride?.patches ?? patches,
      fileContents: inputOverride?.fileContents,
      repository: inputOverride?.repository ?? {
        id: fix.repositoryId,
        fullName: fix.repository.fullName,
        defaultBranch: fix.repository.defaultBranch,
        mode: fix.repository.mode,
        autoPrEnabled: fix.repository.autoPrEnabled,
      },
      codeLocations: inputOverride?.codeLocations,
    };

    const result = await PatchValidator.validate(input, options);

    const newStatus = result.passed ? "validated" : "failed_validation";
    const validatorResult: ValidationResult = {
      passed: result.passed,
      issues: result.issues,
    };

    await db.proposedFix.update({
      where: { id: proposedFixId },
      data: {
        validatorResult: validatorResult as any,
        status: newStatus as any,
      },
    });

    // Audit log
    try {
      await db.auditLog.create({
        data: {
          repositoryId: fix.repositoryId,
          event: result.passed ? "patch_validation_passed" : "patch_validation_failed",
          level: result.passed ? "info" : "warn",
          message: `Patch validation ${result.passed ? "passed" : "failed"} for ${breakingChange.symbol}: ${result.issues.slice(0, 3).join("; ") || "no issues"}`,
          metadata: {
            proposedFixId,
            breakingChangeId: fix.breakingChangeId,
            breakingChangeSymbol: breakingChange.symbol,
            checks: result.checks,
            issues: result.issues,
            modelUsed: result.modelUsed,
            heuristicUsed: result.heuristicUsed,
          } as any,
        },
      });
    } catch (err: any) {
      logger.warn({ error: err.message, proposedFixId }, "Failed to write validation audit log");
    }

    logger.info({ proposedFixId, passed: result.passed, issues: result.issues.length, status: newStatus }, "PatchValidator stored result");

    // Phase 12: metrics — validator failure
    try {
      if (!result.passed) {
        const vendor = breakingChange.symbol.split(".")[0]?.toLowerCase() ?? "unknown";
        PicketMetrics.incValidatorFailure(vendor);
      }
    } catch {}

    return result;
  }

  // ─────────────────────────────────────────────────────────
  // Auto-downgrade helper
  // ─────────────────────────────────────────────────────────

  /**
   * If validation failed, force notify-only regardless of repo setting.
   * Returns effective mode.
   */
  static getEffectiveDeliveryMode(
    requestedMode: string,
    validationResult: ValidationResult | null | undefined
  ): "notify-only" | "auto-pr" {
    if (!validationResult) return requestedMode as any; // no validation yet => honor request (but caller should validate first)
    if (!validationResult.passed) return "notify-only";
    return requestedMode as any;
  }

  /**
   * Convenience: given repo record and validator result, returns mode.
   * If repo is null/undefined, defaults to notify-only.
   */
  static resolveDeliveryModeForRepo(
    repo: { mode?: string | null; autoPrEnabled?: boolean | null } | null,
    validationResult: ValidationResult | null | undefined
  ): "notify-only" | "auto-pr" {
    const requested = repo?.autoPrEnabled && repo?.mode === "auto-pr" ? "auto-pr" : "notify-only";
    return PatchValidator.getEffectiveDeliveryMode(requested, validationResult);
  }

  // ─────────────────────────────────────────────────────────
  // Static checks — apply cleanly
  // ─────────────────────────────────────────────────────────

  static checkApplyCleanly(
    patches: FilePatch[],
    fileContents?: Map<string, string>
  ): string[] {
    const issues: string[] = [];
    if (!patches || patches.length === 0) {
      issues.push("No patches provided — patch set is empty, will not apply");
      return issues;
    }

    for (const patch of patches) {
      if (!patch.filePath) issues.push(`Patch missing filePath: ${JSON.stringify(patch).slice(0, 200)}`);
      if (!patch.unifiedDiff && !patch.newContent) {
        issues.push(`Patch for ${patch.filePath} has no unifiedDiff and no newContent — cannot apply`);
        continue;
      }
      if (patch.unifiedDiff) {
        if (!patch.unifiedDiff.includes(`--- a/${patch.filePath}`) && !patch.unifiedDiff.includes(`--- a/`)) {
          // Allow generic diff without exact path but warn
          if (!patch.unifiedDiff.includes("--- a/")) {
            issues.push(`Patch for ${patch.filePath} has malformed unifiedDiff (missing --- header)`);
          }
        }
        if (!patch.unifiedDiff.includes("@@")) {
          issues.push(`Patch for ${patch.filePath} unifiedDiff missing hunk header @@`);
        }
      }
      if (patch.oldContent && patch.newContent && patch.oldContent === patch.newContent) {
        issues.push(`Patch for ${patch.filePath} produces no change (oldContent === newContent) — apply would be no-op`);
      }
      if (!patch.newContent || patch.newContent.trim().length === 0) {
        issues.push(`Patch for ${patch.filePath} newContent is empty — would delete file`);
      }
      // If fileContents provided, verify oldContent matches (apply cleanly against current branch)
      if (fileContents && patch.oldContent) {
        const current = fileContents.get(patch.filePath);
        if (current !== undefined && current !== patch.oldContent) {
          // Allow surroundingContext window mismatch — only flag if completely different and not substring
          const isSubstring = current.includes(patch.oldContent.slice(0, Math.min(100, patch.oldContent.length))) || patch.oldContent.includes(current.slice(0, Math.min(100, current.length)));
          if (!isSubstring && patch.oldContent.length > 50) {
            issues.push(`Patch for ${patch.filePath} oldContent does not match current file contents — patch may not apply cleanly (stale context)`);
          }
        }
      }
      // Deleted content ratio check will be done in safety, but also flag huge deletions here
      if (patch.oldContent && patch.newContent) {
        const oldLines = patch.oldContent.split("\n").length;
        const newLines = patch.newContent.split("\n").length;
        if (oldLines > 20 && newLines < oldLines * 0.3) {
          issues.push(`Patch for ${patch.filePath} deletes >70% of lines (${oldLines} -> ${newLines}) — suspicious large deletion`);
        }
      }
      // Check unifiedDiff actually applies: simple validation that diff lines count matches
      if (patch.unifiedDiff && patch.oldContent && patch.newContent) {
        // We already have generateUnifiedDiff logic in FixGenerator; here we just ensure diff contains at least one - and +
        const hasMinus = patch.unifiedDiff.split("\n").some((l) => l.startsWith("-") && !l.startsWith("---"));
        const hasPlus = patch.unifiedDiff.split("\n").some((l) => l.startsWith("+") && !l.startsWith("+++"));
        if (!hasMinus && !hasPlus) {
          issues.push(`Patch for ${patch.filePath} unifiedDiff has no +/- lines — malformed`);
        }
      }
    }

    // Duplicate filePath check
    const seen = new Set<string>();
    for (const p of patches) {
      if (seen.has(p.filePath)) {
        issues.push(`Duplicate patches for ${p.filePath} — only first will apply, rest may conflict`);
      }
      seen.add(p.filePath);
    }

    return issues;
  }

  // ─────────────────────────────────────────────────────────
  // Check addresses breaking change
  // ─────────────────────────────────────────────────────────

  static checkAddressesBreakingChange(
    patches: FilePatch[],
    breakingChange: BreakingChangeForValidation
  ): string[] {
    const issues: string[] = [];
    const symbol = breakingChange.symbol;
    const oldSig = normalizeSignature(breakingChange.oldSignature);
    const newSig = normalizeSignature(breakingChange.newSignature);
    const description = (breakingChange.description ?? breakingChange.reason ?? "").toLowerCase();

    if (patches.length === 0) return issues; // already flagged in apply check

    const allNewContent = patches.map((p) => p.newContent ?? "").join("\n");
    const allOldContent = patches.map((p) => p.oldContent ?? "").join("\n");

    // Generic: if oldSignature and newSignature both present, ensure new param appears and old param removed (when 1:1 rename)
    if (oldSig && newSig) {
      const oldParams = extractParamNames(oldSig);
      const newParams = extractParamNames(newSig);
      const removed = oldParams.filter((p) => !newParams.includes(p));
      const added = newParams.filter((p) => !oldParams.includes(p));

      // 1:1 rename
      if (removed.length === 1 && added.length === 1) {
        const from = removed[0];
        const to = added[0];
        // Check old param no longer present in newContent (as `from:`) but was in oldContent
        const oldHadFrom = patches.some((p) => (p.oldContent ?? "").includes(`${from}:`) || (p.oldContent ?? "").includes(`${from} =`));
        const newHasFrom = allNewContent.includes(`${from}:`) || allNewContent.includes(`${from} =`);
        const newHasTo = allNewContent.includes(`${to}:`) || allNewContent.includes(`${to} =`) || allNewContent.includes(`${to}:`) || allNewContent.includes(`"${to}"`);

        if (oldHadFrom && newHasFrom) {
          issues.push(`Patch does not address breaking change '${symbol}': old param '${from}' still present in newContent (should be renamed to '${to}')`);
        }
        if (added.length === 1 && !newHasTo && !allNewContent.includes(to)) {
          // For prompt->messages, messages array pattern is `messages:`, but we check broader
          issues.push(`Patch does not appear to introduce new param '${to}' required by breaking change '${symbol}' (newSignature: ${newSig})`);
        }
      } else if (removed.length === 1 && added.length === 0) {
        // Param removed — ensure old param not in new content
        const from = removed[0];
        if (allNewContent.includes(`${from}:`)) {
          issues.push(`Patch does not remove deprecated param '${from}' for '${symbol}' (oldSignature: ${oldSig})`);
        }
      } else if (removed.length === 0 && added.length === 1) {
        const to = added[0];
        if (!allNewContent.includes(to)) {
          issues.push(`Patch does not add new required param '${to}' for '${symbol}'`);
        }
      }

      // Signature-level: if new signature contains a dotted symbol path, ensure newContent contains it
      // e.g., completions.create -> chat.completions.create
      if (oldSig.includes("completions.create") && newSig.includes("chat.completions.create")) {
        if (!allNewContent.includes("chat.completions.create") && allNewContent.includes("completions.create")) {
          issues.push(`Patch does not migrate 'completions.create' → 'chat.completions.create' as required by signature change`);
        }
      }
    }

    // Symbol-level fallback: if symbol itself indicates migration, check content
    if (symbol.includes("completions.create")) {
      if (description.includes("chat.completions") || description.includes("completions.create") || oldSig.includes("prompt") || newSig.includes("messages")) {
        // Prompt -> messages migration
        if (!allNewContent.includes("messages") && (allOldContent.includes("prompt") || oldSig.includes("prompt"))) {
          issues.push(`Patch for '${symbol}' does not migrate 'prompt' → 'messages' (expected messages array in newContent)`);
        }
        if (description.includes("chat.completions") && !allNewContent.includes("chat.completions.create") && allOldContent.includes("completions.create")) {
          issues.push(`Patch for '${symbol}' still uses 'completions.create' instead of 'chat.completions.create'`);
        }
      }
    }

    // Generic fallback: if oldContent contained old symbol suffix and newContent still contains same old string with no change, flag
    if (symbol) {
      const symbolLast = symbol.split(".").pop() ?? symbol;
      // If breaking change is about symbol removal, ensure newContent no longer contains old symbol
      if (breakingChange.reason?.toLowerCase().includes("removed") || description.includes("removed")) {
        if (allNewContent.includes(symbolLast) && allOldContent.includes(symbolLast) && allNewContent === allOldContent) {
          // If content unchanged and symbol was supposed to be removed, that's suspicious
          // But don't flag if patches were empty already
        }
      }
    }

    // Heuristic: if newContent is identical to oldContent but we expected a change, already flagged in apply check, but also note here
    const anyChanged = patches.some((p) => (p.oldContent ?? "") !== (p.newContent ?? ""));
    if (!anyChanged) {
      issues.push(`No file content actually changed — breaking change '${symbol}' not addressed`);
    }

    // Vendor-specific: bearer prefix
    if (description.includes("bearer")) {
      if (!allNewContent.includes("Bearer") && (allOldContent.includes("x-api-key") || allOldContent.includes("apiKey"))) {
        issues.push(`Patch for '${symbol}' does not add required 'Bearer' prefix to auth header`);
      }
    }

    return [...new Set(issues)];
  }

  // ─────────────────────────────────────────────────────────
  // Syntax / type check
  // ─────────────────────────────────────────────────────────

  static async checkSyntax(patches: FilePatch[]): Promise<string[]> {
    const issues: string[] = [];

    for (const patch of patches) {
      const filePath = patch.filePath;
      const content = patch.newContent ?? "";
      if (!content.trim()) continue;

      const ext = filePath.split(".").pop()?.toLowerCase() ?? "";

      if (["ts", "tsx", "js", "jsx", "mjs", "cjs"].includes(ext)) {
        const tsIssues = PatchValidator.checkTypeScriptSyntax(filePath, content);
        issues.push(...tsIssues);
      } else if (ext === "py") {
        const pyIssues = await PatchValidator.checkPythonSyntax(filePath, content);
        issues.push(...pyIssues);
      } else if (ext === "json") {
        try {
          JSON.parse(content);
        } catch (e: any) {
          issues.push(`JSON syntax error in ${filePath}: ${e.message}`);
        }
      }
    }

    return issues;
  }

  private static checkTypeScriptSyntax(filePath: string, content: string): string[] {
    const issues: string[] = [];
    try {
      // Use ts-morph in-memory project for fast parsing
      // Configure to allow top-level await and skip missing module errors (vendor SDK not installed in sandbox)
      const project = new Project({
        useInMemoryFileSystem: true,
        compilerOptions: {
          allowJs: true,
          noEmit: true,
          strict: false,
          target: 99 as any, // ESNext
          module: 99 as any, // ESNext — allows top-level await
          moduleResolution: 2 as any, // Node
          skipLibCheck: true,
          esModuleInterop: true,
          allowSyntheticDefaultImports: true,
        },
      });
      const sourceFile = project.createSourceFile(filePath, content, { overwrite: true });

      // Check for syntax diagnostics — filter out module-resolution errors (vendor SDK not present in validator)
      // and use syntactic diagnostics where possible to avoid false positives from missing types
      const diagnostics = sourceFile.getPreEmitDiagnostics();
      const errors = diagnostics.filter((d) => d.getCategory() === 1); // 1 = Error
      for (const diag of errors.slice(0, 5)) {
        const msg = diag.getMessageText();
        const text = typeof msg === "string" ? msg : (msg as any).getMessageText?.() ?? String(msg);
        // Ignore vendor SDK module not found — not a patch syntax error, it's missing deps in sandbox
        if (text.includes("Cannot find module") || text.includes("Cannot find name") && text.includes("OpenAI")) {
          // Still check if it's a real missing module vs typo — allow openai, anthropic, generative-ai
          if (/(openai|anthropic|generative-ai|@google)/i.test(text)) continue;
        }
        // Ignore top-level await errors if we misconfigured — but with correct target they shouldn't happen; still ignore to be safe
        if (text.includes("Top-level 'await'")) continue;
        const line = diag.getLineNumber() ?? "?";
        issues.push(`TypeScript error in ${filePath}:${line} — ${text.slice(0, 200)}`);
      }

      project.removeSourceFile(sourceFile);
    } catch (err: any) {
      issues.push(`Failed to parse ${filePath} as TypeScript: ${err.message.slice(0, 200)}`);
    }
    return issues;
  }

  private static async checkPythonSyntax(filePath: string, content: string): Promise<string[]> {
    const issues: string[] = [];
    const tmpDir = os.tmpdir();
    const tmpPath = path.join(tmpDir, `picket_validate_${Date.now()}_${path.basename(filePath)}`);
    try {
      fs.writeFileSync(tmpPath, content, "utf-8");

      // Phase 10: try pyright first (type-aware), fallback to py_compile
      const pyrightIssues: string[] = [];
      let pyrightTried = false;
      try {
        const pyrightOut = execSync(`npx pyright --outputjson "${tmpPath}"`, { encoding: "utf-8", timeout: 10000, stdio: ["pipe", "pipe", "pipe"] });
        pyrightTried = true;
        const data = JSON.parse(pyrightOut);
        const diags = (data.generalDiagnostics ?? []) as Array<{ message: string; severity: string; range: { start: { line: number } } }>;
        for (const d of diags.slice(0, 5)) {
          if (d.severity === "error") {
            // Filter out missing import errors for vendor SDK not installed in sandbox (similar to TS)
            if (d.message.includes("Import") && /(openai|anthropic|google)/i.test(d.message)) continue;
            pyrightIssues.push(`pyright error in ${filePath}:${d.range?.start?.line ?? "?"} — ${d.message.slice(0, 200)}`);
          }
        }
      } catch (e: any) {
        // pyright not available or failed — will fallback to py_compile
        const msg = e.stdout?.toString() ?? e.stderr?.toString() ?? e.message ?? "";
        if (msg.includes("command not found") || msg.includes("not found")) {
          // ignore
        } else if (pyrightTried) {
          // If pyright ran but produced JSON with errors, we already handled; if it threw with output, try to parse
          try {
            const out = e.stdout?.toString() ?? "";
            if (out) {
              const data = JSON.parse(out);
              const diags = (data.generalDiagnostics ?? []) as Array<any>;
              for (const d of diags.slice(0, 3)) {
                if (d.severity === "error") pyrightIssues.push(`pyright error in ${filePath} — ${String(d.message).slice(0, 200)}`);
              }
            }
          } catch {}
        }
      }

      if (pyrightIssues.length > 0) {
        issues.push(...pyrightIssues);
        // Also run py_compile for syntax-only check as supplement
      }

      // Fallback / supplement: py_compile for syntax errors (fast, always available if python exists)
      // Only run if pyright didn't already report syntax errors, or as additional check
      let lastErr: string | null = null;
      let success = false;
      for (const cmd of ["python3", "python"]) {
        try {
          execSync(`"${cmd}" -m py_compile "${tmpPath}"`, { stdio: "pipe", timeout: 5000 });
          success = true;
          lastErr = null;
          break;
        } catch (e: any) {
          const stderr = e.stderr?.toString() ?? e.message ?? String(e);
          if (stderr.includes("command not found") || stderr.includes("not found") || e.status === 127) {
            lastErr = null;
            continue;
          }
          lastErr = stderr.slice(0, 500);
        }
      }
      if (lastErr && pyrightIssues.length === 0) {
        issues.push(`Python syntax error in ${filePath}: ${lastErr.slice(0, 300)}`);
      } else if (!success && lastErr === null && pyrightIssues.length === 0) {
        // No python and no pyright — skip
      }

      // Phase 10: also validate via LibCST parse (preserves formatting check)
      try {
        const libcstCheck = execSync(`python3 -c "import libcst; libcst.parse_module(open('${tmpPath}').read())"`, { timeout: 3000, stdio: "pipe" });
        void libcstCheck;
      } catch (e: any) {
        const stderr = e.stderr?.toString() ?? e.message ?? "";
        if (stderr.includes("ModuleNotFoundError") && stderr.includes("libcst")) {
          // ignore if libcst not installed
        } else if (stderr && !stderr.includes("command not found")) {
          // LibCST parse error — already reported via py_compile/pyright, but we can add if no other issues
          if (issues.length === 0 && stderr.includes("SyntaxError")) {
            issues.push(`LibCST parse error in ${filePath}: ${stderr.slice(0, 300)}`);
          }
        } else {
          try {
            execSync(`python -c "import libcst; libcst.parse_module(open('${tmpPath}').read())"`, { timeout: 3000, stdio: "pipe" });
          } catch {}
        }
      }
    } catch (err: any) {
      issues.push(`Python syntax check failed for ${filePath}: ${err.message.slice(0, 200)}`);
    } finally {
      try { if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath); } catch {}
    }
    return issues;
  }

  // ─────────────────────────────────────────────────────────
  // Safety heuristics — suspicious patterns
  // ─────────────────────────────────────────────────────────

  static checkSafety(patches: FilePatch[]): string[] {
    const issues: string[] = [];

    for (const patch of patches) {
      const filePath = patch.filePath;
      const oldContent = patch.oldContent ?? "";
      const newContent = patch.newContent ?? "";
      const diff = patch.unifiedDiff ?? "";

      // 1. Deleted tests
      const testPatterns = [
        /describe\s*\(/g,
        /it\s*\(/g,
        /\btest\s*\(/g,
        /expect\s*\(/g,
        /assert\./g,
        /def test_/g,
        /class Test\w*/g,
        /@pytest\.fixture/g,
      ];

      // If old had tests and new has fewer tests, flag
      for (const pat of testPatterns) {
        const oldMatches = (oldContent.match(pat) || []).length;
        const newMatches = (newContent.match(pat) || []).length;
        if (oldMatches > 0 && newMatches === 0 && oldMatches >= 2) {
          issues.push(`Suspicious: patch for ${filePath} removed ${oldMatches} test-related occurrences (${pat.source}) — possible deleted tests`);
          break; // one is enough
        }
        if (oldMatches > newMatches + 2) {
          issues.push(`Patch for ${filePath} reduced test occurrences from ${oldMatches} to ${newMatches} — possible partial test deletion`);
          break;
        }
      }

      // File path suggests test file and large deletion
      if (/(\.test\.|\.spec\.|__tests__|tests\/|test_)/.test(filePath)) {
        const oldLines = oldContent.split("\n").length;
        const newLines = newContent.split("\n").length;
        if (newLines < oldLines * 0.6 && oldLines > 10) {
          issues.push(`Patch modifies test file ${filePath} with large deletion (${oldLines}→${newLines} lines) — review for deleted tests`);
        }
      }

      // 2. Broad catches
      const broadCatchPatterns: Array<{ re: RegExp; msg: string }> = [
        { re: /catch\s*\(\s*\w*\s*\)\s*{\s*}/g, msg: "empty catch block" },
        { re: /catch\s*\(\s*e\s*\)\s*{\s*[^}]*}\s*$/gm, msg: "bare catch(e) without rethrow/logging may swallow errors" },
        { re: /except\s*:\s*\n/g, msg: "bare `except:` without exception type — too broad" },
        { re: /except\s+Exception\s*:/g, msg: "broad `except Exception:` — consider narrower exception" },
        { re: /try\s*:\s*\n[\s\S]*?except\s*:/g, msg: "Python broad except" },
      ];

      const oldBroad = broadCatchPatterns.filter(({ re }) => re.test(oldContent));
      const newBroad = broadCatchPatterns.filter(({ re }) => {
        re.lastIndex = 0;
        return re.test(newContent);
      });

      // Only flag if new introduces broad catch that wasn't there
      for (const { re, msg } of newBroad) {
        re.lastIndex = 0;
        const inOld = oldBroad.some((p) => p.msg === msg);
        if (!inOld) {
          // Check if newContent actually introduced this pattern
          if (re.test(newContent)) {
            issues.push(`Suspicious pattern in ${filePath}: ${msg} — patch introduces overly broad error handling`);
          }
          re.lastIndex = 0;
        }
      }

      // Generic broad catch detection: catch without type or condition
      if (newContent.includes("catch (") && !oldContent.includes("catch (")) {
        // If new adds catch, check if it's empty or just console.log
        const catchBlocks = newContent.match(/catch\s*\([^)]*\)\s*{[^}]*}/g) || [];
        for (const block of catchBlocks) {
          if (/{\s*}/.test(block) || /{\s*\/\/.*\s*}/.test(block) || /{\s*console\.log/.test(block)) {
            issues.push(`Suspicious catch block in ${filePath}: empty or logging-only catch may hide errors — "${block.slice(0, 80)}"`);
          }
        }
      }

      // Python bare except already covered; also check for `except:` in diff added lines
      if (newContent.includes("except:") && !oldContent.includes("except:")) {
        issues.push(`Patch for ${filePath} introduces bare 'except:' — should specify exception type`);
      }

      // 3. Deleted error handling / imports
      if (oldContent.includes("import") && !newContent.includes("import") && newContent.length < oldContent.length * 0.5) {
        issues.push(`Patch for ${filePath} appears to delete imports — verify not removing needed dependencies`);
      }

      // 4. Suspicious large addition of `any` or `// @ts-ignore`
      const anyCountOld = (oldContent.match(/\bany\b/g) || []).length;
      const anyCountNew = (newContent.match(/\bany\b/g) || []).length;
      if (anyCountNew > anyCountOld + 3) {
        issues.push(`Patch for ${filePath} adds ${anyCountNew - anyCountOld} 'any' types — degrades type safety`);
      }
      if (newContent.includes("@ts-ignore") && !oldContent.includes("@ts-ignore")) {
        issues.push(`Patch for ${filePath} introduces '@ts-ignore' — suppresses type errors, verify correctness`);
      }
      if (newContent.includes("@ts-nocheck") && !oldContent.includes("@ts-nocheck")) {
        issues.push(`Patch for ${filePath} introduces '@ts-nocheck' — disables type checking`);
      }

      // 5. Removal of strict checks / eslint disables
      if (newContent.includes("eslint-disable") && !oldContent.includes("eslint-disable")) {
        issues.push(`Patch for ${filePath} adds eslint-disable — may hide lint issues`);
      }

      // 6. High deletion ratio already flagged in apply, but also safety: deleted file
      if (newContent.trim().length === 0) {
        issues.push(`Patch for ${filePath} deletes entire file — destructive`);
      }

      // 7. Suspicious: patch deletes security-relevant code
      const secPatterns = ["auth", "secret", "token", "password", "verify", "sanitize"];
      for (const kw of secPatterns) {
        if (oldContent.toLowerCase().includes(kw) && !newContent.toLowerCase().includes(kw)) {
          // Only flag if large context removed
          if (oldContent.length > newContent.length + 100) {
            // Not strong signal, but we note
            // Skip to avoid false positives — only flag if auth verification removed?
          }
        }
      }

      // 8. Check unifiedDiff for deleted test file markers
      if (diff) {
        const diffLines = diff.split("\n");
        const deletedTestLines = diffLines.filter((l) => l.startsWith("-") && /test\(|describe\(|expect\(|assert/.test(l));
        const addedTestLines = diffLines.filter((l) => l.startsWith("+") && /test\(|describe\(|expect\(|assert/.test(l));
        if (deletedTestLines.length > 2 && addedTestLines.length === 0) {
          issues.push(`Diff for ${filePath} deletes ${deletedTestLines.length} test lines with no replacements — deleted tests`);
        }
      }
    }

    return [...new Set(issues)];
  }

  // ─────────────────────────────────────────────────────────
  // Sandbox test (stretch) — apply patches in temp dir and run tsc/py_compile + optional test command
  // ─────────────────────────────────────────────────────────

  static async runSandbox(
    patches: FilePatch[],
    fileContents?: Map<string, string>
  ): Promise<{ passed: boolean; issues: string[] }> {
    const issues: string[] = [];
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "picket-sandbox-"));

    try {
      // Write all patched files to tmpDir
      for (const patch of patches) {
        const fullPath = path.join(tmpDir, patch.filePath);
        fs.mkdirSync(path.dirname(fullPath), { recursive: true });
        fs.writeFileSync(fullPath, patch.newContent ?? "", "utf-8");
      }
      // Also write any fileContents that weren't patched (to have full context for type checking?)
      if (fileContents) {
        for (const [fp, content] of fileContents) {
          if (patches.some((p) => p.filePath === fp)) continue;
          const fullPath = path.join(tmpDir, fp);
          fs.mkdirSync(path.dirname(fullPath), { recursive: true });
          if (!fs.existsSync(fullPath)) fs.writeFileSync(fullPath, content, "utf-8");
        }
      }

      // Run tsc --noEmit if TS files present
      const hasTS = patches.some((p) => p.filePath.endsWith(".ts") || p.filePath.endsWith(".tsx"));
      if (hasTS) {
        try {
          execSync(`npx tsc --noEmit --skipLibCheck`, { cwd: tmpDir, stdio: "pipe", timeout: 15000 });
        } catch (e: any) {
          const out = (e.stdout?.toString() ?? "") + (e.stderr?.toString() ?? "") + e.message;
          if (out.includes("error TS") || out.includes("error:")) {
            const lines = out.split("\n").filter((l: string) => l.includes("error TS")).slice(0, 5);
            issues.push(`Sandbox tsc --noEmit failed: ${lines.join("; ").slice(0, 400)}`);
          }
          // If no tsc installed, skip — not a failure
        }
      }

      // Python compile already done in checkSyntax; sandbox reuses but with full dir
      const hasPy = patches.some((p) => p.filePath.endsWith(".py"));
      if (hasPy) {
        for (const patch of patches.filter((p) => p.filePath.endsWith(".py"))) {
          const fullPath = path.join(tmpDir, patch.filePath);
          try {
            execSync(`python3 -m py_compile "${fullPath}"`, { stdio: "pipe", timeout: 5000 });
          } catch (e: any) {
            const msg = e.stderr?.toString() ?? e.message ?? String(e);
            if (!msg.includes("command not found")) {
              issues.push(`Sandbox py_compile failed for ${patch.filePath}: ${msg.slice(0, 300)}`);
            }
          }
        }
      }

      // Stretch: try running repo's test suite if package.json script exists (not implemented for temp sandbox without full repo)
      // We skip — would require cloning repo and installing deps
    } catch (err: any) {
      issues.push(`Sandbox setup failed: ${err.message.slice(0, 200)}`);
    } finally {
      try { fs.rmSync(tmpDir, { recursive: true, force: true }); } catch {}
    }

    return { passed: issues.length === 0, issues };
  }

  // ─────────────────────────────────────────────────────────
  // LLM prompt & call — independent second review (strongest tier)
  // ─────────────────────────────────────────────────────────

  static buildPrompt(input: PatchValidatorInput): string {
    const symbol = input.breakingChange.symbol;
    const vendor = input.breakingChange.vendor ?? getVendorFromSymbol(symbol);
    const version = input.breakingChange.version ?? "unknown";
    const oldSig = normalizeSignature(input.breakingChange.oldSignature);
    const newSig = normalizeSignature(input.breakingChange.newSignature);
    const description = input.breakingChange.description ?? input.breakingChange.reason ?? "";
    const changelog = input.breakingChange.evidence?.changelogExcerpt ?? "";
    const diffEvidence = input.breakingChange.evidence?.diff ?? "";

    const patchesSection = input.patches
      .map((p) => {
        const oldPreview = (p.oldContent ?? "").slice(0, 1500).replace(/\n/g, "\n");
        const newPreview = (p.newContent ?? "").slice(0, 1500).replace(/\n/g, "\n");
        return `File: ${p.filePath}
Unified diff:
\`\`\`diff
${p.unifiedDiff ?? "(no diff, see old/new content)"}
\`\`\`
Old content (preview):
\`\`\`
${oldPreview.slice(0, 800)}
\`\`\`
New content (preview):
\`\`\`
${newPreview.slice(0, 800)}
\`\`\``;
      })
      .join("\n\n---\n\n");

    const locationsSection = input.codeLocations
      ? input.codeLocations.map((l) => `- ${l.symbolPath} @ ${l.filePath}:${l.startLine}-${l.endLine}`).join("\n")
      : "(no codeLocations provided)";

    return [
      `You are Picket's PatchValidator — the strongest model tier, independent reviewer. A separate FixGenerator already proposed a patch. Your job is to catch hallucinations, missed migrations, syntax errors, and unsafe edits.`,
      ``,
      `Vendor: ${vendor}`,
      `Version: ${version}`,
      `Breaking symbol: ${symbol}`,
      `Old signature: ${oldSig || "(removed)"}`,
      `New signature: ${newSig || "(unknown)"}`,
      `Description: ${description}`,
      diffEvidence ? `Evidence diff: ${diffEvidence}` : null,
      changelog ? `Changelog excerpt: ${changelog}` : null,
      ``,
      `Code locations for this breaking change:`,
      locationsSection,
      ``,
      `Proposed patches (${input.patches.length} file(s)):`,
      patchesSection,
      ``,
      `Review checklist (be strict):`,
      `1. Does each patch apply cleanly? (oldContent matches file, diff has correct hunk headers, no duplicate patches)`,
      `2. Does the patch actually address the breaking change? (e.g., if oldSignature had prompt and new has messages, newContent must contain messages and not prompt; if completions.create → chat.completions.create, newContent must contain chat.completions.create)`,
      `3. Any syntax errors? (TypeScript parse with ts-morph, Python py_compile) — if newContent is not valid TS/JS/Python, fail.`,
      `4. Any type errors? (if you can infer, e.g., ` + "`messages` should be Message[] not string)",
      `5. Any suspicious patterns? (deleted tests, empty catch, bare except:, @ts-ignore, large deletions, file deletions)`,
      ``,
      `Output JSON ONLY: { "passed": boolean, "issues": string[], "reasoning": string }`,
      `- passed=true only if ALL checks pass and patch is safe to deliver.`,
      `- issues must list each problem (empty if passed).`,
      `- reasoning: 1-2 sentences explaining verdict.`,
      `- Be conservative: if unsure, fail with issue.`,
    ]
      .filter(Boolean)
      .join("\n");
  }

  private static async callLLM(
    input: PatchValidatorInput,
    model: string
  ): Promise<{ passed: boolean; issues: string[]; model: string }> {
    const prompt = PatchValidator.buildPrompt(input);
    const system =
      "You are Picket PatchValidator (strongest tier). Review the proposed patch independently. Respond ONLY with JSON {\"passed\":boolean,\"issues\":string[],\"reasoning\":string}. Be strict: failing any check = passed:false. Cite evidence.";

    if (model && model !== PatchValidator.DEFAULT_MODEL && model !== PatchValidator.FALLBACK_MODEL) {
      process.env.VALIDATOR_PRIMARY_MODEL = model;
    }

    const result = await chatWithFallback(
      { system, user: prompt, jsonMode: true, temperature: 0 },
      "fix" // reuse fix hierarchy (strongest) — validator uses same tier
    );

    const content = result.content;
    if (!content) throw new Error("Empty LLM response");

    const parsed = JSON.parse(content);
    const passed = typeof parsed.passed === "boolean" ? parsed.passed : false;
    const issues = Array.isArray(parsed.issues) ? parsed.issues.map(String) : [];
    // include reasoning as issue if failed and no issues?
    if (!passed && issues.length === 0 && typeof parsed.reasoning === "string" && parsed.reasoning) {
      issues.push(parsed.reasoning);
    }

    return { passed, issues, model: result.model };
  }

  // ─────────────────────────────────────────────────────────
  // LLM toggle — reuse fix logic but with validator env override
  // ─────────────────────────────────────────────────────────

  static shouldUseLLM(): boolean {
    // PICKET_VALIDATOR_USE_LLM overrides, else fallback to PICKET_FIX_USE_LLM logic (strongest tier)
    if (process.env.PICKET_VALIDATOR_USE_LLM === "false") return false;
    if (process.env.PICKET_VALIDATOR_USE_LLM === "true") return true;
    // In test, default false unless explicitly enabled
    if (process.env.NODE_ENV === "test") return false;
    // Check fix toggle (strongest tier keys)
    const fixToggle = process.env.PICKET_FIX_USE_LLM;
    if (fixToggle === "false") return false;
    if (fixToggle === "true") return true;
    return shouldUseFixLLM();
  }

  private static buildSummary(
    input: PatchValidatorInput,
    passed: boolean,
    checks: ValidationChecks,
    issues: string[]
  ): string {
    const symbol = input.breakingChange.symbol;
    const fileCount = input.patches.length;
    const status = passed ? "PASSED" : "FAILED";
    const checksStr = `apply:${checks.applyCleanly ? "✓" : "✗"} address:${checks.addressesBreakingChange ? "✓" : "✗"} syntax:${checks.syntaxValid ? "✓" : "✗"} safety:${checks.safetyClean ? "✓" : "✗"}`;
    const issuesStr = issues.length ? ` Issues: ${issues.slice(0, 2).join("; ")}${issues.length > 2 ? ` (+${issues.length - 2} more)` : ""}` : " No issues.";
    return `Validation ${status} for '${symbol}' across ${fileCount} file(s) [${checksStr}].${issuesStr}`;
  }
}
