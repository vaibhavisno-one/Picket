import { Project, SyntaxKind, Node, ObjectLiteralExpression, Expression } from "ts-morph";
import type { ILanguageAdapter, AdapterParseResult, TypeSymbol, PatchApplicationInput, PatchApplicationResult } from "./types.js";
import type { Language } from "@picket/shared";
import { logger } from "../../utils/logger.js";

/**
 * TypeScript/JavaScript adapter — uses ts-morph for parsing, type extraction, and patch application.
 * Preserves formatting via ts-morph's manipulation and surroundingContext slicing.
 */
export class TypeScriptAdapter implements ILanguageAdapter {
  readonly language: Language = "typescript";
  readonly name = "ts-morph";

  // Use a fresh Project per parse to avoid concurrency issues with shared in-memory FS in v23
  // Previous tracker used a static singleton which could leak state across parallel scans.
  private createProject(): Project {
    return new Project({
      useInMemoryFileSystem: true,
      compilerOptions: {
        allowJs: true,
        noEmit: true,
        strict: false,
        target: 99 as any, // ESNext
        module: 99 as any, // ESNext
        moduleResolution: 2 as any,
        skipLibCheck: true,
        esModuleInterop: true,
        allowSyntheticDefaultImports: true,
      },
    });
  }

  supportsFile(filePath: string): boolean {
    const ext = filePath.split(".").pop()?.toLowerCase();
    return ext === "ts" || ext === "tsx" || ext === "js" || ext === "jsx" || ext === "mjs" || ext === "cjs" || ext === "mts" || ext === "cts";
  }

  async parse(filePath: string, content: string): Promise<AdapterParseResult[]> {
    const results: AdapterParseResult[] = [];
    const lines = content.split(/\r?\n/);
    const project = this.createProject();

    try {
      const sourceFile = project.createSourceFile(filePath, content, { overwrite: true });

      // 1. Map imports to vendors
      const importsMap: Record<string, { vendor: string; originalClass: string; isNamespace?: boolean }> = {};
      for (const imp of sourceFile.getImportDeclarations()) {
        const moduleSpecifier = imp.getModuleSpecifierValue();
        const vendor = this.getVendorFromPackage(moduleSpecifier);
        if (!vendor) continue;
        const defaultImport = imp.getDefaultImport();
        if (defaultImport) {
          importsMap[defaultImport.getText()] = { vendor, originalClass: this.getDefaultClassName(vendor) };
        }
        const ns = imp.getNamespaceImport();
        if (ns) {
          importsMap[ns.getText()] = { vendor, originalClass: this.getDefaultClassName(vendor), isNamespace: true };
        }
        for (const named of imp.getNamedImports()) {
          const name = named.getName();
          const alias = named.getAliasNode()?.getText() || name;
          importsMap[alias] = { vendor, originalClass: name };
        }
      }

      // CommonJS requires
      for (const decl of sourceFile.getDescendantsOfKind(SyntaxKind.VariableDeclaration)) {
        const initializer = decl.getInitializer();
        if (!initializer || initializer.getKind() !== SyntaxKind.CallExpression) continue;
        const callExpr = initializer.asKind(SyntaxKind.CallExpression);
        if (!callExpr || callExpr.getExpression().getText() !== "require") continue;
        const args = callExpr.getArguments();
        if (args.length !== 1 || args[0].getKind() !== SyntaxKind.StringLiteral) continue;
        const moduleSpecifier = (args[0] as any).getLiteralValue();
        const vendor = this.getVendorFromPackage(moduleSpecifier);
        if (!vendor) continue;
        const nameNode = decl.getNameNode();
        if (nameNode.getKind() === SyntaxKind.Identifier) {
          importsMap[nameNode.getText()] = { vendor, originalClass: this.getDefaultClassName(vendor), isNamespace: true };
        } else if (nameNode.getKind() === SyntaxKind.ObjectBindingPattern) {
          for (const el of nameNode.getDescendantsOfKind(SyntaxKind.BindingElement)) {
            const propName = el.getPropertyNameNode()?.getText() || el.getName();
            importsMap[el.getName()] = { vendor, originalClass: propName };
          }
        }
      }

      // 2. Track instances
      const instancesMap: Record<string, { vendor: string; originalClass: string }> = {};
      const varDecls = sourceFile.getDescendantsOfKind(SyntaxKind.VariableDeclaration);
      for (const decl of varDecls) {
        const init = decl.getInitializer();
        if (!init) continue;
        const name = decl.getName();
        if (init.getKind() === SyntaxKind.NewExpression) {
          const newExpr = init.asKind(SyntaxKind.NewExpression);
          const constrExpr = newExpr?.getExpression();
          if (!constrExpr) continue;
          const { root } = this.resolveExpressionChain(constrExpr);
          if (importsMap[root]) {
            instancesMap[name] = { vendor: importsMap[root].vendor, originalClass: importsMap[root].originalClass };
          }
        } else if (init.getKind() === SyntaxKind.CallExpression) {
          const callExpr = init.asKind(SyntaxKind.CallExpression);
          const callerExpr = callExpr?.getExpression();
          if (!callerExpr) continue;
          const { root, path } = this.resolveExpressionChain(callerExpr);
          if (root && instancesMap[root] && instancesMap[root].vendor === "google-gemini" && path === "getGenerativeModel") {
            instancesMap[name] = { vendor: "google-gemini", originalClass: "GoogleGenerativeAI" };
          }
        }
      }

      // 3. Scan call sites
      for (const call of sourceFile.getDescendantsOfKind(SyntaxKind.CallExpression)) {
        const { root, path } = this.resolveExpressionChain(call.getExpression());
        if (!root) continue;
        let vendor: string | null = null;
        let symbolPath: string | null = null;
        if (instancesMap[root]) {
          vendor = instancesMap[root].vendor;
          symbolPath = `${instancesMap[root].originalClass}.${path}`;
        } else if (importsMap[root]?.isNamespace) {
          vendor = importsMap[root].vendor;
          symbolPath = `${importsMap[root].originalClass}.${path}`;
        }
        if (vendor && symbolPath) {
          const startLine = call.getStartLineNumber();
          const endLine = call.getEndLineNumber();
          const callSignature = this.extractCallSignature(call.getArguments());
          const surroundingContext = this.getSurroundingContext(lines, startLine, endLine);
          results.push({
            vendor: vendor as any,
            symbolPath,
            startLine,
            endLine,
            callSignature,
            surroundingContext,
            language: this.language,
          });
        }
      }

      project.removeSourceFile(sourceFile);
    } catch (error) {
      logger.error({ error, filePath }, "TS adapter failed to parse");
    } finally {
      // Project is ephemeral per parse, no need to keep
    }

    return results;
  }

  async extractTypes(filePath: string, content: string): Promise<TypeSymbol[]> {
    // Reuse logic from ReleaseWatcher.extractTypeScriptApiSurface but per-file
    // For now, extract via ts-morph source file symbols (classes, interfaces, funcs, etc.)
    const symbols: TypeSymbol[] = [];
    const project = this.createProject();
    try {
      const sourceFile = project.createSourceFile(filePath, content, { overwrite: true });
      for (const cls of sourceFile.getClasses()) {
        const name = cls.getName();
        if (!name) continue;
        symbols.push({ name, kind: "class", deprecated: this.hasDeprecatedTag(cls), language: this.language });
      }
      for (const iface of sourceFile.getInterfaces()) {
        const name = iface.getName();
        if (!name) continue;
        symbols.push({ name, kind: "interface", deprecated: this.hasDeprecatedTag(iface), language: this.language });
      }
      for (const fn of sourceFile.getFunctions()) {
        const name = fn.getName();
        if (!name) continue;
        symbols.push({ name, kind: "function", signature: fn.getSignature()?.getDeclaration()?.getText(), deprecated: this.hasDeprecatedTag(fn), language: this.language });
      }
      project.removeSourceFile(sourceFile);
    } catch (err) {
      logger.warn({ err, filePath }, "TS adapter extractTypes failed");
    }
    return symbols;
  }

  async applyPatch(input: PatchApplicationInput): Promise<PatchApplicationResult> {
    // For TS/JS, we preserve formatting by using the provided newContent as-is (which was generated via heuristic or LLM)
    // and generate a unified diff via simple hunk logic. ts-morph could be used for more precise edits, but
    // string preservation is sufficient for beta since we don't rewrite via AST mutations yet.
    // Future: use sourceFile.replaceWithText or manipulator.
    const unifiedDiff = this.generateUnifiedDiff(input.filePath, input.oldContent, input.newContent);
    return {
      filePath: input.filePath,
      oldContent: input.oldContent,
      newContent: input.newContent,
      unifiedDiff,
      language: this.language,
      adapter: this.name,
    };
  }

  // ─────────────────────────────────────────────────────────
  // Helpers (mirrored from CodeLocationTracker but per-instance)
  // ─────────────────────────────────────────────────────────

  private getVendorFromPackage(moduleName: string): string | null {
    if (moduleName === "openai") return "openai";
    if (moduleName === "@anthropic-ai/sdk") return "anthropic";
    if (moduleName === "@google/generative-ai") return "google-gemini";
    return null;
  }

  private getDefaultClassName(vendor: string): string {
    if (vendor === "openai") return "OpenAI";
    if (vendor === "anthropic") return "Anthropic";
    if (vendor === "google-gemini") return "GoogleGenerativeAI";
    return "";
  }

  private resolveExpressionChain(expr: Expression): { root: string; path: string } {
    const parts: string[] = [];
    let curr: Node = expr;
    while (curr.getKind() === SyntaxKind.PropertyAccessExpression) {
      const propAccess = curr.asKind(SyntaxKind.PropertyAccessExpression);
      parts.push(propAccess?.getName() || "");
      curr = propAccess?.getExpression() as Node;
    }
    const root = curr.getText();
    parts.reverse();
    return { root, path: parts.join(".") };
  }

  private extractCallSignature(args: Node[]): Record<string, any> {
    if (args.length === 0) return {};
    const firstArg = args[0];
    if (firstArg.getKind() === SyntaxKind.ObjectLiteralExpression) {
      const obj = firstArg.asKind(SyntaxKind.ObjectLiteralExpression);
      if (obj) return this.parseObjectLiteral(obj);
    }
    return { _args: args.map((a) => a.getText()) };
  }

  private parseObjectLiteral(obj: ObjectLiteralExpression): Record<string, any> {
    const result: Record<string, any> = {};
    for (const prop of obj.getProperties()) {
      if (prop.getKind() === SyntaxKind.PropertyAssignment) {
        const assignment = prop.asKind(SyntaxKind.PropertyAssignment);
        const name = assignment?.getName() || "";
        const init = assignment?.getInitializer();
        if (init) result[name] = this.parseExpressionValue(init);
      } else if (prop.getKind() === SyntaxKind.ShorthandPropertyAssignment) {
        const s = prop.asKind(SyntaxKind.ShorthandPropertyAssignment);
        const name = s?.getName() || "";
        result[name] = `var:${name}`;
      }
    }
    return result;
  }

  private parseExpressionValue(expr: Expression): any {
    const kind = expr.getKind();
    if (kind === SyntaxKind.StringLiteral || kind === SyntaxKind.NoSubstitutionTemplateLiteral) return (expr as any).getLiteralValue();
    if (kind === SyntaxKind.NumericLiteral) return (expr as any).getLiteralValue();
    if (kind === SyntaxKind.TrueKeyword) return true;
    if (kind === SyntaxKind.FalseKeyword) return false;
    if (kind === SyntaxKind.NullKeyword) return null;
    if (kind === SyntaxKind.ObjectLiteralExpression) return this.parseObjectLiteral(expr as ObjectLiteralExpression);
    if (kind === SyntaxKind.ArrayLiteralExpression) return (expr as any).getElements().map((el: any) => this.parseExpressionValue(el));
    return `expr:${expr.getText()}`;
  }

  private getSurroundingContext(lines: string[], startLine: number, endLine: number): string {
    const total = lines.length;
    const start = Math.max(1, startLine - 50);
    const end = Math.min(total, endLine + 50);
    return lines.slice(start - 1, end).join("\n");
  }

  private hasDeprecatedTag(node: Node): boolean {
    const nodeWithJsDocs = node as unknown as { getJsDocs?: () => any[] };
    if (typeof nodeWithJsDocs.getJsDocs === "function") {
      const jsDocs = nodeWithJsDocs.getJsDocs() || [];
      return jsDocs.some((doc: any) => doc.getTags?.().some((tag: any) => tag.getTagName?.() === "deprecated"));
    }
    return false;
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
