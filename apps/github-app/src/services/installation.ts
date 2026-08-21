import { Context } from "probot";
import { logger } from "../utils/logger.js";
import { db } from "@picket/db";
import { RepositoryService } from "./repository.js";
import { DependencyDetector } from "./dependency-detector.js";
import { VendorRegistry } from "./vendor-registry.js";
import { Octokit } from "@octokit/rest";

function toInstallationId(id: number | string): string {
  return String(id);
}

export class InstallationService {
  private repositoryService = new RepositoryService();

  async handleInstallationCreated(context: Context<"installation.created">) {
    const { installation } = context.payload;
    const installationId = toInstallationId(installation.id);

    const log = logger.child({
      installation_id: installationId,
      account: installation.account.login,
      account_type: installation.account.type,
    });

    // Store installation in database
    const installationRecord = await db.installation.upsert({
      where: { githubInstallationId: installationId },
      create: {
        githubInstallationId: installationId,
        accountId: toInstallationId(installation.account.id),
        accountLogin: installation.account.login,
        accountType: installation.account.type,
        targetType: installation.target_type,
        permissions: installation.permissions as any,
        events: installation.events as any,
        suspendedAt: installation.suspended_at ? new Date(installation.suspended_at) : null,
        createdAt: new Date(installation.created_at),
        updatedAt: new Date(installation.updated_at),
      },
      update: {
        accountLogin: installation.account.login,
        accountType: installation.account.type,
        targetType: installation.target_type,
        permissions: installation.permissions as any,
        events: installation.events as any,
        suspendedAt: installation.suspended_at ? new Date(installation.suspended_at) : null,
        updatedAt: new Date(installation.updated_at),
      },
    });

    // Create default settings for new installation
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

    const repositories = await this.repositoryService.syncInstallationRepositories(context, installationRecord.id);

    await VendorRegistry.initialize();
    const detector = new DependencyDetector(context.octokit as unknown as Octokit);

    for (const repo of repositories) {
      const dbRepo = await db.repository.findUnique({
        where: {
          installationId_githubRepoId: {
            installationId: installationRecord.id,
            githubRepoId: toInstallationId(repo.id),
          },
        },
      });

      if (!dbRepo) {
        log.warn({ repository: repo.full_name }, "Repository not found after installation sync");
        continue;
      }

      const [owner, name] = repo.full_name.split("/");
      await detector.detectAndStore(dbRepo.id, installationRecord.id, owner, name, dbRepo.defaultBranch);
    }

    log.info("Installation stored in database");
  }

  async handleInstallationDeleted(context: Context<"installation.deleted">) {
    const { installation } = context.payload;
    const installationId = toInstallationId(installation.id);

    await db.installation.delete({
      where: { githubInstallationId: installationId },
    });

    logger.info({ installation_id: installationId }, "Installation deleted from database");
  }

  async handleInstallationSuspended(context: Context<"installation.suspend">) {
    const { installation } = context.payload;
    const installationId = toInstallationId(installation.id);

    await db.installation.update({
      where: { githubInstallationId: installationId },
      data: {
        suspendedAt: new Date(installation.suspended_at),
        updatedAt: new Date(installation.updated_at),
      },
    });

    logger.info({ installation_id: installationId }, "Installation suspended");
  }

  async handleInstallationUnsuspended(context: Context<"installation.unsuspend">) {
    const { installation } = context.payload;
    const installationId = toInstallationId(installation.id);

    await db.installation.update({
      where: { githubInstallationId: installationId },
      data: {
        suspendedAt: null,
        updatedAt: new Date(installation.updated_at),
      },
    });

    logger.info({ installation_id: installationId }, "Installation unsuspended");
  }
}
