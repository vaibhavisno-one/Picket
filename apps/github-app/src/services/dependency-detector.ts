import { db } from "@picket/db";
import { VendorRegistry } from "./vendor-registry.js";
import { logger } from "../utils/logger.js";
import { VendorName } from "@picket/shared";
import { Octokit } from "@octokit/rest";
import * as yaml from "yaml";
import { CodeLocationTracker, CodeLocationResult } from "./code-location-tracker.js";
import * as os from "os";
import * as fs from "fs";
import * as path from "path";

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

        for (const vendor of importDetected) {
          await this.storeRepositoryVendor(repositoryId, vendor);
          await this.scanAndStoreCodeLocations(repositoryId, vendor.vendor, vendor.version, owner, repo, defaultBranch);
        }

        await db.repository.update({
          where: { id: repositoryId },
          data: { lastScannedAt: new Date() },
        });

        log.info({ detected: importDetected.map(d => `${d.vendor}@${d.version}`) }, "Dependency detection via import scan complete");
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

  private async resolveBranchToTreeSha(owner: string, repo: string, branch: string): Promise<string | null> {
    try {
      const branchData = await this.octokit.rest.repos.getBranch({
        owner,
        repo,
        branch,
      });
      const commitSha = branchData.data.commit.sha;

      const commitData = await this.octokit.rest.git.getCommit({
        owner,
        repo,
        commit_sha: commitSha,
      });

      return commitData.data.tree.sha;
    } catch (error: any) {
      logger.warn({ owner, repo, branch, error: error.message }, "Failed to resolve branch to tree SHA");
      return null;
    }
  }

  private async findManifestPaths(owner: string, repo: string, branch: string): Promise<string[]> {
    try {
      const treeSha = await this.resolveBranchToTreeSha(owner, repo, branch);
      if (!treeSha) throw new Error("Could not resolve tree SHA");

      const response = await this.octokit.rest.git.getTree({
        owner,
        repo,
        tree_sha: treeSha,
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

  private async findSourceFilePaths(owner: string, repo: string, branch: string): Promise<string[]> {
    try {
      const treeSha = await this.resolveBranchToTreeSha(owner, repo, branch);
      if (!treeSha) throw new Error("Could not resolve tree SHA");

      const response = await this.octokit.rest.git.getTree({
        owner,
        repo,
        tree_sha: treeSha,
        recursive: "1",
      });

      return response.data.tree
        .filter((entry) => entry.type === "blob" && entry.path && this.isSourceFilePath(entry.path))
        .map((entry) => entry.path as string);
    } catch (error: any) {
      logger.warn({ owner, repo, branch, error: error.message }, "Failed to list repository tree for source files");
      return [];
    }
  }

  private isSourceFilePath(filePath: string): boolean {
    const segments = filePath.split("/");
    const filename = segments[segments.length - 1];
    const ext = filename.split(".").pop()?.toLowerCase();

    const isSourceExt = ext === "ts" || ext === "tsx" || ext === "js" || ext === "jsx" || ext === "py";
    const hasIgnoredSegment = segments.some((segment) => 
      IGNORED_PATH_SEGMENTS.has(segment) || segment === ".venv" || segment === "__pycache__"
    );

    return isSourceExt && !hasIgnoredSegment;
  }

  private async fetchFileContent(owner: string, repo: string, filePath: string, branch: string): Promise<string | null> {
    try {
      const response = await this.octokit.rest.repos.getContent({
        owner,
        repo,
        path: filePath,
        ref: branch,
      });

      if ("content" in response.data && response.data.content) {
        return Buffer.from(response.data.content, "base64").toString("utf-8");
      }
    } catch (error: any) {
      if (error.status !== 404) {
        logger.warn({ filePath, error: error.message }, "Failed to fetch file content");
      }
    }
    return null;
  }

  private async scanImports(owner: string, repo: string, branch: string, repositoryId: string): Promise<DetectedVendor[]> {
    const log = logger.child({ repositoryId, owner, repo, method: "scanImports" });
    const paths = await this.findSourceFilePaths(owner, repo, branch);
    const vendorsSet = new Set<VendorName>();

    for (const filePath of paths) {
      const content = await this.fetchFileContent(owner, repo, filePath, branch);
      if (!content) continue;

      const ext = filePath.split(".").pop()?.toLowerCase();
      let locations: CodeLocationResult[] = [];

      if (ext === "py") {
        const tempDir = os.tmpdir();
        const tempPath = path.join(tempDir, `picket_${Date.now()}_${path.basename(filePath)}`);
        try {
          fs.writeFileSync(tempPath, content);
          locations = await CodeLocationTracker.scanPython(tempPath);
        } catch (e) {
          log.warn({ filePath, error: e }, "Failed Python scan in scanImports");
        } finally {
          if (fs.existsSync(tempPath)) fs.unlinkSync(tempPath);
        }
      } else {
        locations = CodeLocationTracker.scanJS(filePath, content);
      }

      for (const loc of locations) {
        vendorsSet.add(loc.vendor as VendorName);
      }
    }

    const detected: DetectedVendor[] = [];
    for (const vendorName of vendorsSet) {
      const vendorConfig = VendorRegistry.getByName(vendorName);
      if (vendorConfig) {
        detected.push({
          vendor: vendorName,
          packageName: vendorConfig.packageNames[0] || vendorName,
          version: "unknown",
        });
      }
    }
    return detected;
  }

  public async scanAndStoreCodeLocations(
    repositoryId: string,
    vendor: VendorName,
    sdkVersion: string,
    owner: string,
    repo: string,
    branch: string
  ): Promise<void> {
    const log = logger.child({ repositoryId, vendor, sdkVersion });
    log.info("Starting code location scan for repository");

    try {
      const dbVendor = await db.vendor.findUnique({ where: { name: vendor } });
      if (!dbVendor) {
        log.error("Vendor not found in database; cannot store code locations");
        return;
      }

      const paths = await this.findSourceFilePaths(owner, repo, branch);
      const allLocations: (CodeLocationResult & { filePath: string })[] = [];

      for (const filePath of paths) {
        const content = await this.fetchFileContent(owner, repo, filePath, branch);
        if (!content) continue;

        const ext = filePath.split(".").pop()?.toLowerCase();
        let locations: CodeLocationResult[] = [];

        if (ext === "py") {
          const tempDir = os.tmpdir();
          const tempPath = path.join(tempDir, `picket_${Date.now()}_${path.basename(filePath)}`);
          try {
            fs.writeFileSync(tempPath, content);
            locations = await CodeLocationTracker.scanPython(tempPath);
          } catch (e) {
            log.warn({ filePath, error: e }, "Failed Python scan in scanAndStoreCodeLocations");
          } finally {
            if (fs.existsSync(tempPath)) fs.unlinkSync(tempPath);
          }
        } else {
          locations = CodeLocationTracker.scanJS(filePath, content);
        }

        for (const loc of locations) {
          if (loc.vendor === vendor) {
            allLocations.push({ ...loc, filePath });
          }
        }
      }

      await db.$transaction(async (tx: any) => {
        await tx.codeLocation.deleteMany({
          where: {
            repositoryId,
            vendorId: dbVendor.id,
          },
        });

        for (const loc of allLocations) {
          const lang = (loc as any).language ?? (loc.filePath?.endsWith(".py") ? "python" : "typescript");
          const adapter = (loc as any).adapter ?? (lang === "python" ? "libcst" : "ts-morph");
          await tx.codeLocation.create({
            data: {
              repositoryId,
              vendorId: dbVendor.id,
              sdkVersion,
              filePath: loc.filePath,
              startLine: loc.startLine,
              endLine: loc.endLine,
              symbolPath: loc.symbolPath,
              callSignature: loc.callSignature,
              surroundingContext: loc.surroundingContext,
              language: lang,
              adapter,
            },
          });
        }
      });

      log.info({ count: allLocations.length }, "Stored code locations successfully");
    } catch (error) {
      log.error({ error }, "Failed to scan and store code locations");
      throw error;
    }
  }
}
