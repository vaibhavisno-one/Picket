import { db } from "@picket/db";
import { logger } from "../utils/logger.js";
import type { BreakingChangeClassification } from "@picket/shared";
import { chatWithFallback, shouldUseClassifierLLM } from "./llm-client.js";
import { PicketMetrics } from "./metrics.js";

// ─────────────────────────────────────────────────────────────
// Types
// ─────────────────────────────────────────────────────────────

export interface EvidenceBundle {
  symbol: string;
  changeType: "removed" | "signature" | "kind" | "deprecated" | "added";
  oldSignature?: string;
  newSignature?: string;
  oldKind?: string;
  newKind?: string;
  diff: string;
  changelogExcerpt: string;
}

export interface ClassificationResult {
  classification: BreakingChangeClassification;
  confidence: number; // 0..1
  reason: string;
  affectedSymbols: string[];
  evidence: { diff: string; changelogExcerpt: string };
  requiresHumanReview: boolean;
  // optional LLM metadata
  llmUsed?: boolean;
  llmModel?: string;
}

export interface ClassifierOptions {
  useLLM?: boolean;
  llmModel?: string; // default gpt-4o-mini for cheap tier per plan
}

// ─────────────────────────────────────────────────────────────
// Heuristic helpers
// ─────────────────────────────────────────────────────────────

function clampConfidence(v: number): number {
  return Math.min(1, Math.max(0, Math.round(v * 100) / 100));
}

function changelogMentionsBreaking(excerpt: string): boolean {
  return /breaking|incompatible|removed|renamed|migration|deprecat/i.test(excerpt);
}

function changelogMentionsSymbol(excerpt: string, symbol: string): boolean {
  const parts = symbol.split(".").filter((p) => p.length > 2).map((p) => p.toLowerCase());
  const lower = excerpt.toLowerCase();
  return parts.some((part) => lower.includes(part));
}

function signatureImpliesBreaking(oldSig?: string, newSig?: string): { breaking: boolean; nuance: string } {
  if (!oldSig || !newSig) return { breaking: true, nuance: "signature missing in diff" };
  const oldParams = extractParamTokens(oldSig);
  const newParams = extractParamTokens(newSig);
  // Very lightweight heuristic: if new signature adds '?' optional params only, treat as less breaking
  // We approximate by counting '?' in new not in old
  const oldOptional = (oldSig.match(/\?/g) || []).length;
  const newOptional = (newSig.match(/\?/g) || []).length;
  if (newParams.length > oldParams.length && newOptional > oldOptional) {
    return { breaking: false, nuance: "new optional param added" };
  }
  return { breaking: true, nuance: "signature tokens changed" };
}

function extractParamTokens(sig: string): string[] {
  // Extract words that look like param names/types
  return sig.match(/[a-zA-Z_][a-zA-Z0-9_]*/g) || [];
}

// ─────────────────────────────────────────────────────────────
// Classifier
// ─────────────────────────────────────────────────────────────

export class BreakingChangeClassifier {
  private static readonly DEFAULT_MODEL = "muse-spark-1.2-free";

  /**
   * Pure heuristic classification — deterministic, no network.
   * Rules per plan:
   *  - removed symbol           => breaking, high confidence (0.92)
   *  - kind changed             => breaking, high confidence (0.90)
   *  - signature changed        => breaking (0.85) unless heuristic says optional-add => unsure (0.55)
   *  - deprecated flag added    => unsure, low confidence (0.40) — behavior-only
   *  - added                    => non-breaking (0.95)
   * Changelog signals nudge confidence ±0.05.
   */
   static classifyHeuristic(bundle: EvidenceBundle, trackMetrics = true): ClassificationResult {
    const base: Omit<ClassificationResult, "evidence" | "requiresHumanReview"> & { evidence?: any } = {
      classification: "unsure",
      confidence: 0.5,
      reason: "",
      affectedSymbols: [bundle.symbol],
      llmUsed: false,
    };

    switch (bundle.changeType) {
      case "removed": {
        base.classification = "breaking";
        base.confidence = 0.92;
        base.reason = `Symbol '${bundle.symbol}' was removed from the public API. Any call site will fail to resolve.`;
        if (changelogMentionsSymbol(bundle.changelogExcerpt, bundle.symbol)) {
          base.confidence = clampConfidence(base.confidence + 0.03);
          base.reason += " Changelog confirms removal.";
        } else if (changelogMentionsBreaking(bundle.changelogExcerpt)) {
          base.confidence = clampConfidence(base.confidence + 0.01);
        }
        break;
      }
      case "kind": {
        base.classification = "breaking";
        base.confidence = 0.90;
        base.reason = `Symbol '${bundle.symbol}' changed kind from '${bundle.oldKind ?? "unknown"}' to '${bundle.newKind ?? "unknown"}'. Import or usage will break.`;
        break;
      }
      case "signature": {
        const { breaking, nuance } = signatureImpliesBreaking(bundle.oldSignature, bundle.newSignature);
        if (breaking) {
          base.classification = "breaking";
          base.confidence = 0.85;
          base.reason = `Signature changed for '${bundle.symbol}': ${nuance}. Old: ${bundle.oldSignature ?? "?"} New: ${bundle.newSignature ?? "?"}`;
          if (changelogMentionsSymbol(bundle.changelogExcerpt, bundle.symbol) && changelogMentionsBreaking(bundle.changelogExcerpt)) {
            base.confidence = clampConfidence(base.confidence + 0.05);
            base.reason += " Changelog describes this as breaking.";
          } else if (changelogMentionsBreaking(bundle.changelogExcerpt)) {
            base.confidence = clampConfidence(base.confidence + 0.02);
          }
        } else {
          base.classification = "non-breaking";
          base.confidence = 0.65;
          base.reason = `Signature change for '${bundle.symbol}' appears to only add optional params: ${nuance}. Likely non-breaking.`;
          // Nudge toward unsure if changelog says otherwise
          if (changelogMentionsBreaking(bundle.changelogExcerpt)) {
            base.classification = "unsure";
            base.confidence = 0.55;
            base.reason += " However changelog mentions breaking changes — needs review.";
          }
        }
        break;
      }
      case "deprecated": {
        base.classification = "unsure";
        base.confidence = 0.40;
        base.reason = `Symbol '${bundle.symbol}' was marked @deprecated but not removed. No immediate break; flag for human triage.`;
        if (changelogMentionsSymbol(bundle.changelogExcerpt, bundle.symbol)) {
          base.confidence = clampConfidence(base.confidence + 0.05);
        }
        break;
      }
      case "added": {
        base.classification = "non-breaking";
        base.confidence = 0.95;
        base.reason = `Symbol '${bundle.symbol}' was added in new version. Additive change is non-breaking.`;
        break;
      }
    }

    const requiresHumanReview = base.classification === "unsure" || base.confidence < 0.6;

    const result: ClassificationResult = {
      classification: base.classification,
      confidence: clampConfidence(base.confidence),
      reason: base.reason,
      affectedSymbols: base.affectedSymbols,
      evidence: { diff: bundle.diff, changelogExcerpt: bundle.changelogExcerpt },
      requiresHumanReview,
      llmUsed: false,
    };

    // Phase 12: metrics
    if (trackMetrics) {
      try {
        const vendor = bundle.symbol.split(".")[0]?.toLowerCase() ?? "unknown";
        PicketMetrics.incClassification(result.classification, vendor);
        if (result.classification === "unsure") PicketMetrics.incUnsure(vendor);
      } catch {}
    }

    return result;
  }

  /**
   * LLM-enhanced classification.
   * If useLLM false or no API key → fallback to heuristic.
   * When LLM is used, we call OPENAI_API_KEY via Chat Completions, parsing JSON.
   * Prompt is few-shot per plan (vendor-specific patterns like OpenAI model param rename).
   */
  static async classify(
    bundle: EvidenceBundle,
    options: ClassifierOptions = {}
  ): Promise<ClassificationResult> {
    const useLLM = options.useLLM ?? BreakingChangeClassifier.shouldUseLLM();
    if (!useLLM) {
      return BreakingChangeClassifier.classifyHeuristic(bundle, true);
    }

    const heuristic = BreakingChangeClassifier.classifyHeuristic(bundle, false);
    try {
      const llmResult = await BreakingChangeClassifier.callLLM(bundle, options.llmModel ?? BreakingChangeClassifier.DEFAULT_MODEL);
      // Merge: LLM provides classification + reason, but we clamp confidence and preserve evidence
      const merged: ClassificationResult = {
        classification: llmResult.classification,
        confidence: clampConfidence(llmResult.confidence),
        reason: llmResult.reason,
        affectedSymbols: [bundle.symbol],
        evidence: { diff: bundle.diff, changelogExcerpt: bundle.changelogExcerpt },
        requiresHumanReview: llmResult.classification === "unsure" || llmResult.confidence < 0.6,
        llmUsed: true,
        llmModel: options.llmModel ?? BreakingChangeClassifier.DEFAULT_MODEL,
      };
      logger.debug(
        { symbol: bundle.symbol, heuristic: heuristic.classification, llm: merged.classification },
        "LLM classification merged with heuristic"
      );
      // Phase 12: metrics for LLM result
      try {
        const vendor = bundle.symbol.split(".")[0]?.toLowerCase() ?? "unknown";
        PicketMetrics.incClassification(merged.classification, vendor);
        if (merged.classification === "unsure") PicketMetrics.incUnsure(vendor);
      } catch {}
      return merged;
    } catch (error: any) {
      logger.warn({ error: error.message, symbol: bundle.symbol }, "LLM classification failed; falling back to heuristic");
      // Metrics for heuristic fallback (not yet tracked)
      try {
        const vendor = bundle.symbol.split(".")[0]?.toLowerCase() ?? "unknown";
        PicketMetrics.incClassification(heuristic.classification, vendor);
        if (heuristic.classification === "unsure") PicketMetrics.incUnsure(vendor);
      } catch {}
      return heuristic;
    }
  }

  /**
   * Batch classify — preserves ordering, runs sequentially to respect rate limits.
   */
  static async classifyBatch(
    bundles: EvidenceBundle[],
    options: ClassifierOptions = {}
  ): Promise<ClassificationResult[]> {
    const results: ClassificationResult[] = [];
    for (const bundle of bundles) {
      const res = await BreakingChangeClassifier.classify(bundle, options);
      results.push(res);
    }
    return results;
  }

  /**
   * Decide if LLM should be used based on env.
   * Default: OFF in test, ON if any LLM key present (OpenCode/OpenRouter/OpenAI).
   * PICKET_CLASSIFIER_USE_LLM overrides NODE_ENV check for explicit testing.
   * Hierarchy: Muse Spark 1.2 Free → Ox Alpha Free → Laguna/Nemotron/MiMo (free)
   */
  static shouldUseLLM(): boolean {
    return shouldUseClassifierLLM();
  }

  // ────────────────────────────────────────────────────────────
  // Human-in-the-loop queue
  // ────────────────────────────────────────────────────────────

  /**
   * Enqueue unsure/low-confidence breaking change for human triage.
   * Current implementation writes an audit_log entry and logs. In Phase 9 this will
   * create a GitHub Issue labeled `picket:triage`.
   */
  static async enqueueForHumanReview(
    breakingChangeId: string,
    result: ClassificationResult,
    bundle: EvidenceBundle
  ): Promise<void> {
    const log = logger.child({ breakingChangeId, symbol: bundle.symbol });
    log.warn({ classification: result.classification, confidence: result.confidence }, "Breaking change requires human review");

    try {
      await db.auditLog.create({
        data: {
          event: "breaking_change_triage",
          level: "warn",
          message: `Breaking change '${bundle.symbol}' flagged for human review: ${result.reason}`,
          metadata: {
            breakingChangeId,
            classification: result.classification,
            confidence: result.confidence,
            reason: result.reason,
            evidence: result.evidence,
            symbol: bundle.symbol,
            changeType: bundle.changeType,
          } as any,
        },
      });
    } catch (error: any) {
      log.error({ error: error.message }, "Failed to create audit log for triage");
    }
  }

  // ────────────────────────────────────────────────────────────
  // False-positive tracking
  // ────────────────────────────────────────────────────────────

  /**
   * Record feedback on a breaking change classification (true positive vs false positive).
   * Used to tune classifier over time. Writes audit_log for now; future will update metrics table.
   */
  static async recordFeedback(
    breakingChangeId: string,
    isTruePositive: boolean,
    notes?: string
  ): Promise<void> {
    const breakingChange = await db.breakingChange.findUnique({
      where: { id: breakingChangeId },
      select: { id: true, symbol: true, classification: true, confidence: true },
    });
    if (!breakingChange) throw new Error(`BreakingChange ${breakingChangeId} not found`);

    await db.auditLog.create({
      data: {
        event: isTruePositive ? "breaking_change_true_positive" : "breaking_change_false_positive",
        level: isTruePositive ? "info" : "warn",
        message: `${isTruePositive ? "True" : "False"} positive for ${breakingChange.symbol} (${breakingChange.classification} @ ${breakingChange.confidence})${notes ? `: ${notes}` : ""}`,
        metadata: {
          breakingChangeId,
          isTruePositive,
          notes: notes ?? null,
          originalClassification: breakingChange.classification,
          originalConfidence: breakingChange.confidence,
        } as any,
      },
    });

    logger.info({ breakingChangeId, isTruePositive }, "Recorded breaking change feedback");
  }

  /**
   * Compute false-positive rate from audit logs in last N days (simple).
   * Returns { total, falsePositives, rate }.
   */
  static async getFalsePositiveStats(days = 30): Promise<{ total: number; falsePositives: number; truePositives: number; rate: number }> {
    const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
    const logs = await db.auditLog.findMany({
      where: {
        event: { in: ["breaking_change_true_positive", "breaking_change_false_positive"] },
        createdAt: { gte: since },
      },
      select: { event: true },
    });
    const falsePositives = logs.filter((l) => l.event === "breaking_change_false_positive").length;
    const truePositives = logs.filter((l) => l.event === "breaking_change_true_positive").length;
    const total = logs.length;
    const rate = total === 0 ? 0 : falsePositives / total;
    return { total, falsePositives, truePositives, rate: Math.round(rate * 10000) / 10000 };
  }

  // ────────────────────────────────────────────────────────────
  // Private: LLM call
  // ────────────────────────────────────────────────────────────

  private static async callLLM(
    bundle: EvidenceBundle,
    model: string
  ): Promise<{ classification: BreakingChangeClassification; confidence: number; reason: string }> {
    const prompt = BreakingChangeClassifier.buildPrompt(bundle);
    const system =
      "You are Picket's BreakingChangeClassifier. Given an API diff and changelog excerpt, classify whether the change is breaking. Respond ONLY with JSON: {\"classification\":\"breaking\"|\"non-breaking\"|\"unsure\",\"confidence\":number(0-1),\"reason\":string}. Rules: signature change with removed/renamed required param => breaking high confidence (>=0.85). Adding optional param => non-breaking. Kind change or symbol removal => breaking >=0.9. Deprecation only => unsure ~0.4. Behavior-only or unclear => unsure and flag low confidence. Be precise and cite evidence.";

    // Use unified LLM client with hierarchy: Muse Spark 1.2 Free → Ox Alpha Free → Laguna/Nemotron/MiMo
    // The requested `model` is treated as hint; chatWithFallback will try hierarchy starting with that model if provided,
    // otherwise use classifier defaults. We pass model via env override handling inside llm-client.
    if (model && model !== BreakingChangeClassifier.DEFAULT_MODEL) {
      process.env.CLASSIFIER_PRIMARY_MODEL = model;
    }

    const result = await chatWithFallback(
      { system, user: prompt, jsonMode: true, temperature: 0 },
      "classifier"
    );

    const content = result.content;
    if (!content) throw new Error("Empty LLM response");

    const parsed = JSON.parse(content);
    const classification = parsed.classification as BreakingChangeClassification;
    if (!["breaking", "non-breaking", "unsure"].includes(classification)) {
      throw new Error(`Invalid classification from LLM: ${classification}`);
    }
    const confidence = typeof parsed.confidence === "number" ? clampConfidence(parsed.confidence) : 0.5;
    const reason = typeof parsed.reason === "string" ? parsed.reason : "LLM provided no reason";

    // Attach model info for logging (caller logs llmModel)
    (parsed as any).__model = result.model;

    return { classification, confidence, reason };
  }

  static buildPrompt(bundle: EvidenceBundle): string {
    return [
      `Symbol: ${bundle.symbol}`,
      `Change type: ${bundle.changeType}`,
      bundle.oldSignature ? `Old signature: ${bundle.oldSignature}` : null,
      bundle.newSignature ? `New signature: ${bundle.newSignature}` : null,
      bundle.oldKind || bundle.newKind ? `Kind: ${bundle.oldKind ?? "?"} -> ${bundle.newKind ?? "?"}` : null,
      `Diff: ${bundle.diff}`,
      `Changelog excerpt: ${bundle.changelogExcerpt || "(empty)"}`,
      "",
      "Classify this change. Consider:",
      "- Signature change = breaking (high confidence) unless only additive optional params.",
      "- Removed symbol or kind change = breaking.",
      "- Deprecation without removal = unsure.",
      "- No changelog mention + minor signature change = still breaking but note evidence is diff-only.",
      'Respond JSON only.',
    ]
      .filter(Boolean)
      .join("\n");
  }
}
