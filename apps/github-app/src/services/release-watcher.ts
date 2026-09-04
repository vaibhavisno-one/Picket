import { db } from "@picket/db";
import { logger } from "../utils/logger.js";
import { BreakingChangeClassifier, type EvidenceBundle } from "./breaking-change-classifier.js";
import { Octokit } from "@octokit/rest";
import * as tar from "tar";
import * as fs from "fs";
import * as path from "path";
import * as os from "os";
import { execSync } from "child_process";
import { Project, SyntaxKind, Node, SourceFile, ClassDeclaration, InterfaceDeclaration, TypeAliasDeclaration, FunctionDeclaration, MethodDeclaration, PropertyDeclaration, PropertySignature, EnumDeclaration, VariableStatement, ModuleDeclaration } from "ts-morph";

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
  changed: Array<{ old: ApiSymbol; new: ApiSymbol; changes: string[] }>;
  deprecated: ApiSymbol[];
}

export class ReleaseWatcher {
  private octokit: Octokit;

  constructor(octokit?: Octokit) {
    this.octokit = octokit || new Octokit({ auth: process.env.GITHUB_TOKEN });
  }

  async checkForNewReleases(): Promise<void> {
    const log = logger.child({ service: "release-watcher" });
    const vendors = await db.vendor.findMany();

    for (const vendor of vendors) {
      try {
        log.info({ vendor: vendor.name }, "Checking for new releases");
        await this.checkVendorReleases(vendor);
      } catch (error) {
        log.error({ error, vendor: vendor.name }, "Failed to check vendor releases");
      }
    }
  }

  private async checkVendorReleases(vendor: any): Promise<void> {
    const releaseSources = vendor.releaseSources as {
      github?: { owner: string; repo: string };
      npm?: { packageName: string };
      pypi?: { packageName: string };
    };

    const latestRelease = await db.vendorRelease.findFirst({
      where: { vendorId: vendor.id },
      orderBy: { releasedAt: "desc" },
    });

    const newReleases: ReleaseInfo[] = [];

    if (releaseSources.github) {
      const githubReleases = await this.fetchGitHubReleases(
        releaseSources.github.owner,
        releaseSources.github.repo,
        latestRelease?.releasedAt
      );
      newReleases.push(...githubReleases);
    }

    if (releaseSources.npm) {
      const npmReleases = await this.fetchNpmReleases(
        releaseSources.npm.packageName,
        latestRelease?.releasedAt
      );
      newReleases.push(...npmReleases);
    }

    if (releaseSources.pypi) {
      const pypiReleases = await this.fetchPyPIReleases(
        releaseSources.pypi.packageName,
        latestRelease?.releasedAt
      );
      newReleases.push(...pypiReleases);
    }

    newReleases.sort((a, b) => a.releasedAt.getTime() - b.releasedAt.getTime());

    for (const release of newReleases) {
      await this.processRelease(vendor.id, release);
    }
  }

  private async fetchGitHubReleases(
    owner: string,
    repo: string,
    since?: Date | null
  ): Promise<ReleaseInfo[]> {
    const releases: ReleaseInfo[] = [];

    try {
      const response = await this.octokit.rest.repos.listReleases({
        owner,
        repo,
        per_page: 20,
      });

      for (const release of response.data) {
        if (release.draft || release.prerelease) continue;

        const releasedAt = new Date(release.published_at || release.created_at);
        if (since && releasedAt <= since) continue;

        releases.push({
          version: release.tag_name.replace(/^v/, ""),
          tagName: release.tag_name,
          releasedAt,
          changelogText: release.body || undefined,
          rawData: release,
        });
      }
    } catch (error: any) {
      logger.warn({ error: error.message, owner, repo }, "Failed to fetch GitHub releases");
    }

    return releases;
  }

  private async fetchNpmReleases(packageName: string, since?: Date | null): Promise<ReleaseInfo[]> {
    const releases: ReleaseInfo[] = [];

    try {
      const response = await fetch(`https://registry.npmjs.org/${packageName}`);
      if (!response.ok) throw new Error(`npm registry returned ${response.status}`);

      const data = await response.json() as { versions?: Record<string, any>; time?: Record<string, string> };
      const versions = data.versions || {};
      const times = data.time || {};

      for (const [version, versionData] of Object.entries(versions)) {
        const timeString = times[version] || versionData.time?.modified || versionData.time?.created;
        const releasedAt = timeString ? new Date(timeString) : new Date();
        if (isNaN(releasedAt.getTime())) {
          logger.warn({ version, timeString }, "Invalid npm release date, using current time");
          continue;
        }
        if (since && releasedAt <= since) continue;

        releases.push({
          version,
          releasedAt,
          changelogText: versionData.changelog || versionData.description,
          rawData: versionData,
        });
      }
    } catch (error: any) {
      logger.warn({ error: error.message, packageName }, "Failed to fetch npm releases");
    }

    return releases;
  }

  private async fetchPyPIReleases(packageName: string, since?: Date | null): Promise<ReleaseInfo[]> {
    const releases: ReleaseInfo[] = [];

    try {
      const response = await fetch(`https://pypi.org/pypi/${packageName}/json`);
      if (!response.ok) throw new Error(`PyPI returned ${response.status}`);

      const data = await response.json() as { releases?: Record<string, any[]> };
      const releasesData = data.releases || {};

      for (const [version, files] of Object.entries(releasesData)) {
        const fileArray = files as any[];
        if (!fileArray.length) continue;

        const uploadedAt = new Date(fileArray[0].upload_time_iso_8601 || fileArray[0].upload_time);
        if (since && uploadedAt <= since) continue;

        releases.push({
          version,
          releasedAt: uploadedAt,
          rawData: { files: fileArray },
        });
      }
    } catch (error: any) {
      logger.warn({ error: error.message, packageName }, "Failed to fetch PyPI releases");
    }

    return releases;
  }

  private async processRelease(vendorId: string, release: ReleaseInfo): Promise<void> {
    const log = logger.child({ vendorId, version: release.version });

    const existing = await db.vendorRelease.findUnique({
      where: { vendorId_version: { vendorId, version: release.version } },
    });

    if (existing) {
      log.debug("Release already processed");
      return;
    }

    const vendorRelease = await db.vendorRelease.create({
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

  private async extractApiSurface(vendorId: string, release: ReleaseInfo): Promise<ApiSurface | null> {
    const vendor = await db.vendor.findUnique({ where: { id: vendorId } });
    if (!vendor) return null;

    const releaseSources = vendor.releaseSources as { 
      npm?: { packageName: string }; 
      github?: { owner: string; repo: string };
      pypi?: { packageName: string };
    };

    if (releaseSources.npm) {
      const tarballUrl = await this.getNpmTarballUrl(
        releaseSources.npm.packageName,
        release.version,
        release.rawData
      );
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

  private async getNpmTarballUrl(packageName: string, version: string, versionData?: any): Promise<string> {
    if (versionData?.dist?.tarball) {
      return versionData.dist.tarball;
    }

    const response = await fetch(`https://registry.npmjs.org/${encodeURIComponent(packageName)}`);
    if (!response.ok) {
      throw new Error(`npm registry returned ${response.status}`);
    }

    const data = await response.json() as { versions?: Record<string, any> };
    const tarballUrl = data.versions?.[version]?.dist?.tarball;
    if (!tarballUrl) {
      throw new Error(`No npm tarball found for ${packageName}@${version}`);
    }

    return tarballUrl;
  }

  private async extractFromNpmTarball(packageName: string, version: string, tarballUrl?: string): Promise<ApiSurface | null> {
    const log = logger.child({ packageName, version, method: "npm-tarball" });
    const tempDir = path.join(os.tmpdir(), `picket_${packageName.replace("/", "_")}_${version}_${Date.now()}`);

    try {
      log.debug("Downloading npm tarball");
      const resolvedTarballUrl = tarballUrl || await this.getNpmTarballUrl(packageName, version);
      const response = await fetch(resolvedTarballUrl);
      if (!response.ok) throw new Error(`Failed to download tarball: ${response.status}`);

      const buffer = Buffer.from(await response.arrayBuffer());
      fs.mkdirSync(tempDir, { recursive: true });
      const tarballPath = path.join(tempDir, "package.tgz");
      fs.writeFileSync(tarballPath, buffer);

      await tar.x({ file: tarballPath, cwd: tempDir });

      const packageDir = path.join(tempDir, "package");
      return this.extractTypeScriptApiSurface(packageDir, version);
    } catch (error: any) {
      log.error({ error: error.message }, "Failed to extract API surface from npm tarball");
      return null;
    } finally {
      if (fs.existsSync(tempDir)) fs.rmSync(tempDir, { recursive: true, force: true });
    }
  }

  private async extractFromPyPIPackage(packageName: string, version: string): Promise<ApiSurface | null> {
    const log = logger.child({ packageName, version, method: "pypi-package" });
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
        execSync(cmd, { 
          timeout: 120000, // 2 minutes
          stdio: ["ignore", "pipe", "pipe"],
        });
      } catch (execError: any) {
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
      const symbols: ApiSymbol[] = apiData.map((s: any) => ({
        name: s.name,
        kind: s.kind,
        signature: s.signature,
        deprecated: s.deprecated || false,
        parent: s.parent,
      }));

      log.info({ symbolCount: symbols.length }, "Extracted Python API surface");
      return { version, symbols };
    } catch (error: any) {
      log.error({ error: error.message }, "Failed to extract Python API surface");
      return null;
    } finally {
      if (fs.existsSync(tempDir)) fs.rmSync(tempDir, { recursive: true, force: true });
    }
  }

  private extractTypeScriptApiSurface(packageDir: string, version: string): ApiSurface | null {
    const log = logger.child({ packageDir, version, method: "ts-morph" });

    try {
      // npm tarballs don't always ship tsconfig.json — scan .d.ts files directly
      const tsConfigPath = path.join(packageDir, "tsconfig.json");
      const project = fs.existsSync(tsConfigPath)
        ? new Project({ tsConfigFilePath: tsConfigPath })
        : new Project({ compilerOptions: { allowJs: false } });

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

      const symbols: ApiSymbol[] = [];

      for (const sourceFile of sourceFiles) {
        this.extractSymbolsFromSourceFile(sourceFile, symbols, "");
      }

      log.info({ symbolCount: symbols.length }, "Extracted TypeScript API surface");
      return { version, symbols };
    } catch (error: any) {
      log.error({ error: error.message }, "Failed to parse TypeScript declarations");
      return null;
    }
  }

  /** Recursively collect all .d.ts files under a directory (excluding node_modules) */
  private findDtsFiles(dir: string): string[] {
    const results: string[] = [];
    if (!fs.existsSync(dir)) return results;
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (entry.name === "node_modules" || entry.name.startsWith(".")) continue;
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        results.push(...this.findDtsFiles(full));
      } else if (entry.isFile() && entry.name.endsWith(".d.ts") && !entry.name.endsWith(".test.d.ts")) {
        results.push(full);
      }
    }
    return results;
  }

  private extractSymbolsFromSourceFile(sourceFile: SourceFile, symbols: ApiSymbol[], parentPath: string): void {
    for (const statement of sourceFile.getStatements()) {
      this.extractSymbolsFromNode(statement, symbols, parentPath);
    }
  }

  private extractSymbolsFromNode(node: Node, symbols: ApiSymbol[], parentPath: string): void {
    const kind = node.getKind();

    if (kind === SyntaxKind.ClassDeclaration) {
      const cls = node.asKind(SyntaxKind.ClassDeclaration);
      if (cls) this.handleClass(cls, symbols, parentPath);
    } else if (kind === SyntaxKind.InterfaceDeclaration) {
      const iface = node.asKind(SyntaxKind.InterfaceDeclaration);
      if (iface) this.handleInterface(iface, symbols, parentPath);
    } else if (kind === SyntaxKind.TypeAliasDeclaration) {
      const alias = node.asKind(SyntaxKind.TypeAliasDeclaration);
      if (alias) this.handleTypeAlias(alias, symbols, parentPath);
    } else if (kind === SyntaxKind.FunctionDeclaration) {
      const fn = node.asKind(SyntaxKind.FunctionDeclaration);
      if (fn) this.handleFunction(fn, symbols, parentPath);
    } else if (kind === SyntaxKind.MethodDeclaration) {
      const method = node.asKind(SyntaxKind.MethodDeclaration);
      if (method) this.handleMethod(method, symbols, parentPath);
    } else if (kind === SyntaxKind.PropertyDeclaration || kind === SyntaxKind.PropertySignature) {
      const prop = node.asKind(SyntaxKind.PropertyDeclaration) || node.asKind(SyntaxKind.PropertySignature);
      if (prop) this.handleProperty(prop, symbols, parentPath);
    } else if (kind === SyntaxKind.EnumDeclaration) {
      const enm = node.asKind(SyntaxKind.EnumDeclaration);
      if (enm) this.handleEnum(enm, symbols, parentPath);
    } else if (kind === SyntaxKind.VariableStatement) {
      const varStmt = node.asKind(SyntaxKind.VariableStatement);
      if (varStmt) this.handleVariableStatement(varStmt, symbols, parentPath);
    } else if (kind === SyntaxKind.ModuleDeclaration) {
      const moduleDecl = node.asKind(SyntaxKind.ModuleDeclaration);
      if (moduleDecl) this.handleModule(moduleDecl, symbols, parentPath);
    }
  }

  private handleClass(cls: ClassDeclaration, symbols: ApiSymbol[], parentPath: string): void {
    const name = cls.getName();
    if (!name) return;
    const fullPath = parentPath ? `${parentPath}.${name}` : name;
    symbols.push({ name: fullPath, kind: "class", deprecated: this.hasDeprecatedTag(cls) });
    for (const member of cls.getMembers()) {
      this.extractSymbolsFromNode(member, symbols, fullPath);
    }
  }

  private handleInterface(iface: InterfaceDeclaration, symbols: ApiSymbol[], parentPath: string): void {
    const name = iface.getName();
    if (!name) return;
    const fullPath = parentPath ? `${parentPath}.${name}` : name;
    symbols.push({ name: fullPath, kind: "interface", deprecated: this.hasDeprecatedTag(iface) });
    for (const member of iface.getMembers()) {
      this.extractSymbolsFromNode(member, symbols, fullPath);
    }
  }

  private handleTypeAlias(alias: TypeAliasDeclaration, symbols: ApiSymbol[], parentPath: string): void {
    const name = alias.getName();
    if (!name) return;
    const fullPath = parentPath ? `${parentPath}.${name}` : name;
    symbols.push({ name: fullPath, kind: "type", signature: alias.getType().getText(), deprecated: this.hasDeprecatedTag(alias) });
  }

  private handleFunction(fn: FunctionDeclaration, symbols: ApiSymbol[], parentPath: string): void {
    const name = fn.getName();
    if (!name) return;
    const fullPath = parentPath ? `${parentPath}.${name}` : name;
    symbols.push({ name: fullPath, kind: "function", signature: fn.getSignature()?.getDeclaration()?.getText(), deprecated: this.hasDeprecatedTag(fn) });
  }

  private handleMethod(method: MethodDeclaration, symbols: ApiSymbol[], parentPath: string): void {
    const name = method.getName();
    if (!name) return;
    const fullPath = parentPath ? `${parentPath}.${name}` : name;
    symbols.push({ name: fullPath, kind: "method", signature: method.getSignature()?.getDeclaration()?.getText(), deprecated: this.hasDeprecatedTag(method) });
  }

  private handleProperty(prop: PropertyDeclaration | PropertySignature, symbols: ApiSymbol[], parentPath: string): void {
    const name = prop.getName();
    if (!name) return;
    const fullPath = parentPath ? `${parentPath}.${name}` : name;
    symbols.push({ name: fullPath, kind: "property", signature: prop.getType().getText(), deprecated: this.hasDeprecatedTag(prop) });
  }

  private handleEnum(enm: EnumDeclaration, symbols: ApiSymbol[], parentPath: string): void {
    const name = enm.getName();
    if (!name) return;
    const fullPath = parentPath ? `${parentPath}.${name}` : name;
    symbols.push({ name: fullPath, kind: "enum", deprecated: this.hasDeprecatedTag(enm) });
    for (const member of enm.getMembers()) {
      const memberName = member.getName();
      if (memberName) {
        symbols.push({ name: `${fullPath}.${memberName}`, kind: "variable", deprecated: this.hasDeprecatedTag(member) });
      }
    }
  }

  private handleVariableStatement(varStmt: VariableStatement, symbols: ApiSymbol[], parentPath: string): void {
    for (const decl of varStmt.getDeclarations()) {
      const name = decl.getName();
      if (!name) continue;
      const fullPath = parentPath ? `${parentPath}.${name}` : name;
      symbols.push({ name: fullPath, kind: "variable", signature: decl.getType().getText(), deprecated: this.hasDeprecatedTag(decl) });
    }
  }

  private handleModule(moduleDecl: ModuleDeclaration, symbols: ApiSymbol[], parentPath: string): void {
    const name = moduleDecl.getName();
    if (!name) return;
    const fullPath = parentPath ? `${parentPath}.${name}` : name;
    symbols.push({ name: fullPath, kind: "class" });
    for (const statement of moduleDecl.getStatements()) {
      this.extractSymbolsFromNode(statement, symbols, fullPath);
    }
  }

  private hasDeprecatedTag(node: Node): boolean {
    const nodeWithJsDocs = node as unknown as { getJsDocs?: () => any[] };
    if (typeof nodeWithJsDocs.getJsDocs === "function") {
      const jsDocs = nodeWithJsDocs.getJsDocs() || [];
      return jsDocs.some((doc: any) => doc.getTags?.().some((tag: any) => tag.getTagName?.() === "deprecated"));
    }
    return false;
  }

  private async extractFromGitHubSource(owner: string, repo: string, tag: string): Promise<ApiSurface | null> {
    // Fallback: clone repo at tag and extract - more complex, skip for now
    logger.debug({ owner, repo, tag }, "GitHub source extraction not yet implemented");
    return null;
  }

  private async storeApiSurface(releaseId: string, vendorId: string, apiSurface: ApiSurface): Promise<void> {
    await db.apiSurface.create({
      data: {
        releaseId,
        vendorId,
        version: apiSurface.version,
        symbols: apiSurface.symbols as any,
      },
    });
  }

  private async diffAndDetectBreakingChanges(releaseId: string, vendorId: string, newSurface: ApiSurface): Promise<void> {
    // Find the most recent previous release by releasedAt, not createdAt, to ensure semver-adjacent diff
    const currentRelease = await db.vendorRelease.findUnique({
      where: { id: releaseId },
      select: { releasedAt: true },
    });

    const previousRelease = await db.vendorRelease.findFirst({
      where: {
        vendorId,
        id: { not: releaseId },
        ...(currentRelease?.releasedAt ? { releasedAt: { lt: currentRelease.releasedAt } } : {}),
      },
      orderBy: { releasedAt: "desc" },
    });

    if (!previousRelease) {
      logger.info({ vendorId, version: newSurface.version }, "First API surface for vendor; no diff possible");
      return;
    }

    const previousSurface = await db.apiSurface.findUnique({
      where: { releaseId: previousRelease.id },
    });

    if (!previousSurface) {
      logger.info({ vendorId, version: newSurface.version, previousReleaseId: previousRelease.id }, "Previous release has no API surface; skipping diff");
      return;
    }

    const release = await db.vendorRelease.findUnique({
      where: { id: releaseId },
      select: { changelogText: true },
    });
    const changelogText = release?.changelogText || "";
    const oldSymbols = (previousSurface.symbols as unknown as ApiSymbol[]) || [];
    const diff = this.diffApiSurfaces(oldSymbols, newSurface.symbols);

    logger.info({ 
      vendorId, 
      version: newSurface.version,
      added: diff.added.length,
      removed: diff.removed.length,
      changed: diff.changed.length,
      deprecated: diff.deprecated.length
    }, "API surface diff complete");

    // Phase 6: classify each diff via BreakingChangeClassifier (heuristic + optional LLM)
    const bundles: Array<{ bundle: EvidenceBundle; oldSignature?: Record<string, unknown>; newSignature?: Record<string, unknown> }> = [];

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
      if (materialChanges.length === 0) continue;

      // Determine primary change type: kind takes precedence over signature
      let changeType: EvidenceBundle["changeType"] = "signature";
      if (materialChanges.includes("kind")) changeType = "kind";
      else if (materialChanges.includes("signature")) changeType = "signature";
      else changeType = "signature";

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
        result = BreakingChangeClassifier.shouldUseLLM()
          ? await BreakingChangeClassifier.classify(bundle)
          : BreakingChangeClassifier.classifyHeuristic(bundle);
      } catch (error: any) {
        logger.warn({ error: error.message, symbol: bundle.symbol }, "Classifier failed; using fallback heuristic");
        result = BreakingChangeClassifier.classifyHeuristic(bundle);
      }

      // Skip storing non-breaking — not actionable; log for audit trail instead
      if (result.classification === "non-breaking") {
        logger.info({ symbol: bundle.symbol, confidence: result.confidence }, "Skipping non-breaking change (no DB record)");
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
        BreakingChangeClassifier.enqueueForHumanReview(breakingChange.id, result, bundle).catch((err) => {
          logger.warn({ error: err.message, symbol: bundle.symbol }, "Failed to enqueue for human review");
        });
      }

      // Phase 9: fan-out to affected repos — generate fix + deliver (Issue or PR with idempotency + auto-downgrade)
      // Fire-and-forget so cron doesn't block on fix generation
      this.fanOutBreakingChangeToAffectedRepos(
        breakingChange.id,
        vendorId,
        bundle.symbol,
        newSurface.version,
        oldSignature,
        newSignature,
        result.reason,
        result.evidence
      ).catch((err: any) => {
        logger.warn({ error: err.message, symbol: bundle.symbol, breakingChangeId: breakingChange.id }, "Failed to fan-out breaking change to repos");
      });
    }
  }

  /**
   * Phase 9: For a newly detected BreakingChange, find all repos using this vendor
   * that have code_locations matching the symbol, then generate a fix and deliver
   * via DeliveryEngine (notify-only default, auto-pr if repo opts in, with validator downgrade).
   * Idempotent at both DB (delivery dedup) and GitHub (Issue/PR title/branch) levels.
   */
  private async fanOutBreakingChangeToAffectedRepos(
    breakingChangeId: string,
    vendorId: string,
    symbol: string,
    version: string,
    oldSignature?: Record<string, unknown>,
    newSignature?: Record<string, unknown>,
    reason?: string,
    evidence?: { diff: string; changelogExcerpt: string }
  ): Promise<void> {
    const log = logger.child({ breakingChangeId, symbol, version });
    // Find vendor name for branch/title generation
    let vendorName = "unknown";
    try {
      const vendor = await (db as any).vendor?.findUnique?.({ where: { id: vendorId } });
      if (vendor) vendorName = vendor.name;
    } catch {}

    let reposUsingVendor: any[] = [];
    try {
      reposUsingVendor = (await (db as any).repositoryVendor?.findMany?.({
        where: { vendorId },
        include: { repository: true },
      })) ?? [];
    } catch {
      reposUsingVendor = [];
    }

    if (reposUsingVendor.length === 0) {
      log.debug("No repos use this vendor — skipping fan-out");
      return;
    }

    log.info({ repoCount: reposUsingVendor.length }, "Fan-out breaking change to affected repos");

    for (const rv of reposUsingVendor) {
      const repo = rv.repository;
      try {
        let locs: any[] = [];
        try {
          locs = (await (db as any).codeLocation?.findMany?.({
            where: { repositoryId: repo.id, vendorId, symbolPath: symbol },
          })) ?? [];
        } catch {
          locs = [];
        }
        if (locs.length === 0) {
          log.debug({ repository: repo.fullName }, "No matching code_locations for symbol — skipping");
          continue;
        }

        log.info({ repository: repo.fullName, locCount: locs.length }, "Generating fix for affected repo");

        // Lazy imports to avoid circular deps
        const { FixGenerator } = await import("./fix-generator.js");

        const codeLocations = locs.map((cl: any) => ({
          filePath: cl.filePath,
          symbolPath: cl.symbolPath,
          startLine: cl.startLine,
          endLine: cl.endLine,
          surroundingContext: cl.surroundingContext ?? "",
          callSignature: (cl.callSignature as Record<string, unknown>) ?? {},
        }));

        const fileContents = new Map<string, string>();
        for (const cl of locs) {
          if (!fileContents.has(cl.filePath)) fileContents.set(cl.filePath, (cl as any).surroundingContext ?? "");
        }

        // Resolve octokit for GitHub delivery (best-effort: use GITHUB_TOKEN if available)
        let octokit: any = undefined;
        if (process.env.GITHUB_TOKEN) {
          try {
            const { Octokit } = await import("@octokit/rest");
            octokit = new Octokit({ auth: process.env.GITHUB_TOKEN });
          } catch {}
        }

        // Generate, validate, and deliver with Phase 9 idempotency + downgrade
        const breakingChangeDetail = {
          id: breakingChangeId,
          symbol,
          oldSignature: oldSignature ?? null,
          newSignature: newSignature ?? null,
          description: reason,
          reason,
          evidence,
          vendor: vendorName,
          version,
        };

        if (octokit) {
          // When octokit available, we need to create fix then deliver via GitHub Issue/PR
          const { PatchValidator } = await import("./patch-validator.js");
          const { DeliveryEngine } = await import("./delivery-engine.js");

          const genResult = await FixGenerator.generate(
            {
              breakingChange: breakingChangeDetail as any,
              repository: { id: repo.id, fullName: repo.fullName, defaultBranch: repo.defaultBranch },
              codeLocations: codeLocations as any,
              fileContents,
              vendorName,
            },
            { useLLM: false }
          );

          // Persist fix
          const createdFix = await db.proposedFix.create({
            data: {
              breakingChangeId,
              repositoryId: repo.id,
              patch: genResult.patches as any,
              explanation: genResult.explanation,
              status: "pending" as any,
            },
          });

          const validation = await PatchValidator.validateAndStore(
            createdFix.id,
            {
              breakingChange: breakingChangeDetail as any,
              patches: genResult.patches,
              fileContents,
              repository: { id: repo.id, fullName: repo.fullName, defaultBranch: repo.defaultBranch, mode: repo.mode, autoPrEnabled: repo.autoPrEnabled },
              codeLocations: codeLocations as any,
            },
            { useLLM: false }
          );

          await DeliveryEngine.createDelivery(
            createdFix.id,
            repo.id,
            { passed: validation.passed, issues: validation.issues },
            undefined,
            {
              octokit,
              vendorName,
              version,
              breakingChange: breakingChangeDetail as any,
              codeLocations: codeLocations as any,
            }
          );

          log.info({ repository: repo.fullName, fixId: createdFix.id, delivered: true, mode: validation.passed ? repo.mode : "notify-only" }, "Fan-out delivery complete (GitHub)");
        } else {
          // No octokit — DB-only (marks pending, will be delivered when token available via deliver-pending)
          await FixGenerator.generateAndStore(
            {
              breakingChange: breakingChangeDetail as any,
              breakingChangeId,
              repository: { id: repo.id, fullName: repo.fullName, defaultBranch: repo.defaultBranch },
              codeLocations: codeLocations as any,
              fileContents,
              vendorName,
            },
            { validate: true }
          );

          // Also create a pending Delivery (fixGenerator already created one via generateStoreValidateAndDeliver's internal DeliveryEngine without octokit -> pending)
          // So nothing more needed; if that internal path didn't create delivery (when validate false etc), we ensure pending exists
          // We'll let FixGenerator's internal Delivery handle it
          log.info({ repository: repo.fullName }, "Fan-out fix stored (pending delivery — no GitHub token)");
        }
      } catch (err: any) {
        log.error({ error: err.message, repository: rv.repository.fullName }, "Failed to generate/deliver fix for repo");
      }
    }
  }

  private findRelevantChangelogExcerpt(changelogText: string, symbolName: string): string {
    if (!changelogText.trim()) return "";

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
    if (breakingSection) return breakingSection;

    return lines.slice(0, 8).join("\n").trim();
  }

  private extractChangelogSection(changelogText: string, headingPattern: RegExp): string {
    const lines = changelogText.split(/\r?\n/);
    const start = lines.findIndex((line) => /^#{1,6}\s+/.test(line) && headingPattern.test(line));
    if (start === -1) return "";

    let end = lines.length;
    for (let i = start + 1; i < lines.length; i++) {
      if (/^#{1,6}\s+/.test(lines[i])) {
        end = i;
        break;
      }
    }

    return lines.slice(start, end).join("\n").trim();
  }

  private diffApiSurfaces(oldSymbols: ApiSymbol[], newSymbols: ApiSymbol[]): DiffResult {
    const oldMap = new Map(oldSymbols.map((s) => [s.name, s]));
    const newMap = new Map(newSymbols.map((s) => [s.name, s]));

    const added: ApiSymbol[] = [];
    const removed: ApiSymbol[] = [];
    const changed: Array<{ old: ApiSymbol; new: ApiSymbol; changes: string[] }> = [];
    const deprecated: ApiSymbol[] = [];

    for (const [name, newSymbol] of newMap) {
      const oldSymbol = oldMap.get(name);
      if (!oldSymbol) {
        added.push(newSymbol);
      } else {
        const changes: string[] = [];
        if (oldSymbol.kind !== newSymbol.kind) changes.push("kind");
        if (oldSymbol.signature !== newSymbol.signature) changes.push("signature");
        if (oldSymbol.deprecated !== newSymbol.deprecated) {
          if (newSymbol.deprecated) deprecated.push(newSymbol);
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

  private async createBreakingChangeCandidate(releaseId: string, data: {
    symbol: string;
    classification: "breaking" | "non-breaking" | "unsure";
    confidence: number;
    reason: string;
    evidence: { diff: string; changelogExcerpt: string };
    oldSignature?: Record<string, unknown>;
    newSignature?: Record<string, unknown>;
  }): Promise<any> {
    return db.breakingChange.create({
      data: {
        releaseId,
        symbol: data.symbol,
        classification: data.classification,
        confidence: data.confidence,
        reason: data.reason,
        evidence: data.evidence as any,
        oldSignature: data.oldSignature as any,
        newSignature: data.newSignature as any,
      },
    });
  }
}
