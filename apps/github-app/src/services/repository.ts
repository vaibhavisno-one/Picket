import { Context } from "probot";
import { logger } from "../utils/logger.js";
import { db } from "@picket/db";
import { DependencyDetector } from "./dependency-detector.js";
import { CodeLocationTracker } from "./code-location-tracker.js";
import * as os from "os";
import * as fs from "fs";
import * as path from "path";

type WebhookRepository = {
  id: number | string;
  name: string;
  full_name: string;
  private: boolean;
  default_branch?: string | null;
  language?: string | null;
};

type WebhookInstallation = {
  id: number | string;
  account: {
    id: number | string;
    login: string;
    type: string;
  };
  target_type: string;
  permissions: unknown;
  events: string[];
  suspended_at?: string | number | null;
  created_at: string | number;
  updated_at: string | number;
};

function toInstallationId(id: number | string): string {
  return String(id);
}

function toRepoId(id: number | string): string {
  return String(id);
}

export class RepositoryService {
  async syncInstallationRepositories(context: Context<"installation.created">, installationId: string): Promise<WebhookRepository[]> {
    const { installation, repositories = [] } = context.payload;
    const githubInstallationId = toInstallationId(installation.id);
    const repositoriesToStore = await this.listInstallationRepositories(context, repositories);

    const log = logger.child({
      installation_id: githubInstallationId,
      db_installation_id: installationId,
      count: repositoriesToStore.length,
    });

    for (const repo of repositoriesToStore) {
      await this.upsertRepository(installationId, repo);
    }

    log.info("Installation repositories synced");
    return repositoriesToStore;
  }

  async handleRepositoriesAdded(context: Context<"installation_repositories.added">) {
    const { installation, repositories_added } = context.payload;
    const githubInstallationId = toInstallationId(installation.id);
    const installationRecord = await this.ensureInstallationRecord(installation);

    const log = logger.child({
      installation_id: githubInstallationId,
      db_installation_id: installationRecord.id,
      count: repositories_added.length,
    });

    for (const repo of repositories_added) {
      const hydratedRepo = await this.hydrateRepository(context, repo);
      await this.upsertRepository(installationRecord.id, hydratedRepo);
    }

    log.info("Repositories added and stored");
  }

  async handleRepositoriesRemoved(context: Context<"installation_repositories.removed">): Promise<boolean> {
    const { installation, repositories_removed } = context.payload;
    const githubInstallationId = toInstallationId(installation.id);
    const installationRecord = await this.getInstallationRecord(githubInstallationId);

    if (!installationRecord) {
      logger.warn({ installation_id: githubInstallationId }, "Installation not found for repository remove event");
      return false;
    }

    const log = logger.child({
      installation_id: githubInstallationId,
      db_installation_id: installationRecord.id,
      count: repositories_removed.length,
    });

    for (const repo of repositories_removed) {
      await db.repository.deleteMany({
        where: {
          installationId: installationRecord.id,
          githubRepoId: toRepoId(repo.id),
        },
      });
    }

    log.info("Repositories removed from database");
    return true;
  }

  async handlePush(context: Context<"push">) {
    const { repository, installation } = context.payload;

    if (!installation) {
      logger.warn({ repository: repository.full_name }, "Push event without installation");
      return;
    }

    const githubInstallationId = String(installation.id);
    const installationRecord = await this.getInstallationRecord(githubInstallationId);
    if (!installationRecord) {
      logger.warn({ repository: repository.full_name }, "Installation not found in database for push event");
      return;
    }

    const dbRepo = await db.repository.findUnique({
      where: {
        installationId_githubRepoId: {
          installationId: installationRecord.id,
          githubRepoId: String(repository.id),
        },
      },
    });

    if (!dbRepo) {
      logger.warn({ repository: repository.full_name }, "Repository not found in database for push event");
      return;
    }

    const log = logger.child({
      event: "push",
      repository: repository.full_name,
      branch: dbRepo.defaultBranch,
    });

    const [owner, name] = repository.full_name.split("/");
    const beforeSha = context.payload.before;
    const afterSha = context.payload.after;

    const isNewBranch = beforeSha === "0000000000000000000000000000000000000000";
    let addedFiles: string[] = [];
    let modifiedFiles: string[] = [];
    let removedFiles: string[] = [];

    if (!isNewBranch) {
      try {
        const compare = await context.octokit.repos.compareCommits({
          owner,
          repo: name,
          base: beforeSha,
          head: afterSha,
        });

        if (compare.data.files) {
          for (const file of compare.data.files) {
            if (file.status === "removed") {
              removedFiles.push(file.filename);
            } else if (file.status === "added") {
              addedFiles.push(file.filename);
            } else if (file.status === "modified" || file.status === "renamed") {
              modifiedFiles.push(file.filename);
              if (file.status === "renamed" && file.previous_filename) {
                removedFiles.push(file.previous_filename);
              }
            }
          }
        }
      } catch (err: any) {
        log.warn({ err: err.message }, "Failed to compare commits, falling back to commits array");
        for (const commit of context.payload.commits || []) {
          for (const file of commit.added || []) addedFiles.push(file);
          for (const file of commit.modified || []) modifiedFiles.push(file);
          for (const file of commit.removed || []) removedFiles.push(file);
        }
      }
    } else {
      for (const commit of context.payload.commits || []) {
        for (const file of commit.added || []) addedFiles.push(file);
        for (const file of commit.modified || []) modifiedFiles.push(file);
      }
    }

    addedFiles = Array.from(new Set(addedFiles));
    modifiedFiles = Array.from(new Set(modifiedFiles));
    removedFiles = Array.from(new Set(removedFiles));

    const manifestFilenames = new Set([
      "package.json",
      "package-lock.json",
      "pnpm-lock.yaml",
      "yarn.lock",
      "requirements.txt",
      "pyproject.toml",
      "poetry.lock",
    ]);

    const hasManifestChange = [...addedFiles, ...modifiedFiles].some((file) => {
      const filename = file.split("/").pop() || "";
      return manifestFilenames.has(filename);
    });

    const detector = new DependencyDetector(context.octokit as any);

    if (hasManifestChange) {
      log.info("Manifest change detected. Triggering full scan and dependency update");
      await detector.detectAndStore(dbRepo.id, installationRecord.id, owner, name, dbRepo.defaultBranch);
      return;
    }

    const isSourceFile = (filePath: string) => {
      const segments = filePath.split("/");
      const filename = segments[segments.length - 1];
      const ext = filename.split(".").pop()?.toLowerCase();
      const isSourceExt = ext === "ts" || ext === "tsx" || ext === "js" || ext === "jsx" || ext === "py";
      const hasIgnoredSegment = segments.some((segment) => 
        ["node_modules", ".git", "dist", "build", ".next", "coverage", ".venv", "__pycache__"].includes(segment)
      );
      return isSourceExt && !hasIgnoredSegment;
    };

    const targetRemoved = removedFiles.filter(isSourceFile);
    const targetModified = modifiedFiles.filter(isSourceFile);
    const targetAdded = addedFiles.filter(isSourceFile);

    if (targetRemoved.length === 0 && targetModified.length === 0 && targetAdded.length === 0) {
      log.debug("No code location source files modified in push");
      return;
    }

    log.info({
      added: targetAdded.length,
      modified: targetModified.length,
      removed: targetRemoved.length,
    }, "Starting incremental scan for push event");

    const repoVendors = await db.repositoryVendor.findMany({
      where: { repositoryId: dbRepo.id },
      include: { vendor: true },
    });

    const activeVendorsMap: Record<string, { vendorId: string; version: string }> = {};
    for (const rv of repoVendors) {
      activeVendorsMap[rv.vendor.name] = { vendorId: rv.vendor.id, version: rv.version };
    }

    const filesToClear = [...targetRemoved, ...targetModified];
    if (filesToClear.length > 0) {
      await db.codeLocation.deleteMany({
        where: {
          repositoryId: dbRepo.id,
          filePath: { in: filesToClear },
        },
      });
    }

    const filesToScan = [...targetAdded, ...targetModified];
    for (const filePath of filesToScan) {
      try {
        const response = await context.octokit.repos.getContent({
          owner,
          repo: name,
          path: filePath,
          ref: dbRepo.defaultBranch,
        });

        if ("content" in response.data && response.data.content) {
          const content = Buffer.from(response.data.content, "base64").toString("utf-8");
          const ext = filePath.split(".").pop()?.toLowerCase();
          let locations: any[] = [];

          if (ext === "py") {
            const tempDir = os.tmpdir();
            const tempPath = path.join(tempDir, `picket_${Date.now()}_${path.basename(filePath)}`);
            try {
              fs.writeFileSync(tempPath, content);
              locations = await CodeLocationTracker.scanPython(tempPath);
            } finally {
              if (fs.existsSync(tempPath)) fs.unlinkSync(tempPath);
            }
          } else {
            locations = CodeLocationTracker.scanJS(filePath, content);
          }

          for (const loc of locations) {
            const vendorInfo = activeVendorsMap[loc.vendor];
            if (vendorInfo) {
              const lang = (loc as any).language ?? (filePath.endsWith(".py") ? "python" : "typescript");
              const adapter = (loc as any).adapter ?? (lang === "python" ? "libcst" : "ts-morph");
              await db.codeLocation.create({
                data: {
                  repositoryId: dbRepo.id,
                  vendorId: vendorInfo.vendorId,
                  sdkVersion: vendorInfo.version,
                  filePath,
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
          }
        }
      } catch (err: any) {
        log.warn({ filePath, err: err.message }, "Failed to perform incremental scan for file");
      }
    }

    log.info("Incremental code location scan complete");
  }

  private async getInstallationRecord(githubInstallationId: string) {
    return db.installation.findUnique({
      where: { githubInstallationId },
      select: { id: true },
    });
  }

  private async ensureInstallationRecord(installation: WebhookInstallation) {
    const githubInstallationId = toInstallationId(installation.id);

    const installationRecord = await db.installation.upsert({
      where: { githubInstallationId },
      create: {
        githubInstallationId,
        accountId: toInstallationId(installation.account.id),
        accountLogin: installation.account.login,
        accountType: installation.account.type,
        targetType: installation.target_type,
        permissions: installation.permissions as any,
        events: installation.events,
        suspendedAt: installation.suspended_at ? new Date(installation.suspended_at) : null,
        createdAt: new Date(installation.created_at),
        updatedAt: new Date(installation.updated_at),
      },
      update: {
        accountLogin: installation.account.login,
        accountType: installation.account.type,
        targetType: installation.target_type,
        permissions: installation.permissions as any,
        events: installation.events,
        suspendedAt: installation.suspended_at ? new Date(installation.suspended_at) : null,
        updatedAt: new Date(installation.updated_at),
      },
      select: { id: true },
    });

    await db.installationSettings.upsert({
      where: { installationId: installationRecord.id },
      create: {
        installationId: installationRecord.id,
        mode: "notify-only",
        autoPrEnabled: false,
        vendors: ["openai", "anthropic", "google-gemini"],
      },
      update: {},
    });

    return installationRecord;
  }

  private async listInstallationRepositories(
    context: Context<"installation.created">,
    fallbackRepositories: WebhookRepository[]
  ): Promise<WebhookRepository[]> {
    try {
      return (await context.octokit.paginate("GET /installation/repositories", {
        per_page: 100,
      })) as WebhookRepository[];
    } catch (error) {
      logger.warn(
        { error, installation_id: toInstallationId(context.payload.installation.id) },
        "Failed to fetch installation repositories; falling back to webhook payload"
      );

      return Promise.all(fallbackRepositories.map((repo) => this.hydrateRepository(context, repo)));
    }
  }

  private async hydrateRepository(
    context: Context<"installation.created"> | Context<"installation_repositories.added">,
    repo: WebhookRepository
  ): Promise<WebhookRepository> {
    if (repo.default_branch) {
      return repo;
    }

    const [owner, repoName] = repo.full_name.split("/");

    try {
      const { data } = await context.octokit.request("GET /repos/{owner}/{repo}", {
        owner,
        repo: repoName,
      });

      return {
        ...repo,
        default_branch: data.default_branch,
        language: data.language,
      };
    } catch (error) {
      logger.warn({ error, repository: repo.full_name }, "Failed to hydrate repository metadata");
      return {
        ...repo,
        default_branch: "main",
      };
    }
  }

  private async upsertRepository(installationId: string, repo: WebhookRepository) {
    // Get installation settings to determine default mode
    const settings = await db.installationSettings.findUnique({
      where: { installationId },
    });

    await db.repository.upsert({
      where: {
        installationId_githubRepoId: {
          installationId,
          githubRepoId: toRepoId(repo.id),
        },
      },
      create: {
        installationId,
        githubRepoId: toRepoId(repo.id),
        name: repo.name,
        fullName: repo.full_name,
        private: repo.private,
        defaultBranch: repo.default_branch || "main",
        language: repo.language || null,
        mode: settings?.mode || "notify-only",
        autoPrEnabled: settings?.autoPrEnabled || false,
        lastScannedAt: null,
      },
      update: {
        name: repo.name,
        fullName: repo.full_name,
        private: repo.private,
        defaultBranch: repo.default_branch || "main",
        language: repo.language || null,
        updatedAt: new Date(),
      },
    });
  }
}
