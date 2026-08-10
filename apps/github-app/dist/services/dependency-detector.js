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
exports.DependencyDetector = void 0;
const db_1 = require("@picket/db");
const vendor_registry_js_1 = require("./vendor-registry.js");
const logger_js_1 = require("../utils/logger.js");
const yaml = __importStar(require("yaml"));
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
class DependencyDetector {
    octokit;
    constructor(octokit) {
        this.octokit = octokit;
    }
    async detectAndStore(repositoryId, installationId, owner, repo, defaultBranch) {
        const log = logger_js_1.logger.child({ repositoryId, owner, repo });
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
            await db_1.db.repository.update({
                where: { id: repositoryId },
                data: { lastScannedAt: new Date() },
            });
            log.info({ detected: detected.map(d => `${d.vendor}@${d.version}`) }, "Dependency detection complete");
            return detected;
        }
        catch (error) {
            log.error({ err: error }, "Dependency detection failed");
            throw error;
        }
    }
    async fetchManifestFiles(owner, repo, branch) {
        const files = new Map();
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
            }
            catch (error) {
                if (error.status !== 404) {
                    logger_js_1.logger.warn({ path, error: error.message }, "Failed to fetch manifest file");
                }
            }
        }
        return files;
    }
    async findManifestPaths(owner, repo, branch) {
        try {
            const response = await this.octokit.rest.git.getTree({
                owner,
                repo,
                tree_sha: branch,
                recursive: "1",
            });
            const manifestPaths = response.data.tree
                .filter((entry) => entry.type === "blob" && entry.path && this.isManifestPath(entry.path))
                .map((entry) => entry.path)
                .sort((a, b) => a.localeCompare(b));
            if (manifestPaths.length > 0) {
                return manifestPaths;
            }
        }
        catch (error) {
            logger_js_1.logger.warn({ owner, repo, branch, error: error.message }, "Failed to list repository tree for manifests");
        }
        return Array.from(MANIFEST_FILENAMES);
    }
    isManifestPath(path) {
        const segments = path.split("/");
        const filename = segments[segments.length - 1];
        return MANIFEST_FILENAMES.has(filename) && !segments.some((segment) => IGNORED_PATH_SEGMENTS.has(segment));
    }
    async parseManifests(files) {
        const detected = [];
        for (const [filePath, content] of files) {
            const filename = filePath.split("/").pop();
            if (filename === "package.json") {
                const pkg = JSON.parse(content);
                const deps = { ...pkg.dependencies, ...pkg.devDependencies, ...pkg.peerDependencies, ...pkg.optionalDependencies };
                for (const [pkgName, version] of Object.entries(deps)) {
                    const vendor = vendor_registry_js_1.VendorRegistry.getByPackageName(pkgName);
                    if (vendor) {
                        detected.push({ vendor: vendor.name, packageName: pkgName, version: version });
                    }
                }
            }
            else if (filename === "package-lock.json" || filename === "pnpm-lock.yaml" || filename === "yarn.lock") {
                const lockfile = this.parseLockfile(content);
                for (const [pkgName, version] of Object.entries(lockfile)) {
                    const vendor = vendor_registry_js_1.VendorRegistry.getByPackageName(pkgName);
                    if (vendor) {
                        detected.push({ vendor: vendor.name, packageName: pkgName, version: version });
                    }
                }
            }
            else if (filename === "requirements.txt") {
                const lines = content.split("\n");
                for (const line of lines) {
                    const match = line.match(/^([a-zA-Z0-9_-]+)(?:==|>=|<=|~=|!=)?(.*)?$/);
                    if (match) {
                        const [, pkgName, version] = match;
                        const vendor = vendor_registry_js_1.VendorRegistry.getByPackageName(pkgName);
                        if (vendor) {
                            detected.push({ vendor: vendor.name, packageName: pkgName, version: version || "unknown" });
                        }
                    }
                }
            }
            else if (filename === "pyproject.toml" || filename === "poetry.lock") {
                try {
                    const parsed = this.parsePythonManifest(filename, content);
                    for (const [pkgName, version] of Object.entries(parsed)) {
                        const vendor = vendor_registry_js_1.VendorRegistry.getByPackageName(pkgName);
                        if (vendor) {
                            detected.push({ vendor: vendor.name, packageName: pkgName, version: version });
                        }
                    }
                }
                catch (e) {
                    logger_js_1.logger.warn({ filename, error: e }, "Failed to parse Python manifest");
                }
            }
        }
        return this.deduplicate(detected);
    }
    parseLockfile(content) {
        const result = {};
        try {
            const parsed = JSON.parse(content);
            if (parsed.packages) {
                for (const [path, info] of Object.entries(parsed.packages)) {
                    if (info && typeof info === "object" && "version" in info) {
                        const pkgName = path.replace(/^node_modules\//, "");
                        result[pkgName] = info.version;
                    }
                }
            }
        }
        catch {
            // Try YAML
            try {
                const parsed = yaml.parse(content);
                if (parsed.packages) {
                    for (const [path, info] of Object.entries(parsed.packages)) {
                        if (info && typeof info === "object" && "version" in info) {
                            const pkgName = path.replace(/^node_modules\//, "");
                            result[pkgName] = info.version;
                        }
                    }
                }
            }
            catch {
                // Ignore
            }
        }
        return result;
    }
    parsePythonManifest(filename, content) {
        const result = {};
        // Simple regex-based parsing for common patterns
        if (filename === "pyproject.toml") {
            const toolPoetry = content.match(/\[tool\.poetry\.dependencies\]([\s\S]*?)(?=\[|\z)/);
            if (toolPoetry) {
                const deps = toolPoetry[1].match(/^(\w[\w-]*)\s*=\s*["']([^"']+)["']/gm);
                if (deps) {
                    for (const dep of deps) {
                        const match = dep.match(/^(\w[\w-]*)\s*=\s*["']([^"']+)["']/);
                        if (match)
                            result[match[1]] = match[2];
                    }
                }
            }
        }
        return result;
    }
    deduplicate(detected) {
        const map = new Map();
        for (const d of detected) {
            const key = `${d.vendor}:${d.packageName}`;
            if (!map.has(key) || d.version !== "unknown") {
                map.set(key, d);
            }
        }
        return Array.from(map.values());
    }
    async storeRepositoryVendor(repositoryId, detected) {
        const vendor = vendor_registry_js_1.VendorRegistry.getByName(detected.vendor);
        if (!vendor)
            return;
        const dbVendor = await db_1.db.vendor.findUnique({ where: { name: detected.vendor } });
        if (!dbVendor)
            return;
        await db_1.db.repositoryVendor.upsert({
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
    async scanImports(owner, repo, branch, repositoryId) {
        // Fallback: scan for imports in source files
        // This would require fetching more files from GitHub
        // For now, return empty - full implementation in Phase 3
        return [];
    }
    async scanAndStoreCodeLocations(repositoryId, vendor, sdkVersion, owner, repo, branch) {
        // This is the Phase 3 self-analyzing mode - will be implemented there
        logger_js_1.logger.debug({ repositoryId, vendor, sdkVersion }, "Code location scanning (Phase 3)");
    }
}
exports.DependencyDetector = DependencyDetector;
