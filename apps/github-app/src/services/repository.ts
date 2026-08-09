import { Context } from "probot";
import { logger } from "../utils/logger.js";
import { db } from "@picket/db";

function toInstallationId(id: number | string): string {
  return String(id);
}

function toRepoId(id: number | string): string {
  return String(id);
}

export class RepositoryService {
  async handleRepositoriesAdded(context: Context<"installation_repositories.added">) {
    const { installation, repositories_added } = context.payload;
    const installationId = toInstallationId(installation.id);

    const log = logger.child({
      installation_id: installationId,
      count: repositories_added.length,
    });

    for (const repo of repositories_added) {
      await this.upsertRepository(installationId, repo);
    }

    log.info("Repositories added and stored");
  }

  async handleRepositoriesRemoved(context: Context<"installation_repositories.removed">) {
    const { installation, repositories_removed } = context.payload;
    const installationId = toInstallationId(installation.id);

    const log = logger.child({
      installation_id: installationId,
      count: repositories_removed.length,
    });

    for (const repo of repositories_removed) {
      await db.repository.deleteMany({
        where: {
          installationId,
          githubRepoId: toRepoId(repo.id),
        },
      });
    }

    log.info("Repositories removed from database");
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

  private async upsertRepository(installationId: string, repo: any) {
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
        defaultBranch: repo.default_branch,
        language: null, // Will be detected on first scan
        mode: settings?.mode || "notify-only",
        autoPrEnabled: settings?.autoPrEnabled || false,
        lastScannedAt: null,
      },
      update: {
        name: repo.name,
        fullName: repo.full_name,
        private: repo.private,
        defaultBranch: repo.default_branch,
        updatedAt: new Date(),
      },
    });
  }
}