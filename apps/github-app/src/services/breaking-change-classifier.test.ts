import { describe, expect, it, vi, beforeEach } from "vitest";
import { BreakingChangeClassifier, type EvidenceBundle } from "./breaking-change-classifier.js";

vi.mock("@picket/db", () => ({
  db: {
    auditLog: { create: vi.fn().mockResolvedValue({ id: "log-1" }), findMany: vi.fn().mockResolvedValue([]) },
    breakingChange: { findUnique: vi.fn() },
  },
}));

describe("BreakingChangeClassifier - heuristic", () => {
  const makeBundle = (overrides: Partial<EvidenceBundle> = {}): EvidenceBundle => ({
    symbol: "OpenAI.chat.completions.create",
    changeType: "signature",
    oldSignature: "(model: string, messages: Message[]) => void",
    newSignature: "(model: string, messages: Message[], tools?: Tool[]) => void",
    diff: "Old: (model: string) -> New: (model: string, tools?: Tool[])",
    changelogExcerpt: "",
    ...overrides,
  });

  it("classifies removed symbol as breaking high confidence, no human review", () => {
    const bundle = makeBundle({ changeType: "removed", symbol: "OpenAI.Legacy.completions.create", oldSignature: "() => void", diff: "Removed: OpenAI.Legacy.completions.create" });
    const result = BreakingChangeClassifier.classifyHeuristic(bundle);
    expect(result.classification).toBe("breaking");
    expect(result.confidence).toBeGreaterThanOrEqual(0.92);
    expect(result.requiresHumanReview).toBe(false);
    expect(result.reason).toContain("removed");
    expect(result.affectedSymbols).toEqual(["OpenAI.Legacy.completions.create"]);
  });

  it("classifies kind change as breaking 0.90", () => {
    const bundle = makeBundle({ changeType: "kind", oldKind: "method", newKind: "property", diff: "Kind: method -> property" });
    const result = BreakingChangeClassifier.classifyHeuristic(bundle);
    expect(result.classification).toBe("breaking");
    expect(result.confidence).toBe(0.9);
    expect(result.requiresHumanReview).toBe(false);
    expect(result.reason).toContain("changed kind");
  });

  it("classifies signature change with required param type change as breaking 0.85", () => {
    const bundle = makeBundle({
      changeType: "signature",
      oldSignature: "(a: string) => void",
      newSignature: "(a: number) => void",
      diff: "Old: (a: string) -> New: (a: number)",
    });
    const result = BreakingChangeClassifier.classifyHeuristic(bundle);
    expect(result.classification).toBe("breaking");
    expect(result.confidence).toBeGreaterThanOrEqual(0.85);
    expect(result.requiresHumanReview).toBe(false);
  });

  it("classifies signature change that only adds optional param as non-breaking", () => {
    const bundle = makeBundle({
      oldSignature: "(model: string, messages: Message[]) => void",
      newSignature: "(model: string, messages: Message[], tools?: Tool[]) => void",
      diff: "Old: (...) New: (..., tools?: Tool[])",
      changelogExcerpt: "Added optional tools param",
    });
    const result = BreakingChangeClassifier.classifyHeuristic(bundle);
    // Heuristic detects optional addition => non-breaking (or unsure if changelog says breaking)
    expect(result.classification).toBe("non-breaking");
    expect(result.confidence).toBe(0.65);
  });

  it("if optional addition but changelog says breaking, mark unsure", () => {
    const bundle = makeBundle({
      oldSignature: "(a: string) => void",
      newSignature: "(a: string, b?: number) => void",
      diff: "Old: (a: string) -> New: (a: string, b?: number)",
      changelogExcerpt: "## Breaking Changes\n- The request shape changed.",
    });
    const result = BreakingChangeClassifier.classifyHeuristic(bundle);
    expect(result.classification).toBe("unsure");
    expect(result.confidence).toBe(0.55);
    expect(result.requiresHumanReview).toBe(true);
  });

  it("classifies deprecated as unsure low confidence requiring human review", () => {
    const bundle = makeBundle({ changeType: "deprecated", symbol: "OpenAI.chat.completions.create", diff: "Deprecated: OpenAI.chat.completions.create" });
    const result = BreakingChangeClassifier.classifyHeuristic(bundle);
    expect(result.classification).toBe("unsure");
    expect(result.confidence).toBe(0.4);
    expect(result.requiresHumanReview).toBe(true);
    expect(result.reason).toContain("deprecated");
  });

  it("classifies added symbol as non-breaking 0.95", () => {
    const bundle = makeBundle({ changeType: "added", symbol: "OpenAI.newFeature", diff: "Added: OpenAI.newFeature" });
    const result = BreakingChangeClassifier.classifyHeuristic(bundle);
    expect(result.classification).toBe("non-breaking");
    expect(result.confidence).toBe(0.95);
    expect(result.requiresHumanReview).toBe(false);
  });

  it("boosts confidence when changelog mentions symbol + breaking", () => {
    const bundle = makeBundle({
      changeType: "removed",
      symbol: "OpenAI.chat.completions.create",
      changelogExcerpt: "## Breaking Changes\n- Removed `chat.completions.create` legacy route.",
      diff: "Removed: OpenAI.chat.completions.create",
    });
    const withoutChangelog = BreakingChangeClassifier.classifyHeuristic({ ...bundle, changelogExcerpt: "" });
    const withChangelog = BreakingChangeClassifier.classifyHeuristic(bundle);
    expect(withChangelog.confidence).toBeGreaterThanOrEqual(withoutChangelog.confidence);
    expect(withChangelog.reason).toContain("Changelog");
  });

  it("buildPrompt contains symbol and diff", () => {
    const bundle = makeBundle();
    const prompt = BreakingChangeClassifier.buildPrompt(bundle);
    expect(prompt).toContain(bundle.symbol);
    expect(prompt).toContain(bundle.diff);
    expect(prompt).toContain("Old signature");
  });

  it("classify() falls back to heuristic when LLM disabled (test env)", async () => {
    const bundle = makeBundle({ changeType: "removed" });
    const result = await BreakingChangeClassifier.classify(bundle, { useLLM: false });
    const heuristic = BreakingChangeClassifier.classifyHeuristic(bundle);
    expect(result).toEqual(heuristic);
  });

  it("shouldUseLLM returns false in test env", () => {
    expect(BreakingChangeClassifier.shouldUseLLM()).toBe(false);
  });

  it("classifyBatch returns results in order", async () => {
    const bundles: EvidenceBundle[] = [
      makeBundle({ symbol: "A", changeType: "removed" }),
      makeBundle({ symbol: "B", changeType: "deprecated" }),
    ];
    const results = await BreakingChangeClassifier.classifyBatch(bundles, { useLLM: false });
    expect(results).toHaveLength(2);
    expect(results[0].affectedSymbols[0]).toBe("A");
    expect(results[1].affectedSymbols[0]).toBe("B");
    expect(results[0].classification).toBe("breaking");
    expect(results[1].classification).toBe("unsure");
  });

  it("evidence bundle preserved in result", () => {
    const bundle = makeBundle({ diff: "my-diff", changelogExcerpt: "my-excerpt" });
    const result = BreakingChangeClassifier.classifyHeuristic(bundle);
    expect(result.evidence.diff).toBe("my-diff");
    expect(result.evidence.changelogExcerpt).toBe("my-excerpt");
  });
});

describe("BreakingChangeClassifier - human triage & feedback", () => {
  beforeEach(() => vi.clearAllMocks());

  it("enqueueForHumanReview creates audit log", async () => {
    const { db } = await import("@picket/db");
    const bundle: EvidenceBundle = {
      symbol: "OpenAI.chat.completions.create",
      changeType: "deprecated",
      diff: "Deprecated",
      changelogExcerpt: "",
    };
    const result = BreakingChangeClassifier.classifyHeuristic(bundle);
    await BreakingChangeClassifier.enqueueForHumanReview("bc-123", result, bundle);
    expect(db.auditLog.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ event: "breaking_change_triage" }),
    }));
  });

  it("recordFeedback creates audit log true positive", async () => {
    const { db } = await import("@picket/db");
    (db.breakingChange.findUnique as any).mockResolvedValue({ id: "bc-1", symbol: "X", classification: "breaking", confidence: 0.9 });
    await BreakingChangeClassifier.recordFeedback("bc-1", true, "confirmed breaking");
    expect(db.auditLog.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ event: "breaking_change_true_positive" }),
    }));
  });

  it("recordFeedback creates false positive log", async () => {
    const { db } = await import("@picket/db");
    (db.breakingChange.findUnique as any).mockResolvedValue({ id: "bc-2", symbol: "Y", classification: "unsure", confidence: 0.4 });
    await BreakingChangeClassifier.recordFeedback("bc-2", false, "not actually breaking");
    expect(db.auditLog.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ event: "breaking_change_false_positive" }),
    }));
  });

  it("getFalsePositiveStats computes rate", async () => {
    const { db } = await import("@picket/db");
    (db.auditLog.findMany as any).mockResolvedValue([
      { event: "breaking_change_true_positive" },
      { event: "breaking_change_false_positive" },
      { event: "breaking_change_false_positive" },
    ]);
    const stats = await BreakingChangeClassifier.getFalsePositiveStats(30);
    expect(stats.total).toBe(3);
    expect(stats.falsePositives).toBe(2);
    expect(stats.truePositives).toBe(1);
    expect(stats.rate).toBeCloseTo(0.6667, 2);
  });

  it("getFalsePositiveStats returns 0 rate when empty", async () => {
    const { db } = await import("@picket/db");
    (db.auditLog.findMany as any).mockResolvedValue([]);
    const stats = await BreakingChangeClassifier.getFalsePositiveStats();
    expect(stats.rate).toBe(0);
    expect(stats.total).toBe(0);
  });

  it("recordFeedback throws if breaking change not found", async () => {
    const { db } = await import("@picket/db");
    (db.breakingChange.findUnique as any).mockResolvedValue(null);
    await expect(BreakingChangeClassifier.recordFeedback("missing", true)).rejects.toThrow("not found");
  });
});

describe("BreakingChangeClassifier - LLM integration", () => {
  const makeBundle = (overrides: Partial<EvidenceBundle> = {}): EvidenceBundle => ({
    symbol: "OpenAI.chat.completions.create",
    changeType: "signature",
    oldSignature: "(model: string) => void",
    newSignature: "(model_name: string) => void",
    diff: "Old: (model: string) -> New: (model_name: string)",
    changelogExcerpt: "Renamed model -> model_name",
    ...overrides,
  });

  beforeEach(() => {
    vi.restoreAllMocks();
    process.env.OPENAI_API_KEY = "sk-test";
  });

  it("calls LLM and returns merged result when API succeeds", async () => {
    const mockResponse = {
      choices: [{ message: { content: JSON.stringify({ classification: "breaking", confidence: 0.93, reason: "Param renamed, breaking" }) } }],
    };
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({
      ok: true,
      json: async () => mockResponse,
    }));

    const bundle = makeBundle();
    const result = await BreakingChangeClassifier.classify(bundle, { useLLM: true, llmModel: "gpt-4o-mini" });
    expect(result.classification).toBe("breaking");
    expect(result.confidence).toBe(0.93);
    expect(result.reason).toContain("Param renamed");
    expect(result.llmUsed).toBe(true);
    expect(fetch).toHaveBeenCalledWith("https://api.openai.com/v1/chat/completions", expect.objectContaining({ method: "POST" }));
  });

  it("falls back to heuristic when LLM returns invalid JSON", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ choices: [{ message: { content: "not json" } }] }),
    }));
    const bundle = makeBundle({ changeType: "removed" });
    const heuristic = BreakingChangeClassifier.classifyHeuristic(bundle);
    const result = await BreakingChangeClassifier.classify(bundle, { useLLM: true });
    expect(result).toEqual(heuristic);
  });

  it("falls back to heuristic when fetch fails (rate limit / network)", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false, status: 429, text: async () => "rate limit" }));
    const bundle = makeBundle({ changeType: "removed" });
    const heuristic = BreakingChangeClassifier.classifyHeuristic(bundle);
    const result = await BreakingChangeClassifier.classify(bundle, { useLLM: true });
    expect(result).toEqual(heuristic);
  });

  it("shouldUseLLM respects PICKET_CLASSIFIER_USE_LLM override", async () => {
    const orig = process.env.PICKET_CLASSIFIER_USE_LLM;
    process.env.PICKET_CLASSIFIER_USE_LLM = "false";
    expect(BreakingChangeClassifier.shouldUseLLM()).toBe(false);
    process.env.PICKET_CLASSIFIER_USE_LLM = "true";
    process.env.OPENAI_API_KEY = "";
    expect(BreakingChangeClassifier.shouldUseLLM()).toBe(true);
    process.env.PICKET_CLASSIFIER_USE_LLM = orig;
  });
});
