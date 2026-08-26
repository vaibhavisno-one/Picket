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
exports.ReleaseWatcher = void 0;
const db_1 = require("@picket/db");
const logger_js_1 = require("../utils/logger.js");
const breaking_change_classifier_js_1 = require("./breaking-change-classifier.js");
const rest_1 = require("@octokit/rest");
const tar = __importStar(require("tar"));
const fs = __importStar(require("fs"));
const path = __importStar(require("path"));
const os = __importStar(require("os"));
const child_process_1 = require("child_process");
const ts_morph_1 = require("ts-morph");
class ReleaseWatcher {
    octokit;
    constructor(octokit) {
        this.octokit = octokit || new rest_1.Octokit({ auth: process.env.GITHUB_TOKEN });
    }
    async checkForNewReleases() {
        const log = logger_js_1.logger.child({ service: "release-watcher" });
        const vendors = await db_1.db.vendor.findMany();
        for (const vendor of vendors) {
            try {
                log.info({ vendor: vendor.name }, "Checking for new releases");
                await this.checkVendorReleases(vendor);
            }
            catch (error) {
                log.error({ error, vendor: vendor.name }, "Failed to check vendor releases");
            }
        }
    }
    async checkVendorReleases(vendor) {
        const releaseSources = vendor.releaseSources;
        const latestRelease = await db_1.db.vendorRelease.findFirst({
            where: { vendorId: vendor.id },
            orderBy: { releasedAt: "desc" },
        });
        const newReleases = [];
        if (releaseSources.github) {
            const githubReleases = await this.fetchGitHubReleases(releaseSources.github.owner, releaseSources.github.repo, latestRelease?.releasedAt);
            newReleases.push(...githubReleases);
        }
        if (releaseSources.npm) {
            const npmReleases = await this.fetchNpmReleases(releaseSources.npm.packageName, latestRelease?.releasedAt);
            newReleases.push(...npmReleases);
        }
        if (releaseSources.pypi) {
            const pypiReleases = await this.fetchPyPIReleases(releaseSources.pypi.packageName, latestRelease?.releasedAt);
            newReleases.push(...pypiReleases);
        }
        newReleases.sort((a, b) => a.releasedAt.getTime() - b.releasedAt.getTime());
        for (const release of newReleases) {
            await this.processRelease(vendor.id, release);
        }
    }
    async fetchGitHubReleases(owner, repo, since) {
        const releases = [];
        try {
            const response = await this.octokit.rest.repos.listReleases({
                owner,
                repo,
                per_page: 20,
            });
            for (const release of response.data) {
                if (release.draft || release.prerelease)
                    continue;
                const releasedAt = new Date(release.published_at || release.created_at);
                if (since && releasedAt <= since)
                    continue;
                releases.push({
                    version: release.tag_name.replace(/^v/, ""),
                    tagName: release.tag_name,
                    releasedAt,
                    changelogText: release.body || undefined,
                    rawData: release,
                });
            }
        }
        catch (error) {
            logger_js_1.logger.warn({ error: error.message, owner, repo }, "Failed to fetch GitHub releases");
        }
        return releases;
    }
    async fetchNpmReleases(packageName, since) {
        const releases = [];
        try {
            const response = await fetch(`https://registry.npmjs.org/${packageName}`);
            if (!response.ok)
                throw new Error(`npm registry returned ${response.status}`);
            const data = await response.json();
            const versions = data.versions || {};
            const times = data.time || {};
            for (const [version, versionData] of Object.entries(versions)) {
                const timeString = times[version] || versionData.time?.modified || versionData.time?.created;
                const releasedAt = timeString ? new Date(timeString) : new Date();
                if (isNaN(releasedAt.getTime())) {
                    logger_js_1.logger.warn({ version, timeString }, "Invalid npm release date, using current time");
                    continue;
                }
                if (since && releasedAt <= since)
                    continue;
                releases.push({
                    version,
                    releasedAt,
                    changelogText: versionData.changelog || versionData.description,
                    rawData: versionData,
                });
            }
        }
        catch (error) {
            logger_js_1.logger.warn({ error: error.message, packageName }, "Failed to fetch npm releases");
        }
        return releases;
    }
    async fetchPyPIReleases(packageName, since) {
        const releases = [];
        try {
            const response = await fetch(`https://pypi.org/pypi/${packageName}/json`);
            if (!response.ok)
                throw new Error(`PyPI returned ${response.status}`);
            const data = await response.json();
            const releasesData = data.releases || {};
            for (const [version, files] of Object.entries(releasesData)) {
                const fileArray = files;
                if (!fileArray.length)
                    continue;
                const uploadedAt = new Date(fileArray[0].upload_time_iso_8601 || fileArray[0].upload_time);
                if (since && uploadedAt <= since)
                    continue;
                releases.push({
                    version,
                    releasedAt: uploadedAt,
                    rawData: { files: fileArray },
                });
            }
        }
        catch (error) {
            logger_js_1.logger.warn({ error: error.message, packageName }, "Failed to fetch PyPI releases");
        }
        return releases;
    }
    async processRelease(vendorId, release) {
        const log = logger_js_1.logger.child({ vendorId, version: release.version });
        const existing = await db_1.db.vendorRelease.findUnique({
            where: { vendorId_version: { vendorId, version: release.version } },
        });
        if (existing) {
            log.debug("Release already processed");
            return;
        }
        const vendorRelease = await db_1.db.vendorRelease.create({
            data: {
                vendorId,
                version: release.version,
                tagName: release.tagName,
                releasedAt: release.releasedAt,
                changelogText: release.changelogText,
                rawData: release.rawData,
            },
        });
        log.info({ releaseId: vendorRelease.id }, "New release stored");
        const apiSurface = await this.extractApiSurface(vendorId, release);
        if (apiSurface) {
            await this.storeApiSurface(vendorRelease.id, vendorId, apiSurface);
            await this.diffAndDetectBreakingChanges(vendorRelease.id, vendorId, apiSurface);
        }
    }
    async extractApiSurface(vendorId, release) {
        const vendor = await db_1.db.vendor.findUnique({ where: { id: vendorId } });
        if (!vendor)
            return null;
        const releaseSources = vendor.releaseSources;
        if (releaseSources.npm) {
            const tarballUrl = await this.getNpmTarballUrl(releaseSources.npm.packageName, release.version, release.rawData);
            return this.extractFromNpmTarball(releaseSources.npm.packageName, release.version, tarballUrl);
        }
        if (releaseSources.pypi) {
            return this.extractFromPyPIPackage(releaseSources.pypi.packageName, release.version);
        }
        if (releaseSources.github) {
            return this.extractFromGitHubSource(releaseSources.github.owner, releaseSources.github.repo, release.tagName || `v${release.version}`);
        }
        return null;
    }
    async getNpmTarballUrl(packageName, version, versionData) {
        if (versionData?.dist?.tarball) {
            return versionData.dist.tarball;
        }
        const response = await fetch(`https://registry.npmjs.org/${encodeURIComponent(packageName)}`);
        if (!response.ok) {
            throw new Error(`npm registry returned ${response.status}`);
        }
        const data = await response.json();
        const tarballUrl = data.versions?.[version]?.dist?.tarball;
        if (!tarballUrl) {
            throw new Error(`No npm tarball found for ${packageName}@${version}`);
        }
        return tarballUrl;
    }
    async extractFromNpmTarball(packageName, version, tarballUrl) {
        const log = logger_js_1.logger.child({ packageName, version, method: "npm-tarball" });
        const tempDir = path.join(os.tmpdir(), `picket_${packageName.replace("/", "_")}_${version}_${Date.now()}`);
        try {
            log.debug("Downloading npm tarball");
            const resolvedTarballUrl = tarballUrl || await this.getNpmTarballUrl(packageName, version);
            const response = await fetch(resolvedTarballUrl);
            if (!response.ok)
                throw new Error(`Failed to download tarball: ${response.status}`);
            const buffer = Buffer.from(await response.arrayBuffer());
            fs.mkdirSync(tempDir, { recursive: true });
            const tarballPath = path.join(tempDir, "package.tgz");
            fs.writeFileSync(tarballPath, buffer);
            await tar.x({ file: tarballPath, cwd: tempDir });
            const packageDir = path.join(tempDir, "package");
            return this.extractTypeScriptApiSurface(packageDir, version);
        }
        catch (error) {
            log.error({ error: error.message }, "Failed to extract API surface from npm tarball");
            return null;
        }
        finally {
            if (fs.existsSync(tempDir))
                fs.rmSync(tempDir, { recursive: true, force: true });
        }
    }
    async extractFromPyPIPackage(packageName, version) {
        const log = logger_js_1.logger.child({ packageName, version, method: "pypi-package" });
        const tempDir = path.join(os.tmpdir(), `picket_pypi_${packageName.replace("/", "_")}_${version}_${Date.now()}`);
        try {
            log.debug("Downloading and extracting PyPI package");
            fs.mkdirSync(tempDir, { recursive: true });
            // Use the Python extractor script
            const extractorScript = path.join(__dirname, "../utils/python_api_extractor.py");
            if (!fs.existsSync(extractorScript)) {
                // Try alternative paths
                const altPaths = [
                    path.join(process.cwd(), "src/utils/python_api_extractor.py"),
                    path.join(process.cwd(), "dist/utils/python_api_extractor.py"),
                ];
                let found = false;
                for (const p of altPaths) {
                    if (fs.existsSync(p)) {
                        log.debug({ path: p }, "Found Python extractor at alt path");
                        found = true;
                        break;
                    }
                }
                if (!found) {
                    log.error("Python API extractor script not found");
                    return null;
                }
            }
            // Run the Python extractor
            const outputFile = path.join(tempDir, "api_surface.json");
            const cmd = `python3 "${extractorScript}" "${packageName}" "${version}" "${outputFile}"`;
            try {
                (0, child_process_1.execSync)(cmd, {
                    timeout: 120000, // 2 minutes
                    stdio: ["ignore", "pipe", "pipe"],
                });
            }
            catch (execError) {
                log.error({ error: execError.message, cmd }, "Python extractor failed");
                return null;
            }
            // Read the extracted API surface
            if (!fs.existsSync(outputFile)) {
                log.warn("No output file from Python extractor");
                return null;
            }
            const apiData = JSON.parse(fs.readFileSync(outputFile, "utf-8"));
            // Convert to ApiSymbol format
            const symbols = apiData.map((s) => ({
                name: s.name,
                kind: s.kind,
                signature: s.signature,
                deprecated: s.deprecated || false,
                parent: s.parent,
            }));
            log.info({ symbolCount: symbols.length }, "Extracted Python API surface");
            return { version, symbols };
        }
        catch (error) {
            log.error({ error: error.message }, "Failed to extract Python API surface");
            return null;
        }
        finally {
            if (fs.existsSync(tempDir))
                fs.rmSync(tempDir, { recursive: true, force: true });
        }
    }
    extractTypeScriptApiSurface(packageDir, version) {
        const log = logger_js_1.logger.child({ packageDir, version, method: "ts-morph" });
        try {
            // npm tarballs don't always ship tsconfig.json — scan .d.ts files directly
            const tsConfigPath = path.join(packageDir, "tsconfig.json");
            const project = fs.existsSync(tsConfigPath)
                ? new ts_morph_1.Project({ tsConfigFilePath: tsConfigPath })
                : new ts_morph_1.Project({ compilerOptions: { allowJs: false } });
            if (!fs.existsSync(tsConfigPath)) {
                // Recursively find all .d.ts files in the package
                const dtsFiles = this.findDtsFiles(packageDir);
                log.debug({ count: dtsFiles.length }, "No tsconfig.json found; adding .d.ts files directly");
                for (const f of dtsFiles) {
                    project.addSourceFileAtPath(f);
                }
            }
            const sourceFiles = project.getSourceFiles().filter((sf) => {
                const filePath = sf.getFilePath();
                return filePath.endsWith(".d.ts") && !filePath.includes("node_modules") && !filePath.includes(".test.");
            });
            if (sourceFiles.length === 0) {
                log.warn("No .d.ts files found in package");
                return null;
            }
            const symbols = [];
            for (const sourceFile of sourceFiles) {
                this.extractSymbolsFromSourceFile(sourceFile, symbols, "");
            }
            log.info({ symbolCount: symbols.length }, "Extracted TypeScript API surface");
            return { version, symbols };
        }
        catch (error) {
            log.error({ error: error.message }, "Failed to parse TypeScript declarations");
            return null;
        }
    }
    /** Recursively collect all .d.ts files under a directory (excluding node_modules) */
    findDtsFiles(dir) {
        const results = [];
        if (!fs.existsSync(dir))
            return results;
        for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
            if (entry.name === "node_modules" || entry.name.startsWith("."))
                continue;
            const full = path.join(dir, entry.name);
            if (entry.isDirectory()) {
                results.push(...this.findDtsFiles(full));
            }
            else if (entry.isFile() && entry.name.endsWith(".d.ts") && !entry.name.endsWith(".test.d.ts")) {
                results.push(full);
            }
        }
        return results;
    }
    extractSymbolsFromSourceFile(sourceFile, symbols, parentPath) {
        for (const statement of sourceFile.getStatements()) {
            this.extractSymbolsFromNode(statement, symbols, parentPath);
        }
    }
    extractSymbolsFromNode(node, symbols, parentPath) {
        const kind = node.getKind();
        if (kind === ts_morph_1.SyntaxKind.ClassDeclaration) {
            const cls = node.asKind(ts_morph_1.SyntaxKind.ClassDeclaration);
            if (cls)
                this.handleClass(cls, symbols, parentPath);
        }
        else if (kind === ts_morph_1.SyntaxKind.InterfaceDeclaration) {
            const iface = node.asKind(ts_morph_1.SyntaxKind.InterfaceDeclaration);
            if (iface)
                this.handleInterface(iface, symbols, parentPath);
        }
        else if (kind === ts_morph_1.SyntaxKind.TypeAliasDeclaration) {
            const alias = node.asKind(ts_morph_1.SyntaxKind.TypeAliasDeclaration);
            if (alias)
                this.handleTypeAlias(alias, symbols, parentPath);
        }
        else if (kind === ts_morph_1.SyntaxKind.FunctionDeclaration) {
            const fn = node.asKind(ts_morph_1.SyntaxKind.FunctionDeclaration);
            if (fn)
                this.handleFunction(fn, symbols, parentPath);
        }
        else if (kind === ts_morph_1.SyntaxKind.MethodDeclaration) {
            const method = node.asKind(ts_morph_1.SyntaxKind.MethodDeclaration);
            if (method)
                this.handleMethod(method, symbols, parentPath);
        }
        else if (kind === ts_morph_1.SyntaxKind.PropertyDeclaration || kind === ts_morph_1.SyntaxKind.PropertySignature) {
            const prop = node.asKind(ts_morph_1.SyntaxKind.PropertyDeclaration) || node.asKind(ts_morph_1.SyntaxKind.PropertySignature);
            if (prop)
                this.handleProperty(prop, symbols, parentPath);
        }
        else if (kind === ts_morph_1.SyntaxKind.EnumDeclaration) {
            const enm = node.asKind(ts_morph_1.SyntaxKind.EnumDeclaration);
            if (enm)
                this.handleEnum(enm, symbols, parentPath);
        }
        else if (kind === ts_morph_1.SyntaxKind.VariableStatement) {
            const varStmt = node.asKind(ts_morph_1.SyntaxKind.VariableStatement);
            if (varStmt)
                this.handleVariableStatement(varStmt, symbols, parentPath);
        }
        else if (kind === ts_morph_1.SyntaxKind.ModuleDeclaration) {
            const moduleDecl = node.asKind(ts_morph_1.SyntaxKind.ModuleDeclaration);
            if (moduleDecl)
                this.handleModule(moduleDecl, symbols, parentPath);
        }
    }
    handleClass(cls, symbols, parentPath) {
        const name = cls.getName();
        if (!name)
            return;
        const fullPath = parentPath ? `${parentPath}.${name}` : name;
        symbols.push({ name: fullPath, kind: "class", deprecated: this.hasDeprecatedTag(cls) });
        for (const member of cls.getMembers()) {
            this.extractSymbolsFromNode(member, symbols, fullPath);
        }
    }
    handleInterface(iface, symbols, parentPath) {
        const name = iface.getName();
        if (!name)
            return;
        const fullPath = parentPath ? `${parentPath}.${name}` : name;
        symbols.push({ name: fullPath, kind: "interface", deprecated: this.hasDeprecatedTag(iface) });
        for (const member of iface.getMembers()) {
            this.extractSymbolsFromNode(member, symbols, fullPath);
        }
    }
    handleTypeAlias(alias, symbols, parentPath) {
        const name = alias.getName();
        if (!name)
            return;
        const fullPath = parentPath ? `${parentPath}.${name}` : name;
        symbols.push({ name: fullPath, kind: "type", signature: alias.getType().getText(), deprecated: this.hasDeprecatedTag(alias) });
    }
    handleFunction(fn, symbols, parentPath) {
        const name = fn.getName();
        if (!name)
            return;
        const fullPath = parentPath ? `${parentPath}.${name}` : name;
        symbols.push({ name: fullPath, kind: "function", signature: fn.getSignature()?.getDeclaration()?.getText(), deprecated: this.hasDeprecatedTag(fn) });
    }
    handleMethod(method, symbols, parentPath) {
        const name = method.getName();
        if (!name)
            return;
        const fullPath = parentPath ? `${parentPath}.${name}` : name;
        symbols.push({ name: fullPath, kind: "method", signature: method.getSignature()?.getDeclaration()?.getText(), deprecated: this.hasDeprecatedTag(method) });
    }
    handleProperty(prop, symbols, parentPath) {
        const name = prop.getName();
        if (!name)
            return;
        const fullPath = parentPath ? `${parentPath}.${name}` : name;
        symbols.push({ name: fullPath, kind: "property", signature: prop.getType().getText(), deprecated: this.hasDeprecatedTag(prop) });
    }
    handleEnum(enm, symbols, parentPath) {
        const name = enm.getName();
        if (!name)
            return;
        const fullPath = parentPath ? `${parentPath}.${name}` : name;
        symbols.push({ name: fullPath, kind: "enum", deprecated: this.hasDeprecatedTag(enm) });
        for (const member of enm.getMembers()) {
            const memberName = member.getName();
            if (memberName) {
                symbols.push({ name: `${fullPath}.${memberName}`, kind: "variable", deprecated: this.hasDeprecatedTag(member) });
            }
        }
    }
    handleVariableStatement(varStmt, symbols, parentPath) {
        for (const decl of varStmt.getDeclarations()) {
            const name = decl.getName();
            if (!name)
                continue;
            const fullPath = parentPath ? `${parentPath}.${name}` : name;
            symbols.push({ name: fullPath, kind: "variable", signature: decl.getType().getText(), deprecated: this.hasDeprecatedTag(decl) });
        }
    }
    handleModule(moduleDecl, symbols, parentPath) {
        const name = moduleDecl.getName();
        if (!name)
            return;
        const fullPath = parentPath ? `${parentPath}.${name}` : name;
        symbols.push({ name: fullPath, kind: "class" });
        for (const statement of moduleDecl.getStatements()) {
            this.extractSymbolsFromNode(statement, symbols, fullPath);
        }
    }
    hasDeprecatedTag(node) {
        const nodeWithJsDocs = node;
        if (typeof nodeWithJsDocs.getJsDocs === "function") {
            const jsDocs = nodeWithJsDocs.getJsDocs() || [];
            return jsDocs.some((doc) => doc.getTags?.().some((tag) => tag.getTagName?.() === "deprecated"));
        }
        return false;
    }
    async extractFromGitHubSource(owner, repo, tag) {
        // Fallback: clone repo at tag and extract - more complex, skip for now
        logger_js_1.logger.debug({ owner, repo, tag }, "GitHub source extraction not yet implemented");
        return null;
    }
    async storeApiSurface(releaseId, vendorId, apiSurface) {
        await db_1.db.apiSurface.create({
            data: {
                releaseId,
                vendorId,
                version: apiSurface.version,
                symbols: apiSurface.symbols,
            },
        });
    }
    async diffAndDetectBreakingChanges(releaseId, vendorId, newSurface) {
        // Find the most recent previous release by releasedAt, not createdAt, to ensure semver-adjacent diff
        const currentRelease = await db_1.db.vendorRelease.findUnique({
            where: { id: releaseId },
            select: { releasedAt: true },
        });
        const previousRelease = await db_1.db.vendorRelease.findFirst({
            where: {
                vendorId,
                id: { not: releaseId },
                ...(currentRelease?.releasedAt ? { releasedAt: { lt: currentRelease.releasedAt } } : {}),
            },
            orderBy: { releasedAt: "desc" },
        });
        if (!previousRelease) {
            logger_js_1.logger.info({ vendorId, version: newSurface.version }, "First API surface for vendor; no diff possible");
            return;
        }
        const previousSurface = await db_1.db.apiSurface.findUnique({
            where: { releaseId: previousRelease.id },
        });
        if (!previousSurface) {
            logger_js_1.logger.info({ vendorId, version: newSurface.version, previousReleaseId: previousRelease.id }, "Previous release has no API surface; skipping diff");
            return;
        }
        const release = await db_1.db.vendorRelease.findUnique({
            where: { id: releaseId },
            select: { changelogText: true },
        });
        const changelogText = release?.changelogText || "";
        const oldSymbols = previousSurface.symbols || [];
        const diff = this.diffApiSurfaces(oldSymbols, newSurface.symbols);
        logger_js_1.logger.info({
            vendorId,
            version: newSurface.version,
            added: diff.added.length,
            removed: diff.removed.length,
            changed: diff.changed.length,
            deprecated: diff.deprecated.length
        }, "API surface diff complete");
        // Phase 6: classify each diff via BreakingChangeClassifier (heuristic + optional LLM)
        const bundles = [];
        for (const removed of diff.removed) {
            bundles.push({
                bundle: {
                    symbol: removed.name,
                    changeType: "removed",
                    oldSignature: removed.signature,
                    diff: `Removed: ${removed.name}${removed.signature ? ` (${removed.signature})` : ""}`,
                    changelogExcerpt: this.findRelevantChangelogExcerpt(changelogText, removed.name),
                },
                oldSignature: removed.signature ? { signature: removed.signature } : undefined,
            });
        }
        for (const changed of diff.changed) {
            const materialChanges = changed.changes.filter((change) => change !== "deprecation");
            if (materialChanges.length === 0)
                continue;
            // Determine primary change type: kind takes precedence over signature
            let changeType = "signature";
            if (materialChanges.includes("kind"))
                changeType = "kind";
            else if (materialChanges.includes("signature"))
                changeType = "signature";
            else
                changeType = "signature";
            const diffText = materialChanges.includes("signature")
                ? `Old: ${changed.old.signature}\nNew: ${changed.new.signature}`
                : `Kind: ${changed.old.kind} -> ${changed.new.kind}`;
            bundles.push({
                bundle: {
                    symbol: changed.new.name,
                    changeType,
                    oldSignature: changed.old.signature,
                    newSignature: changed.new.signature,
                    oldKind: changed.old.kind,
                    newKind: changed.new.kind,
                    diff: diffText,
                    changelogExcerpt: this.findRelevantChangelogExcerpt(changelogText, changed.new.name),
                },
                oldSignature: changed.old.signature ? { signature: changed.old.signature } : undefined,
                newSignature: changed.new.signature ? { signature: changed.new.signature } : undefined,
            });
        }
        for (const deprecated of diff.deprecated) {
            bundles.push({
                bundle: {
                    symbol: deprecated.name,
                    changeType: "deprecated",
                    oldSignature: deprecated.signature,
                    newSignature: deprecated.signature,
                    diff: `Deprecated: ${deprecated.name}`,
                    changelogExcerpt: this.findRelevantChangelogExcerpt(changelogText, deprecated.name),
                },
            });
        }
        for (const { bundle, oldSignature, newSignature } of bundles) {
            let result;
            try {
                // Use heuristic synchronously for determinism in tests; LLM async only if enabled
                result = breaking_change_classifier_js_1.BreakingChangeClassifier.shouldUseLLM()
                    // eslint-disable-next-line no-await-in-loop
                    ? await breaking_change_classifier_js_1.BreakingChangeClassifier.classify(bundle)
                    : breaking_change_classifier_js_1.BreakingChangeClassifier.classifyHeuristic(bundle);
            }
            catch (error) {
                logger_js_1.logger.warn({ error: error.message, symbol: bundle.symbol }, "Classifier failed; using fallback heuristic");
                result = breaking_change_classifier_js_1.BreakingChangeClassifier.classifyHeuristic(bundle);
            }
            // Skip storing non-breaking — not actionable; log for audit trail instead
            if (result.classification === "non-breaking") {
                logger_js_1.logger.info({ symbol: bundle.symbol, confidence: result.confidence }, "Skipping non-breaking change (no DB record)");
                continue;
            }
            const breakingChange = await this.createBreakingChangeCandidate(releaseId, {
                symbol: bundle.symbol,
                classification: result.classification,
                confidence: result.confidence,
                reason: result.reason,
                evidence: result.evidence,
                oldSignature,
                newSignature,
            });
            if (result.requiresHumanReview) {
                // Fire-and-forget human triage queue; don't block diff processing
                breaking_change_classifier_js_1.BreakingChangeClassifier.enqueueForHumanReview(breakingChange.id, result, bundle).catch((err) => {
                    logger_js_1.logger.warn({ error: err.message, symbol: bundle.symbol }, "Failed to enqueue for human review");
                });
            }
        }
    }
    findRelevantChangelogExcerpt(changelogText, symbolName) {
        if (!changelogText.trim())
            return "";
        const symbolParts = symbolName
            .split(".")
            .map((part) => part.toLowerCase())
            .filter((part) => part.length > 2);
        const lines = changelogText.split(/\r?\n/);
        const matchingLineIndex = lines.findIndex((line) => {
            const lower = line.toLowerCase();
            return symbolParts.some((part) => lower.includes(part));
        });
        if (matchingLineIndex !== -1) {
            const start = Math.max(0, matchingLineIndex - 2);
            const end = Math.min(lines.length, matchingLineIndex + 3);
            return lines.slice(start, end).join("\n").trim();
        }
        const breakingSection = this.extractChangelogSection(changelogText, /breaking|migration|deprecat/i);
        if (breakingSection)
            return breakingSection;
        return lines.slice(0, 8).join("\n").trim();
    }
    extractChangelogSection(changelogText, headingPattern) {
        const lines = changelogText.split(/\r?\n/);
        const start = lines.findIndex((line) => /^#{1,6}\s+/.test(line) && headingPattern.test(line));
        if (start === -1)
            return "";
        let end = lines.length;
        for (let i = start + 1; i < lines.length; i++) {
            if (/^#{1,6}\s+/.test(lines[i])) {
                end = i;
                break;
            }
        }
        return lines.slice(start, end).join("\n").trim();
    }
    diffApiSurfaces(oldSymbols, newSymbols) {
        const oldMap = new Map(oldSymbols.map((s) => [s.name, s]));
        const newMap = new Map(newSymbols.map((s) => [s.name, s]));
        const added = [];
        const removed = [];
        const changed = [];
        const deprecated = [];
        for (const [name, newSymbol] of newMap) {
            const oldSymbol = oldMap.get(name);
            if (!oldSymbol) {
                added.push(newSymbol);
            }
            else {
                const changes = [];
                if (oldSymbol.kind !== newSymbol.kind)
                    changes.push("kind");
                if (oldSymbol.signature !== newSymbol.signature)
                    changes.push("signature");
                if (oldSymbol.deprecated !== newSymbol.deprecated) {
                    if (newSymbol.deprecated)
                        deprecated.push(newSymbol);
                    changes.push("deprecation");
                }
                if (changes.length > 0) {
                    changed.push({ old: oldSymbol, new: newSymbol, changes });
                }
            }
        }
        for (const [name, oldSymbol] of oldMap) {
            if (!newMap.has(name)) {
                removed.push(oldSymbol);
            }
        }
        return { added, removed, changed, deprecated };
    }
    async createBreakingChangeCandidate(releaseId, data) {
        return db_1.db.breakingChange.create({
            data: {
                releaseId,
                symbol: data.symbol,
                classification: data.classification,
                confidence: data.confidence,
                reason: data.reason,
                evidence: data.evidence,
                oldSignature: data.oldSignature,
                newSignature: data.newSignature,
            },
        });
    }
}
exports.ReleaseWatcher = ReleaseWatcher;
