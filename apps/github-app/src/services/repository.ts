import { Context } from "probot";
import { logger } from "../utils/logger.js";
import { db } from "@picket/db";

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
  async syncInstallationRepositories(context: Context<"installation.created">, installationId: string) {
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

    // Trigger self-analyzing mode: re-scan repository for code locations
    // This will be implemented in Phase 3
    logger.debug(
      { repository: repository.full_name, installation_id: toInstallationId(installation.id) },
      "Push received - self-analyzing mode trigger (Phase 3)"
    );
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
