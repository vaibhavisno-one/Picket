import type { Language, LanguageAdapterResult, CallSignature } from "@picket/shared";

export type { Language, LanguageAdapterResult, CallSignature };

export type AdapterParseResult = LanguageAdapterResult;

export interface TypeSymbol {
  name: string;
  kind: "class" | "interface" | "type" | "function" | "method" | "property" | "enum" | "variable";
  signature?: string;
  deprecated?: boolean;
  parent?: string;
  language: Language;
}

export interface PatchApplicationInput {
  filePath: string;
  oldContent: string;
  newContent: string;
  // Or unified diff?
}

export interface PatchApplicationResult {
  filePath: string;
  oldContent: string;
  newContent: string;
  unifiedDiff: string;
  language: Language;
  adapter: string;
}

export interface ILanguageAdapter {
  readonly language: Language;
  readonly name: string; // e.g. "ts-morph" or "libcst"
  /**
   * Parse file content and extract vendor call sites — language-agnostic CodeLocation
   */
  parse(filePath: string, content: string): Promise<AdapterParseResult[]>;
  /**
   * Extract public API surface from file content (for type extraction)
   * Optional — used by ReleaseWatcher for API surface diffing
   */
  extractTypes?(filePath: string, content: string): Promise<TypeSymbol[]>;
  /**
   * Apply a patch while preserving formatting (ts-morph / libcst)
   * Takes oldContent and desired newContent (or diff) and returns formatting-preserved result
   */
  applyPatch?(input: PatchApplicationInput): Promise<PatchApplicationResult>;
  /**
   * Check if file path is handled by this adapter
   */
  supportsFile(filePath: string): boolean;
}

export function getAdapterForFile(filePath: string, adapters: ILanguageAdapter[]): ILanguageAdapter | null {
  for (const adapter of adapters) {
    if (adapter.supportsFile(filePath)) return adapter;
  }
  return null;
}
