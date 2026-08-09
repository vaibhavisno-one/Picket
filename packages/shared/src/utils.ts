import { z } from "zod";

export const vendorNameSchema = z.enum(["openai", "anthropic", "google-gemini"]);
export type VendorName = z.infer<typeof vendorNameSchema>;

export const deliveryModeSchema = z.enum(["notify-only", "auto-pr"]);
export type DeliveryMode = z.infer<typeof deliveryModeSchema>;

export const breakingChangeClassificationSchema = z.enum(["breaking", "non-breaking", "unsure"]);
export type BreakingChangeClassification = z.infer<typeof breakingChangeClassificationSchema>;

export function createGitHubAppId(installationId: number): string {
  return `picket-${installationId}`;
}

export function parseRepositoryFullName(fullName: string): { owner: string; repo: string } | null {
  const parts = fullName.split("/");
  if (parts.length !== 2) return null;
  return { owner: parts[0], repo: parts[1] };
}

export function generateBranchName(vendor: VendorName, version: string, sha: string): string {
  const shortSha = sha.slice(0, 8);
  return `picket/fix-${vendor}-${version}-${shortSha}`;
}

export function generatePrTitle(vendor: string, version: string, symbol: string): string {
  return `[Picket] Fix ${vendor} SDK v${version} breaking change: ${symbol}`;
}

export function sanitizeForLog(obj: unknown): unknown {
  if (obj === null || obj === undefined) return obj;
  if (typeof obj === "string") return obj.length > 500 ? obj.slice(0, 500) + "..." : obj;
  if (Array.isArray(obj)) return obj.map(sanitizeForLog);
  if (typeof obj === "object") {
    const sanitized: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(obj as Record<string, unknown>)) {
      if (key.toLowerCase().includes("token") || key.toLowerCase().includes("secret") || key.toLowerCase().includes("key")) {
        sanitized[key] = "[REDACTED]";
      } else {
        sanitized[key] = sanitizeForLog(value);
      }
    }
    return sanitized;
  }
  return obj;
}

export function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function retryWithBackoff<T>(
  fn: () => Promise<T>,
  options: { maxAttempts?: number; baseDelay?: number; maxDelay?: number } = {}
): Promise<T> {
  const { maxAttempts = 3, baseDelay = 1000, maxDelay = 10000 } = options;
  let lastError: Error;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await fn();
    } catch (error) {
      lastError = error as Error;
      if (attempt === maxAttempts) break;
      const delay = Math.min(baseDelay * Math.pow(2, attempt - 1), maxDelay);
      await sleep(delay);
    }
  }

  throw lastError!;
}