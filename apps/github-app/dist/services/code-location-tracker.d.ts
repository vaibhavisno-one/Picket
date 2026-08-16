export interface CodeLocationResult {
    vendor: string;
    symbolPath: string;
    startLine: number;
    endLine: number;
    callSignature: Record<string, any>;
    surroundingContext: string;
}
export declare class CodeLocationTracker {
    private static project;
    /**
     * Scans a TypeScript/JavaScript source file and extracts vendor SDK call locations.
     */
    static scanJS(filePath: string, content: string): CodeLocationResult[];
    /**
     * Scans a Python file using the python_analyzer.py subprocess.
     */
    static scanPython(filePath: string): Promise<CodeLocationResult[]>;
    private static getPythonAnalyzerPath;
    private static getVendorFromPackage;
    private static getDefaultClassName;
    private static resolveExpressionChain;
    private static extractCallSignature;
    private static parseObjectLiteral;
    private static parseExpressionValue;
    private static getSurroundingContext;
}
//# sourceMappingURL=code-location-tracker.d.ts.map