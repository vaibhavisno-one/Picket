import { VendorName } from "@picket/shared";
import { Octokit } from "@octokit/rest";
export interface DetectedVendor {
    vendor: VendorName;
    packageName: string;
    version: string;
}
export interface CodeLocationInput {
    vendor: VendorName;
    sdkVersion: string;
    filePath: string;
    startLine: number;
    endLine: number;
    symbolPath: string;
    callSignature?: Record<string, unknown>;
    surroundingContext?: string;
}
export declare class DependencyDetector {
    private octokit;
    constructor(octokit: Octokit);
    detectAndStore(repositoryId: string, installationId: string, owner: string, repo: string, defaultBranch: string): Promise<DetectedVendor[]>;
    private fetchManifestFiles;
    private resolveBranchToTreeSha;
    private findManifestPaths;
    private isManifestPath;
    private parseManifests;
    private parseLockfile;
    private parsePythonManifest;
    private deduplicate;
    private storeRepositoryVendor;
    private findSourceFilePaths;
    private isSourceFilePath;
    private fetchFileContent;
    private scanImports;
    scanAndStoreCodeLocations(repositoryId: string, vendor: VendorName, sdkVersion: string, owner: string, repo: string, branch: string): Promise<void>;
}
//# sourceMappingURL=dependency-detector.d.ts.map