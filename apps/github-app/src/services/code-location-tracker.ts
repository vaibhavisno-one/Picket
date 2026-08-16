import { Project, SyntaxKind, Node, ObjectLiteralExpression, Expression } from "ts-morph";
import { exec } from "child_process";
import { promisify } from "util";
import * as path from "path";
import * as fs from "fs";
import { logger } from "../utils/logger.js";

const execAsync = promisify(exec);

export interface CodeLocationResult {
  vendor: string;
  symbolPath: string;
  startLine: number;
  endLine: number;
  callSignature: Record<string, any>;
  surroundingContext: string;
}

export class CodeLocationTracker {
  private static project = new Project({ useInMemoryFileSystem: true });

  /**
   * Scans a TypeScript/JavaScript source file and extracts vendor SDK call locations.
   */
  static scanJS(filePath: string, content: string): CodeLocationResult[] {
    const results: CodeLocationResult[] = [];
    const lines = content.split(/\r?\n/);

    try {
      const sourceFile = this.project.createSourceFile(filePath, content, { overwrite: true });

      // 1. Map imports to vendors
      // Maps local variable names to vendor class definitions
      // Structure: localName -> { vendor: string, originalClass: string, isNamespace: boolean }
      const importsMap: Record<string, { vendor: string; originalClass: string; isNamespace?: boolean }> = {};

      const importDeclarations = sourceFile.getImportDeclarations();
      for (const imp of importDeclarations) {
        const moduleSpecifier = imp.getModuleSpecifierValue();
        const vendor = this.getVendorFromPackage(moduleSpecifier);
        if (!vendor) continue;

        const defaultImport = imp.getDefaultImport();
        if (defaultImport) {
          const name = defaultImport.getText();
          importsMap[name] = { vendor, originalClass: this.getDefaultClassName(vendor) };
        }

        const namespaceImport = imp.getNamespaceImport();
        if (namespaceImport) {
          const name = namespaceImport.getText();
          importsMap[name] = { vendor, originalClass: this.getDefaultClassName(vendor), isNamespace: true };
        }

        for (const named of imp.getNamedImports()) {
          const name = named.getName();
          const alias = named.getAliasNode()?.getText() || name;
          importsMap[alias] = { vendor, originalClass: name };
        }
      }

      // 2. Map CommonJS requires
      const varDeclarations = sourceFile.getDescendantsOfKind(SyntaxKind.VariableDeclaration);
      for (const decl of varDeclarations) {
        const initializer = decl.getInitializer();
        if (!initializer || initializer.getKind() !== SyntaxKind.CallExpression) continue;

        const callExpr = initializer.asKind(SyntaxKind.CallExpression);
        if (!callExpr) continue;
        const callerText = callExpr.getExpression().getText();
        if (callerText !== "require") continue;

        const args = callExpr.getArguments();
        if (args.length !== 1 || args[0].getKind() !== SyntaxKind.StringLiteral) continue;

        const moduleSpecifier = (args[0] as any).getLiteralValue();
        const vendor = this.getVendorFromPackage(moduleSpecifier);
        if (!vendor) continue;

        const nameNode = decl.getNameNode();
        if (nameNode.getKind() === SyntaxKind.Identifier) {
          const name = nameNode.getText();
          importsMap[name] = { vendor, originalClass: this.getDefaultClassName(vendor), isNamespace: true };
        } else if (nameNode.getKind() === SyntaxKind.ObjectBindingPattern) {
          for (const element of nameNode.getDescendantsOfKind(SyntaxKind.BindingElement)) {
            const propertyName = element.getPropertyNameNode()?.getText() || element.getName();
            const name = element.getName();
            importsMap[name] = { vendor, originalClass: propertyName };
          }
        }
      }

      // 3. Track instances initialized via constructors (e.g. const client = new OpenAI())
      const instancesMap: Record<string, { vendor: string; originalClass: string }> = {};

      for (const decl of varDeclarations) {
        const initializer = decl.getInitializer();
        if (!initializer) continue;

        const name = decl.getName();

        if (initializer.getKind() === SyntaxKind.NewExpression) {
          const newExpr = initializer.asKind(SyntaxKind.NewExpression);
          const constrExpr = newExpr?.getExpression();
          if (!constrExpr) continue;

          const { root, path: attrPath } = this.resolveExpressionChain(constrExpr);
          if (importsMap[root]) {
            const impInfo = importsMap[root];
            instancesMap[name] = {
              vendor: impInfo.vendor,
              originalClass: impInfo.originalClass,
            };
          }
        } else if (initializer.getKind() === SyntaxKind.CallExpression) {
          // Handle factory functions like ai.getGenerativeModel() returning model instances
          const callExpr = initializer.asKind(SyntaxKind.CallExpression);
          const callerExpr = callExpr?.getExpression();
          if (!callerExpr) continue;

          const { root, path: attrPath } = this.resolveExpressionChain(callerExpr);
          if (root && instancesMap[root]) {
            const instInfo = instancesMap[root];
            if (instInfo.vendor === "google-gemini" && attrPath === "getGenerativeModel") {
              instancesMap[name] = {
                vendor: "google-gemini",
                originalClass: "GoogleGenerativeAI",
              };
            }
          }
        }
      }

      // 4. Scan call sites
      const callExpressions = sourceFile.getDescendantsOfKind(SyntaxKind.CallExpression);
      for (const call of callExpressions) {
        const callerExpr = call.getExpression();
        const { root, path: attrPath } = this.resolveExpressionChain(callerExpr);
        if (!root) continue;

        let vendor: string | null = null;
        let symbolPath: string | null = null;

        // E.g. client.chat.completions.create(...)
        if (instancesMap[root]) {
          const inst = instancesMap[root];
          vendor = inst.vendor;
          symbolPath = `${inst.originalClass}.${attrPath}`;
        }
        // E.g. openai.chat.completions.create(...) (where openai is direct module import namespace)
        else if (importsMap[root] && importsMap[root].isNamespace) {
          const imp = importsMap[root];
          vendor = imp.vendor;
          symbolPath = `${imp.originalClass}.${attrPath}`;
        }

        if (vendor && symbolPath) {
          const startLine = call.getStartLineNumber();
          const endLine = call.getEndLineNumber();
          const callSignature = this.extractCallSignature(call.getArguments());
          const surroundingContext = this.getSurroundingContext(lines, startLine, endLine);

          results.push({
            vendor,
            symbolPath,
            startLine,
            endLine,
            callSignature,
            surroundingContext,
          });
        }
      }

      // Clean up project memory
      this.project.removeSourceFile(sourceFile);
    } catch (error) {
      logger.error({ error, filePath }, "Failed to parse TS/JS file statically");
    }

    return results;
  }

  /**
   * Scans a Python file using the python_analyzer.py subprocess.
   */
  static async scanPython(filePath: string): Promise<CodeLocationResult[]> {
    const analyzerPath = this.getPythonAnalyzerPath();
    if (!analyzerPath) {
      logger.warn({ filePath }, "Python analyzer script not found; skipping python scan");
      return [];
    }

    // Try executing with python first, then python3 as fallback
    const commands = ["python", "python3"];
    let lastError: Error | null = null;

    for (const cmd of commands) {
      try {
        const { stdout } = await execAsync(`"${cmd}" "${analyzerPath}" "${filePath}"`);
        const results = JSON.parse(stdout);
        return results as CodeLocationResult[];
      } catch (err: any) {
        lastError = err;
        // Keep looping to try other interpreter command
      }
    }

    logger.warn({ err: lastError?.message, filePath }, "Python AST scanner subprocess failed");
    return [];
  }

  private static getPythonAnalyzerPath(): string | null {
    const paths = [
      path.join(process.cwd(), "src/utils/python_analyzer.py"),
      path.join(process.cwd(), "dist/utils/python_analyzer.py"),
      path.join(__dirname, "../utils/python_analyzer.py"),
      path.join(__dirname, "python_analyzer.py"),
    ];

    for (const p of paths) {
      if (fs.existsSync(p)) {
        return p;
      }
    }
    return null;
  }

  private static getVendorFromPackage(moduleName: string): string | null {
    if (moduleName === "openai") return "openai";
    if (moduleName === "@anthropic-ai/sdk") return "anthropic";
    if (moduleName === "@google/generative-ai") return "google-gemini";
    return null;
  }

  private static getDefaultClassName(vendor: string): string {
    if (vendor === "openai") return "OpenAI";
    if (vendor === "anthropic") return "Anthropic";
    if (vendor === "google-gemini") return "GoogleGenerativeAI";
    return "";
  }

  private static resolveExpressionChain(expr: Expression): { root: string; path: string } {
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

  private static extractCallSignature(args: Node[]): Record<string, any> {
    if (args.length === 0) return {};

    const signature: Record<string, any> = {};
    const firstArg = args[0];

    if (firstArg.getKind() === SyntaxKind.ObjectLiteralExpression) {
      const objLiteral = firstArg.asKind(SyntaxKind.ObjectLiteralExpression);
      if (objLiteral) {
        return this.parseObjectLiteral(objLiteral);
      }
    }

    // Fallback: collect arguments raw strings
    signature._args = args.map((arg) => arg.getText());
    return signature;
  }

  private static parseObjectLiteral(obj: ObjectLiteralExpression): Record<string, any> {
    const result: Record<string, any> = {};
    for (const prop of obj.getProperties()) {
      if (prop.getKind() === SyntaxKind.PropertyAssignment) {
        const assignment = prop.asKind(SyntaxKind.PropertyAssignment);
        const name = assignment?.getName() || "";
        const initializer = assignment?.getInitializer();
        if (initializer) {
          result[name] = this.parseExpressionValue(initializer);
        }
      } else if (prop.getKind() === SyntaxKind.ShorthandPropertyAssignment) {
        const shorthand = prop.asKind(SyntaxKind.ShorthandPropertyAssignment);
        const name = shorthand?.getName() || "";
        result[name] = `var:${name}`;
      }
    }
    return result;
  }

  private static parseExpressionValue(expr: Expression): any {
    const kind = expr.getKind();
    if (kind === SyntaxKind.StringLiteral || kind === SyntaxKind.NoSubstitutionTemplateLiteral) {
      return (expr as any).getLiteralValue();
    }
    if (kind === SyntaxKind.NumericLiteral) {
      return (expr as any).getLiteralValue();
    }
    if (kind === SyntaxKind.TrueKeyword) return true;
    if (kind === SyntaxKind.FalseKeyword) return false;
    if (kind === SyntaxKind.NullKeyword) return null;
    if (kind === SyntaxKind.ObjectLiteralExpression) {
      return this.parseObjectLiteral(expr as ObjectLiteralExpression);
    }
    if (kind === SyntaxKind.ArrayLiteralExpression) {
      return (expr as any).getElements().map((el: any) => this.parseExpressionValue(el));
    }
    return `expr:${expr.getText()}`;
  }

  private static getSurroundingContext(lines: string[], startLine: number, endLine: number): string {
    const totalLines = lines.length;
    const start = Math.max(1, startLine - 50);
    const end = Math.min(totalLines, endLine + 50);

    return lines.slice(start - 1, end).join("\n");
  }
}
