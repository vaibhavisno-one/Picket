import type { BreakingChangeClassification } from "@picket/shared";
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
    confidence: number;
    reason: string;
    affectedSymbols: string[];
    evidence: {
        diff: string;
        changelogExcerpt: string;
    };
    requiresHumanReview: boolean;
    llmUsed?: boolean;
    llmModel?: string;
}
export interface ClassifierOptions {
    useLLM?: boolean;
    llmModel?: string;
}
export declare class BreakingChangeClassifier {
    private static readonly DEFAULT_MODEL;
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
    static classifyHeuristic(bundle: EvidenceBundle): ClassificationResult;
    /**
     * LLM-enhanced classification.
     * If useLLM false or no API key → fallback to heuristic.
     * When LLM is used, we call OPENAI_API_KEY via Chat Completions, parsing JSON.
     * Prompt is few-shot per plan (vendor-specific patterns like OpenAI model param rename).
     */
    static classify(bundle: EvidenceBundle, options?: ClassifierOptions): Promise<ClassificationResult>;
    /**
     * Batch classify — preserves ordering, runs sequentially to respect rate limits.
     */
    static classifyBatch(bundles: EvidenceBundle[], options?: ClassifierOptions): Promise<ClassificationResult[]>;
    /**
     * Decide if LLM should be used based on env.
     * Default: OFF in test, ON if OPENAI_API_KEY present in production/dev.
     * PICKET_CLASSIFIER_USE_LLM overrides NODE_ENV check for explicit testing.
     */
    static shouldUseLLM(): boolean;
    /**
     * Enqueue unsure/low-confidence breaking change for human triage.
     * Current implementation writes an audit_log entry and logs. In Phase 9 this will
     * create a GitHub Issue labeled `picket:triage`.
     */
    static enqueueForHumanReview(breakingChangeId: string, result: ClassificationResult, bundle: EvidenceBundle): Promise<void>;
    /**
     * Record feedback on a breaking change classification (true positive vs false positive).
     * Used to tune classifier over time. Writes audit_log for now; future will update metrics table.
     */
    static recordFeedback(breakingChangeId: string, isTruePositive: boolean, notes?: string): Promise<void>;
    /**
     * Compute false-positive rate from audit logs in last N days (simple).
     * Returns { total, falsePositives, rate }.
     */
    static getFalsePositiveStats(days?: number): Promise<{
        total: number;
        falsePositives: number;
        truePositives: number;
        rate: number;
    }>;
    private static callLLM;
    static buildPrompt(bundle: EvidenceBundle): string;
}
//# sourceMappingURL=breaking-change-classifier.d.ts.map