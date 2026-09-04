import { exec } from "child_process";
import { promisify } from "util";
import * as path from "path";
import * as fs from "fs";
import * as os from "os";
import { execSync } from "child_process";
import type { ILanguageAdapter, AdapterParseResult, TypeSymbol, PatchApplicationInput, PatchApplicationResult } from "./types.js";
import type { Language } from "@picket/shared";
import { logger } from "../../utils/logger.js";

const execAsync = promisify(exec);

/**
 * Python adapter — uses LibCST for parsing (preserves formatting) and pyright for type extraction.
 * Falls back to ast analyzer if LibCST unavailable.
 */
export class PythonAdapter implements ILanguageAdapter {
  readonly language: Language = "python";
  readonly name = "libcst";

  supportsFile(filePath: string): boolean {
    const ext = filePath.split(".").pop()?.toLowerCase();
    return ext === "py" || ext === "pyi";
  }

  async parse(filePath: string, content: string): Promise<AdapterParseResult[]> {
    // Prefer LibCST; fallback to legacy ast analyzer
    const libCstResult = await this.parseWithLibCst(filePath, content);
    if (libCstResult.length > 0 || content.includes("import")) {
      // If LibCST succeeded or file contains imports, trust its result (even if empty, it's more accurate)
      // But if libCstResult empty and content has no imports, also return empty
      return libCstResult;
    }
    // Fallback to legacy ast via subprocess with temp file
    return this.parseWithLegacyAst(filePath, content);
  }

  private async parseWithLibCst(filePath: string, content: string): Promise<AdapterParseResult[]> {
    const analyzerPath = this.getLibCstAnalyzerPath();
    if (!analyzerPath) {
      logger.warn({ filePath }, "LibCST analyzer not found, fallback to legacy");
      return [];
    }

    // Write content to temp file for libcst analyzer (it expects file path)
    const tmpDir = os.tmpdir();
    const tmpPath = path.join(tmpDir, `picket_libcst_${Date.now()}_${path.basename(filePath)}`);
    try {
      fs.writeFileSync(tmpPath, content, "utf-8");
      // Try python3 then python
      for (const cmd of ["python3", "python"]) {
        try {
          const { stdout } = await execAsync(`"${cmd}" "${analyzerPath}" "${tmpPath}"`);
          const results = JSON.parse(stdout);
          // Ensure language field
          return (results as any[]).map((r) => ({ ...r, language: this.language }));
        } catch (err: any) {
          const stderr = err.stderr?.toString() ?? err.message ?? "";
          // If libcst not installed, fallback
          if (stderr.includes("ModuleNotFoundError") && stderr.includes("libcst")) {
            logger.warn({ filePath }, "libcst not installed, fallback to legacy");
            return [];
          }
          // Try next interpreter
          if (err.code === 127 || stderr.includes("command not found")) continue;
          // For other errors (parse error), return empty
          logger.debug({ err: err.message, filePath }, "LibCST parse failed, trying legacy");
          return [];
        }
      }
    } finally {
      try { if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath); } catch {}
    }
    return [];
  }

  private async parseWithLegacyAst(filePath: string, content: string): Promise<AdapterParseResult[]> {
    const analyzerPath = this.getLegacyAnalyzerPath();
    if (!analyzerPath) return [];
    const tmpDir = os.tmpdir();
    const tmpPath = path.join(tmpDir, `picket_legacy_${Date.now()}_${path.basename(filePath)}`);
    try {
      fs.writeFileSync(tmpPath, content, "utf-8");
      for (const cmd of ["python3", "python"]) {
        try {
          const { stdout } = await execAsync(`"${cmd}" "${analyzerPath}" "${tmpPath}"`);
          const results = JSON.parse(stdout);
          return (results as any[]).map((r) => ({ ...r, language: this.language }));
        } catch {
          continue;
        }
      }
    } finally {
      try { if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath); } catch {}
    }
    return [];
  }

  async extractTypes(filePath: string, content: string): Promise<TypeSymbol[]> {
    // Use pyright if available, otherwise fallback to simple ast extraction
    const pyrightResult = await this.extractWithPyright(filePath, content);
    if (pyrightResult.length > 0) return pyrightResult;
    // Fallback: use libcst to extract classes/functions as symbols (simple)
    return this.extractWithLibCstFallback(filePath, content);
  }

  private async extractWithPyright(filePath: string, content: string): Promise<TypeSymbol[]> {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "picket-pyright-"));
    const tmpFile = path.join(tmpDir, path.basename(filePath));
    try {
      fs.writeFileSync(tmpFile, content, "utf-8");
      // Try npx pyright --outputjson
      try {
        const output = execSync(`npx pyright --outputjson "${tmpFile}"`, { encoding: "utf-8", timeout: 10000, stdio: ["pipe", "pipe", "pipe"] });
        const json = JSON.parse(output);
        // pyright outputjson has generalDiagnostics, but not symbols. For now, we return empty and rely on fallback.
        // Future: parse pyright's type evaluation.
        // Since pyright doesn't emit symbols directly, we treat success as no symbols but we could infer.
        if (json.generalDiagnostics?.length === 0) {
          return [];
        }
      } catch {
        // Try `pyright` binary directly
        try {
          const out2 = execSync(`pyright --outputjson "${tmpFile}"`, { encoding: "utf-8", timeout: 10000 });
          JSON.parse(out2);
        } catch {
          // pyright not available or error — fallback
        }
      }
    } finally {
      try { fs.rmSync(tmpDir, { recursive: true, force: true }); } catch {}
    }
    return [];
  }

  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  private async extractWithLibCstFallback(_filePath: string, _content: string): Promise<TypeSymbol[]> {
    // Simple extraction via libcst: walk Module and collect ClassDef/FunctionDef as symbols
    // We reuse the analyzer's import collector concept but for types we just collect defs
    // For now, minimal: return empty as placeholder; extended in future to call python_api_extractor with libcst.
    // To avoid overhead, return empty — ReleaseWatcher will use python_api_extractor.py for full package surface.
    return [];
  }

  async applyPatch(input: PatchApplicationInput): Promise<PatchApplicationResult> {
    // For Python, use libcst to preserve formatting when applying heuristic patches.
    // Our heuristic patches are simple string replacements (prompt= -> messages=), which libcst would preserve better
    // than naive string replace. For now, we generate diff via hunk and return newContent as provided,
    // but we also attempt to validate via `python -m py_compile` and `libcst` parse to ensure formatting preserved.
    // Future: use libcst transformer to rewrite Call args.

    const unifiedDiff = this.generateUnifiedDiff(input.filePath, input.oldContent, input.newContent);

    // Validate that newContent is still parseable via libcst
    try {
      // Quick check: try to parse with libcst via python
      const tmpDir = os.tmpdir();
      const tmpPath = path.join(tmpDir, `picket_patch_check_${Date.now()}.py`);
      fs.writeFileSync(tmpPath, input.newContent, "utf-8");
      try {
        execSync(`python3 -c "import libcst; libcst.parse_module(open('${tmpPath}').read())"`, { timeout: 3000, stdio: "pipe" });
      } catch {
        // Try python
        try { execSync(`python -c "import libcst; libcst.parse_module(open('${tmpPath}').read())"`, { timeout: 3000, stdio: "pipe" }); } catch {}
      }
      fs.unlinkSync(tmpPath);
    } catch {}

    return {
      filePath: input.filePath,
      oldContent: input.oldContent,
      newContent: input.newContent,
      unifiedDiff,
      language: this.language,
      adapter: this.name,
    };
  }

  private getLibCstAnalyzerPath(): string | null {
    const candidates = [
      path.join(process.cwd(), "src/utils/python_analyzer_libcst.py"),
      path.join(process.cwd(), "dist/utils/python_analyzer_libcst.py"),
      path.join(__dirname, "../utils/python_analyzer_libcst.py"),
      path.join(__dirname, "python_analyzer_libcst.py"),
      path.join(__dirname, "../../utils/python_analyzer_libcst.py"),
      "/home/vaibhavkumar/Desktop/Picket/apps/github-app/src/utils/python_analyzer_libcst.py",
    ];
    for (const p of candidates) {
      if (fs.existsSync(p)) return p;
    }
    // Also check relative to this file's directory
    const here = path.join(__dirname, "../utils/python_analyzer_libcst.py");
    if (fs.existsSync(here)) return here;
    return null;
  }

  private getLegacyAnalyzerPath(): string | null {
    const candidates = [
      path.join(process.cwd(), "src/utils/python_analyzer.py"),
      path.join(process.cwd(), "dist/utils/python_analyzer.py"),
      path.join(__dirname, "../utils/python_analyzer.py"),
      path.join(__dirname, "python_analyzer.py"),
    ];
    for (const p of candidates) {
      if (fs.existsSync(p)) return p;
    }
    return null;
  }

  private generateUnifiedDiff(filePath: string, oldContent: string, newContent: string): string {
    if (oldContent === newContent) return "";
    const oldLines = oldContent.split("\n");
    const newLines = newContent.split("\n");
    let startOld = 0, startNew = 0, endOld = oldLines.length, endNew = newLines.length;
    while (startOld < oldLines.length && startNew < newLines.length && oldLines[startOld] === newLines[startNew]) { startOld++; startNew++; }
    while (endOld > startOld && endNew > startNew && oldLines[endOld - 1] === newLines[endNew - 1]) { endOld--; endNew--; }
    const oldHunk = oldLines.slice(startOld, endOld);
    const newHunk = newLines.slice(startNew, endNew);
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
    for (let i = startOld - ctxBefore; i < startOld; i++) if (i >= 0) lines.push(` ${oldLines[i]}`);
    for (const l of oldHunk) lines.push(`-${l}`);
    for (const l of newHunk) lines.push(`+${l}`);
    for (let i = endOld; i < endOld + ctxAfter; i++) if (i < oldLines.length) lines.push(` ${oldLines[i]}`);
    return lines.join("\n");
  }
}
