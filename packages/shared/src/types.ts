export type VendorName = "openai" | "anthropic" | "google-gemini";

export type DeliveryMode = "notify-only" | "auto-pr";

export type BreakingChangeClassification = "breaking" | "non-breaking" | "unsure";

export type FixStatus = "pending" | "validated" | "failed_validation" | "delivered";

export type DeliveryStatus = "pending" | "delivered" | "failed";

export type NotificationStatus = "pending" | "processing" | "completed" | "failed";

export type ImpactStatus = "pending" | "fix_generated" | "delivered" | "failed";

export type Language = "typescript" | "javascript" | "python";

export type SupportedLanguage = Language;

export function getLanguageFromPath(filePath: string): Language | null {
  const ext = filePath.split(".").pop()?.toLowerCase();
  if (ext === "ts" || ext === "tsx" || ext === "mts" || ext === "cts") return "typescript";
  if (ext === "js" || ext === "jsx" || ext === "mjs" || ext === "cjs") return "javascript";
  if (ext === "py" || ext === "pyi") return "python";
  return null;
}

export function isTypeScriptLanguage(lang: Language | null | undefined): boolean {
  return lang === "typescript" || lang === "javascript";
}

export function isPythonLanguage(lang: Language | null | undefined): boolean {
  return lang === "python";
}

export interface VendorConfig {
  name: VendorName;
  displayName: string;
  packageNames: string[];
  repoUrl: string;
  releaseSources: {
    github?: { owner: string; repo: string };
    npm?: { packageName: string };
    pypi?: { packageName: string };
  };
}

export interface CallSignature {
  /** Normalized param map: e.g. { model: "gpt-4", messages: [...] } or { _args: ["..."] } for positional */
  params?: Record<string, unknown>;
  /** Raw positional args as text, if not object literal */
  rawArgs?: string[];
  /** Original extracted map (back-compat) */
  [key: string]: unknown;
}

export interface CodeLocation {
  id: string;
  repositoryId: string;
  vendorId: string;
  sdkVersion: string;
  filePath: string;
  startLine: number;
  endLine: number;
  symbolPath: string;
  callSignature?: Record<string, unknown> | CallSignature;
  surroundingContext?: string;
  updatedAt: Date;
  /** Language-agnostic: which parser produced this location */
  language?: Language;
  /** Normalized vendor symbol without instance prefix normalization (e.g. OpenAI.chat.completions.create) */
  normalizedSymbol?: string;
}

export interface BreakingChange {
  id: string;
  releaseId: string;
  symbol: string;
  classification: BreakingChangeClassification;
  confidence: number;
  reason: string;
  evidence: {
    diff: string;
    changelogExcerpt: string;
  };
  oldSignature?: Record<string, unknown>;
  newSignature?: Record<string, unknown>;
}

export interface ProposedFix {
  id: string;
  breakingChangeId: string;
  repositoryId: string;
  patch: FilePatch[];
  explanation: string;
  validatorResult?: ValidationResult;
  status: FixStatus;
}

export interface FilePatch {
  filePath: string;
  unifiedDiff: string;
  oldContent?: string;
  newContent?: string;
  /** Language of the patched file — inferred from extension, used to select validator/adapter */
  language?: Language;
  /** Adapter that produced the patch (ts-morph | libcst | heuristic) */
  adapter?: string;
}

export interface ValidationResult {
  passed: boolean;
  issues: string[];
}

export interface Delivery {
  id: string;
  fixId: string;
  repositoryId: string;
  mode: DeliveryMode;
  githubIssueNumber?: number;
  githubPrNumber?: number;
  githubUrl?: string;
  status: DeliveryStatus;
  errorMessage?: string;
}

export interface VendorNotification {
  vendor: VendorName;
  version: string;
  breakingChanges: {
    symbol: string;
    oldSignature: Record<string, unknown>;
    newSignature: Record<string, unknown>;
    description: string;
  }[];
}

// ─────────────────────────────────────────────────────────────
// Phase 10: Language-agnostic adapters & coverage
// ─────────────────────────────────────────────────────────────

export interface LanguageAdapterResult {
  vendor: VendorName;
  symbolPath: string;
  startLine: number;
  endLine: number;
  callSignature: CallSignature & Record<string, unknown>;
  surroundingContext: string;
  language: Language;
}

export interface AdapterParseOptions {
  preserveFormatting?: boolean; // default true for libcst/ts-morph
}

export interface IPatchApplicationResult {
  filePath: string;
  oldContent: string;
  newContent: string;
  unifiedDiff: string;
  language: Language;
  adapter: string;
}

export type CoverageStatus = "supported" | "partial" | "unsupported";

export interface VendorLanguageCoverage {
  vendor: VendorName;
  language: Language;
  symbols: Array<{
    symbol: string;
    status: CoverageStatus;
    notes?: string;
    testFixture?: string;
  }>;
}

export interface VendorCoverageMatrix {
  version: string; // matrix schema version
  updatedAt: string;
  matrix: VendorLanguageCoverage[];
}