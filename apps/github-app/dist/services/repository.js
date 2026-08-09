"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.RepositoryService = void 0;
const logger_js_1 = require("../utils/logger.js");
const db_1 = require("@picket/db");
function toInstallationId(id) {
    return String(id);
}
function toRepoId(id) {
    return String(id);
}
class RepositoryService {
    async handleRepositoriesAdded(context) {
        const { installation, repositories_added } = context.payload;
        const installationId = toInstallationId(installation.id);
        const log = logger_js_1.logger.child({
            installation_id: installationId,
            count: repositories_added.length,
        });
        for (const repo of repositories_added) {
            await this.upsertRepository(installationId, repo);
        }
        log.info("Repositories added and stored");
    }
    async handleRepositoriesRemoved(context) {
        const { installation, repositories_removed } = context.payload;
        const installationId = toInstallationId(installation.id);
        const log = logger_js_1.logger.child({
            installation_id: installationId,
            count: repositories_removed.length,
        });
        for (const repo of repositories_removed) {
            await db_1.db.repository.deleteMany({
                where: {
                    installationId,
                    githubRepoId: toRepoId(repo.id),
                },
            });
        }
        log.info("Repositories removed from database");
    }
    async handlePush(context) {
        const { repository, installation } = context.payload;
        if (!installation) {
            logger_js_1.logger.warn({ repository: repository.full_name }, "Push event without installation");
            return;
        }
        // Trigger self-analyzing mode: re-scan repository for code locations
        // This will be implemented in Phase 3
        logger_js_1.logger.debug({ repository: repository.full_name, installation_id: toInstallationId(installation.id) }, "Push received - self-analyzing mode trigger (Phase 3)");
    }
    async upsertRepository(installationId, repo) {
        // Get installation settings to determine default mode
        const settings = await db_1.db.installationSettings.findUnique({
            where: { installationId },
        });
        await db_1.db.repository.upsert({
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
exports.RepositoryService = RepositoryService;
