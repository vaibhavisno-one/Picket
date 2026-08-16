"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.CodeLocationTracker = void 0;
const ts_morph_1 = require("ts-morph");
const child_process_1 = require("child_process");
const util_1 = require("util");
const path = __importStar(require("path"));
const fs = __importStar(require("fs"));
const logger_js_1 = require("../utils/logger.js");
const execAsync = (0, util_1.promisify)(child_process_1.exec);
class CodeLocationTracker {
    static project = new ts_morph_1.Project({ useInMemoryFileSystem: true });
    /**
     * Scans a TypeScript/JavaScript source file and extracts vendor SDK call locations.
     */
    static scanJS(filePath, content) {
        const results = [];
        const lines = content.split(/\r?\n/);
        try {
            const sourceFile = this.project.createSourceFile(filePath, content, { overwrite: true });
            // 1. Map imports to vendors
            // Maps local variable names to vendor class definitions
            // Structure: localName -> { vendor: string, originalClass: string, isNamespace: boolean }
            const importsMap = {};
            const importDeclarations = sourceFile.getImportDeclarations();
            for (const imp of importDeclarations) {
                const moduleSpecifier = imp.getModuleSpecifierValue();
                const vendor = this.getVendorFromPackage(moduleSpecifier);
                if (!vendor)
                    continue;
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
            const varDeclarations = sourceFile.getDescendantsOfKind(ts_morph_1.SyntaxKind.VariableDeclaration);
            for (const decl of varDeclarations) {
                const initializer = decl.getInitializer();
                if (!initializer || initializer.getKind() !== ts_morph_1.SyntaxKind.CallExpression)
                    continue;
                const callExpr = initializer.asKind(ts_morph_1.SyntaxKind.CallExpression);
                if (!callExpr)
                    continue;
                const callerText = callExpr.getExpression().getText();
                if (callerText !== "require")
                    continue;
                const args = callExpr.getArguments();
                if (args.length !== 1 || args[0].getKind() !== ts_morph_1.SyntaxKind.StringLiteral)
                    continue;
                const moduleSpecifier = args[0].getLiteralValue();
                const vendor = this.getVendorFromPackage(moduleSpecifier);
                if (!vendor)
                    continue;
                const nameNode = decl.getNameNode();
                if (nameNode.getKind() === ts_morph_1.SyntaxKind.Identifier) {
                    const name = nameNode.getText();
                    importsMap[name] = { vendor, originalClass: this.getDefaultClassName(vendor), isNamespace: true };
                }
                else if (nameNode.getKind() === ts_morph_1.SyntaxKind.ObjectBindingPattern) {
                    for (const element of nameNode.getDescendantsOfKind(ts_morph_1.SyntaxKind.BindingElement)) {
                        const propertyName = element.getPropertyNameNode()?.getText() || element.getName();
                        const name = element.getName();
                        importsMap[name] = { vendor, originalClass: propertyName };
                    }
                }
            }
            // 3. Track instances initialized via constructors (e.g. const client = new OpenAI())
            const instancesMap = {};
            for (const decl of varDeclarations) {
                const initializer = decl.getInitializer();
                if (!initializer)
                    continue;
                const name = decl.getName();
                if (initializer.getKind() === ts_morph_1.SyntaxKind.NewExpression) {
                    const newExpr = initializer.asKind(ts_morph_1.SyntaxKind.NewExpression);
                    const constrExpr = newExpr?.getExpression();
                    if (!constrExpr)
                        continue;
                    const { root, path: attrPath } = this.resolveExpressionChain(constrExpr);
                    if (importsMap[root]) {
                        const impInfo = importsMap[root];
                        instancesMap[name] = {
                            vendor: impInfo.vendor,
                            originalClass: impInfo.originalClass,
                        };
                    }
                }
                else if (initializer.getKind() === ts_morph_1.SyntaxKind.CallExpression) {
                    // Handle factory functions like ai.getGenerativeModel() returning model instances
                    const callExpr = initializer.asKind(ts_morph_1.SyntaxKind.CallExpression);
                    const callerExpr = callExpr?.getExpression();
                    if (!callerExpr)
                        continue;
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
            const callExpressions = sourceFile.getDescendantsOfKind(ts_morph_1.SyntaxKind.CallExpression);
            for (const call of callExpressions) {
                const callerExpr = call.getExpression();
                const { root, path: attrPath } = this.resolveExpressionChain(callerExpr);
                if (!root)
                    continue;
                let vendor = null;
                let symbolPath = null;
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
        }
        catch (error) {
            logger_js_1.logger.error({ error, filePath }, "Failed to parse TS/JS file statically");
        }
        return results;
    }
    /**
     * Scans a Python file using the python_analyzer.py subprocess.
     */
    static async scanPython(filePath) {
        const analyzerPath = this.getPythonAnalyzerPath();
        if (!analyzerPath) {
            logger_js_1.logger.warn({ filePath }, "Python analyzer script not found; skipping python scan");
            return [];
        }
        // Try executing with python first, then python3 as fallback
        const commands = ["python", "python3"];
        let lastError = null;
        for (const cmd of commands) {
            try {
                const { stdout } = await execAsync(`"${cmd}" "${analyzerPath}" "${filePath}"`);
                const results = JSON.parse(stdout);
                return results;
            }
            catch (err) {
                lastError = err;
                // Keep looping to try other interpreter command
            }
        }
        logger_js_1.logger.warn({ err: lastError?.message, filePath }, "Python AST scanner subprocess failed");
        return [];
    }
    static getPythonAnalyzerPath() {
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
    static getVendorFromPackage(moduleName) {
        if (moduleName === "openai")
            return "openai";
        if (moduleName === "@anthropic-ai/sdk")
            return "anthropic";
        if (moduleName === "@google/generative-ai")
            return "google-gemini";
        return null;
    }
    static getDefaultClassName(vendor) {
        if (vendor === "openai")
            return "OpenAI";
        if (vendor === "anthropic")
            return "Anthropic";
        if (vendor === "google-gemini")
            return "GoogleGenerativeAI";
        return "";
    }
    static resolveExpressionChain(expr) {
        const parts = [];
        let curr = expr;
        while (curr.getKind() === ts_morph_1.SyntaxKind.PropertyAccessExpression) {
            const propAccess = curr.asKind(ts_morph_1.SyntaxKind.PropertyAccessExpression);
            parts.push(propAccess?.getName() || "");
            curr = propAccess?.getExpression();
        }
        const root = curr.getText();
        parts.reverse();
        return { root, path: parts.join(".") };
    }
    static extractCallSignature(args) {
        if (args.length === 0)
            return {};
        const signature = {};
        const firstArg = args[0];
        if (firstArg.getKind() === ts_morph_1.SyntaxKind.ObjectLiteralExpression) {
            const objLiteral = firstArg.asKind(ts_morph_1.SyntaxKind.ObjectLiteralExpression);
            if (objLiteral) {
                return this.parseObjectLiteral(objLiteral);
            }
        }
        // Fallback: collect arguments raw strings
        signature._args = args.map((arg) => arg.getText());
        return signature;
    }
    static parseObjectLiteral(obj) {
        const result = {};
        for (const prop of obj.getProperties()) {
            if (prop.getKind() === ts_morph_1.SyntaxKind.PropertyAssignment) {
                const assignment = prop.asKind(ts_morph_1.SyntaxKind.PropertyAssignment);
                const name = assignment?.getName() || "";
                const initializer = assignment?.getInitializer();
                if (initializer) {
                    result[name] = this.parseExpressionValue(initializer);
                }
            }
            else if (prop.getKind() === ts_morph_1.SyntaxKind.ShorthandPropertyAssignment) {
                const shorthand = prop.asKind(ts_morph_1.SyntaxKind.ShorthandPropertyAssignment);
                const name = shorthand?.getName() || "";
                result[name] = `var:${name}`;
            }
        }
        return result;
    }
    static parseExpressionValue(expr) {
        const kind = expr.getKind();
        if (kind === ts_morph_1.SyntaxKind.StringLiteral || kind === ts_morph_1.SyntaxKind.NoSubstitutionTemplateLiteral) {
            return expr.getLiteralValue();
        }
        if (kind === ts_morph_1.SyntaxKind.NumericLiteral) {
            return expr.getLiteralValue();
        }
        if (kind === ts_morph_1.SyntaxKind.TrueKeyword)
            return true;
        if (kind === ts_morph_1.SyntaxKind.FalseKeyword)
            return false;
        if (kind === ts_morph_1.SyntaxKind.NullKeyword)
            return null;
        if (kind === ts_morph_1.SyntaxKind.ObjectLiteralExpression) {
            return this.parseObjectLiteral(expr);
        }
        if (kind === ts_morph_1.SyntaxKind.ArrayLiteralExpression) {
            return expr.getElements().map((el) => this.parseExpressionValue(el));
        }
        return `expr:${expr.getText()}`;
    }
    static getSurroundingContext(lines, startLine, endLine) {
        const totalLines = lines.length;
        const start = Math.max(1, startLine - 50);
        const end = Math.min(totalLines, endLine + 50);
        return lines.slice(start - 1, end).join("\n");
    }
}
exports.CodeLocationTracker = CodeLocationTracker;
