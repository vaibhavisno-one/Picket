import { Octokit } from "@octokit/rest";
export interface ReleaseInfo {
    version: string;
    tagName?: string;
    releasedAt: Date;
    changelogText?: string;
    rawData: any;
}
export interface ApiSymbol {
    name: string;
    kind: "class" | "interface" | "type" | "function" | "method" | "property" | "enum" | "variable";
    signature?: string;
    deprecated?: boolean;
    parent?: string;
}
export interface ApiSurface {
    version: string;
    symbols: ApiSymbol[];
}
export interface DiffResult {
    added: ApiSymbol[];
    removed: ApiSymbol[];
    changed: Array<{
        old: ApiSymbol;
        new: ApiSymbol;
        changes: string[];
    }>;
    deprecated: ApiSymbol[];
}
export declare class ReleaseWatcher {
    private octokit;
    constructor(octokit?: Octokit);
    checkForNewReleases(): Promise<void>;
    private checkVendorReleases;
    private fetchGitHubReleases;
    private fetchNpmReleases;
    private fetchPyPIReleases;
    private processRelease;
    private extractApiSurface;
    private getNpmTarballUrl;
    private extractFromNpmTarball;
    private extractFromPyPIPackage;
    private extractTypeScriptApiSurface;
    /** Recursively collect all .d.ts files under a directory (excluding node_modules) */
    private findDtsFiles;
    private extractSymbolsFromSourceFile;
    private extractSymbolsFromNode;
    private handleClass;
    private handleInterface;
    private handleTypeAlias;
    private handleFunction;
    private handleMethod;
    private handleProperty;
    private handleEnum;
    private handleVariableStatement;
    private handleModule;
    private hasDeprecatedTag;
    private extractFromGitHubSource;
    private storeApiSurface;
    private diffAndDetectBreakingChanges;
    private findRelevantChangelogExcerpt;
    private extractChangelogSection;
    private diffApiSurfaces;
    private createBreakingChangeCandidate;
}
//# sourceMappingURL=release-watcher.d.ts.map