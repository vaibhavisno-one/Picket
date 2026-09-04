import type { ILanguageAdapter } from "./types.js";
import { TypeScriptAdapter } from "./ts-adapter.js";
import { PythonAdapter } from "./python-adapter.js";
import type { Language } from "@picket/shared";
import { getLanguageFromPath } from "@picket/shared";

export * from "./types.js";
export { TypeScriptAdapter } from "./ts-adapter.js";
export { PythonAdapter } from "./python-adapter.js";

/**
 * Factory: returns adapter for a given file path or language.
 * Language-agnostic entry point for CodeLocationTracker, FixGenerator, PatchValidator.
 */
export class LanguageAdapterRegistry {
  private static adapters: ILanguageAdapter[] = [new TypeScriptAdapter(), new PythonAdapter()];

  static getAll(): ILanguageAdapter[] {
    return this.adapters;
  }

  static getForFile(filePath: string): ILanguageAdapter | null {
    const lang = getLanguageFromPath(filePath);
    if (!lang) return null;
    return this.getForLanguage(lang);
  }

  static getForLanguage(lang: Language): ILanguageAdapter | null {
    for (const a of this.adapters) {
      if (a.language === lang) return a;
      // javascript maps to typescript adapter
      if (lang === "javascript" && a.language === "typescript") return a;
    }
    return null;
  }

  static supportsFile(filePath: string): boolean {
    return this.getForFile(filePath) !== null;
  }

  static getSupportedLanguages(): Language[] {
    return this.adapters.map((a) => a.language);
  }

  // For testing: allow injecting custom adapters
  static setAdapters(adapters: ILanguageAdapter[]): void {
    this.adapters = adapters;
  }
  static reset(): void {
    this.adapters = [new TypeScriptAdapter(), new PythonAdapter()];
  }
}
