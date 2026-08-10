import { db } from "@picket/db";
import { VendorRegistry } from "./vendor-registry.js";
import { logger } from "../utils/logger.js";
import { VendorName } from "@picket/shared";
import { Octokit } from "@octokit/rest";
import * as yaml from "yaml";

const MANIFEST_FILENAMES = new Set([
  "package.json",
  "package-lock.json",
  "pnpm-lock.yaml",
  "yarn.lock",
  "requirements.txt",
  "pyproject.toml",
  "poetry.lock",
]);

const IGNORED_PATH_SEGMENTS = new Set(["node_modules", ".git", "dist", "build", ".next", "coverage"]);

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

export class DependencyDetector {
  private octokit: Octokit;

  constructor(octokit: Octokit) {
    this.octokit = octokit;
  }

  async detectAndStore(repositoryId: string, installationId: string, owner: string, repo: string, defaultBranch: string): Promise<DetectedVendor[]> {
    const log = logger.child({ repositoryId, owner, repo });

    try {
      const manifestFiles = await this.fetchManifestFiles(owner, repo, defaultBranch);
      const detected = await this.parseManifests(manifestFiles);
      
      if (detected.length === 0) {
        log.info("No vendor dependencies detected in manifests, trying import scan");
        const importDetected = await this.scanImports(owner, repo, defaultBranch, repositoryId);
        return importDetected;
      }

      for (const vendor of detected) {
        await this.storeRepositoryVendor(repositoryId, vendor);
        await this.scanAndStoreCodeLocations(repositoryId, vendor.vendor, vendor.version, owner, repo, defaultBranch);
      }

      await db.repository.update({
        where: { id: repositoryId },
        data: { lastScannedAt: new Date() },
      });

      log.info({ detected: detected.map(d => `${d.vendor}@${d.version}`) }, "Dependency detection complete");
      return detected;
    } catch (error) {
      log.error({ err: error }, "Dependency detection failed");
      throw error;
    }
  }

  private async fetchManifestFiles(owner: string, repo: string, branch: string): Promise<Map<string, string>> {
    const files = new Map<string, string>();
    const manifestPaths = await this.findManifestPaths(owner, repo, branch);

    for (const path of manifestPaths) {
      try {
        const response = await this.octokit.rest.repos.getContent({
          owner,
          repo,
          path,
          ref: branch,
        });

        if ("content" in response.data && response.data.content) {
          const content = Buffer.from(response.data.content, "base64").toString("utf-8");
          files.set(path, content);
        }
      } catch (error: any) {
        if (error.status !== 404) {
          logger.warn({ path, error: error.message }, "Failed to fetch manifest file");
        }
      }
    }

    return files;
  }

  private async findManifestPaths(owner: string, repo: string, branch: string): Promise<string[]> {
    try {
      const response = await this.octokit.rest.git.getTree({
        owner,
        repo,
        tree_sha: branch,
        recursive: "1",
      });

      const manifestPaths = response.data.tree
        .filter((entry) => entry.type === "blob" && entry.path && this.isManifestPath(entry.path))
        .map((entry) => entry.path as string)
        .sort((a, b) => a.localeCompare(b));

      if (manifestPaths.length > 0) {
        return manifestPaths;
      }
    } catch (error: any) {
      logger.warn({ owner, repo, branch, error: error.message }, "Failed to list repository tree for manifests");
    }

    return Array.from(MANIFEST_FILENAMES);
  }

  private isManifestPath(path: string): boolean {
    const segments = path.split("/");
    const filename = segments[segments.length - 1];

    return MANIFEST_FILENAMES.has(filename) && !segments.some((segment) => IGNORED_PATH_SEGMENTS.has(segment));
  }

  private async parseManifests(files: Map<string, string>): Promise<DetectedVendor[]> {
    const detected: DetectedVendor[] = [];

    for (const [filePath, content] of files) {
      const filename = filePath.split("/").pop();

      if (filename === "package.json") {
        const pkg = JSON.parse(content);
        const deps = { ...pkg.dependencies, ...pkg.devDependencies, ...pkg.peerDependencies, ...pkg.optionalDependencies };
        
        for (const [pkgName, version] of Object.entries(deps)) {
          const vendor = VendorRegistry.getByPackageName(pkgName);
          if (vendor) {
            detected.push({ vendor: vendor.name, packageName: pkgName, version: version as string });
          }
        }
      } else if (filename === "package-lock.json" || filename === "pnpm-lock.yaml" || filename === "yarn.lock") {
        const lockfile = this.parseLockfile(content);
        for (const [pkgName, version] of Object.entries(lockfile)) {
          const vendor = VendorRegistry.getByPackageName(pkgName);
          if (vendor) {
            detected.push({ vendor: vendor.name, packageName: pkgName, version: version as string });
          }
        }
      } else if (filename === "requirements.txt") {
        const lines = content.split("\n");
        for (const line of lines) {
          const match = line.match(/^([a-zA-Z0-9_-]+)(?:==|>=|<=|~=|!=)?(.*)?$/);
          if (match) {
            const [, pkgName, version] = match;
            const vendor = VendorRegistry.getByPackageName(pkgName);
            if (vendor) {
              detected.push({ vendor: vendor.name, packageName: pkgName, version: version || "unknown" });
            }
          }
        }
      } else if (filename === "pyproject.toml" || filename === "poetry.lock") {
        try {
          const parsed = this.parsePythonManifest(filename, content);
          for (const [pkgName, version] of Object.entries(parsed)) {
            const vendor = VendorRegistry.getByPackageName(pkgName);
            if (vendor) {
              detected.push({ vendor: vendor.name, packageName: pkgName, version: version as string });
            }
          }
        } catch (e) {
          logger.warn({ filename, error: e }, "Failed to parse Python manifest");
        }
      }
    }

    return this.deduplicate(detected);
  }

  private parseLockfile(content: string): Record<string, string> {
    const result: Record<string, string> = {};
    try {
      const parsed = JSON.parse(content);
      if (parsed.packages) {
        for (const [path, info] of Object.entries(parsed.packages)) {
          if (info && typeof info === "object" && "version" in info) {
            const pkgName = path.replace(/^node_modules\//, "");
            result[pkgName] = info.version as string;
          }
        }
      }
    } catch {
      // Try YAML
      try {
        const parsed = yaml.parse(content);
        if (parsed.packages) {
          for (const [path, info] of Object.entries(parsed.packages)) {
            if (info && typeof info === "object" && "version" in info) {
              const pkgName = path.replace(/^node_modules\//, "");
              result[pkgName] = (info as any).version;
            }
          }
        }
      } catch {
        // Ignore
      }
    }
    return result;
  }

  private parsePythonManifest(filename: string, content: string): Record<string, string> {
    const result: Record<string, string> = {};
    // Simple regex-based parsing for common patterns
    if (filename === "pyproject.toml") {
      const toolPoetry = content.match(/\[tool\.poetry\.dependencies\]([\s\S]*?)(?=\[|\z)/);
      if (toolPoetry) {
        const deps = toolPoetry[1].match(/^(\w[\w-]*)\s*=\s*["']([^"']+)["']/gm);
        if (deps) {
          for (const dep of deps) {
            const match = dep.match(/^(\w[\w-]*)\s*=\s*["']([^"']+)["']/);
            if (match) result[match[1]] = match[2];
          }
        }
      }
    }
    return result;
  }

  private deduplicate(detected: DetectedVendor[]): DetectedVendor[] {
    const map = new Map<string, DetectedVendor>();
    for (const d of detected) {
      const key = `${d.vendor}:${d.packageName}`;
      if (!map.has(key) || d.version !== "unknown") {
        map.set(key, d);
      }
    }
    return Array.from(map.values());
  }

  private async storeRepositoryVendor(repositoryId: string, detected: DetectedVendor): Promise<void> {
    const vendor = VendorRegistry.getByName(detected.vendor);
    if (!vendor) return;

    const dbVendor = await db.vendor.findUnique({ where: { name: detected.vendor } });
    if (!dbVendor) return;

    await db.repositoryVendor.upsert({
      where: {
        repositoryId_vendorId: {
          repositoryId,
          vendorId: dbVendor.id,
        },
      },
      create: {
        repositoryId,
        vendorId: dbVendor.id,
        version: detected.version,
      },
      update: {
        version: detected.version,
        updatedAt: new Date(),
      },
    });
  }

  private async scanImports(owner: string, repo: string, branch: string, repositoryId: string): Promise<DetectedVendor[]> {
    // Fallback: scan for imports in source files
    // This would require fetching more files from GitHub
    // For now, return empty - full implementation in Phase 3
    return [];
  }

  private async scanAndStoreCodeLocations(
    repositoryId: string,
    vendor: VendorName,
    sdkVersion: string,
    owner: string,
    repo: string,
    branch: string
  ): Promise<void> {
    // This is the Phase 3 self-analyzing mode - will be implemented there
    logger.debug({ repositoryId, vendor, sdkVersion }, "Code location scanning (Phase 3)");
  }
}
