export type VendorName = "openai" | "anthropic" | "google-gemini";

export type DeliveryMode = "notify-only" | "auto-pr";

export type BreakingChangeClassification = "breaking" | "non-breaking" | "unsure";

export type FixStatus = "pending" | "validated" | "failed_validation" | "delivered";

export type DeliveryStatus = "pending" | "delivered" | "failed";

export type NotificationStatus = "pending" | "processing" | "completed" | "failed";

export type ImpactStatus = "pending" | "fix_generated" | "delivered" | "failed";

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

export interface CodeLocation {
  id: string;
  repositoryId: string;
  vendorId: string;
  sdkVersion: string;
  filePath: string;
  startLine: number;
  endLine: number;
  symbolPath: string;
  callSignature?: Record<string, unknown>;
  surroundingContext?: string;
  updatedAt: Date;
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