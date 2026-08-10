"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.InstallationService = void 0;
const logger_js_1 = require("../utils/logger.js");
const db_1 = require("@picket/db");
const repository_js_1 = require("./repository.js");
function toInstallationId(id) {
    return String(id);
}
class InstallationService {
    repositoryService = new repository_js_1.RepositoryService();
    async handleInstallationCreated(context) {
        const { installation } = context.payload;
        const installationId = toInstallationId(installation.id);
        const log = logger_js_1.logger.child({
            installation_id: installationId,
            account: installation.account.login,
            account_type: installation.account.type,
        });
        // Store installation in database
        const installationRecord = await db_1.db.installation.upsert({
            where: { githubInstallationId: installationId },
            create: {
                githubInstallationId: installationId,
                accountId: toInstallationId(installation.account.id),
                accountLogin: installation.account.login,
                accountType: installation.account.type,
                targetType: installation.target_type,
                permissions: installation.permissions,
                events: installation.events,
                suspendedAt: installation.suspended_at ? new Date(installation.suspended_at) : null,
                createdAt: new Date(installation.created_at),
                updatedAt: new Date(installation.updated_at),
            },
            update: {
                accountLogin: installation.account.login,
                accountType: installation.account.type,
                targetType: installation.target_type,
                permissions: installation.permissions,
                events: installation.events,
                suspendedAt: installation.suspended_at ? new Date(installation.suspended_at) : null,
                updatedAt: new Date(installation.updated_at),
            },
        });
        // Create default settings for new installation
        await db_1.db.installationSettings.upsert({
            where: { installationId: installationRecord.id },
            create: {
                installationId: installationRecord.id,
                mode: "notify-only",
                autoPrEnabled: false,
                vendors: ["openai", "anthropic", "google-gemini"],
            },
            update: {},
        });
        await this.repositoryService.syncInstallationRepositories(context, installationRecord.id);
        log.info("Installation stored in database");
    }
    async handleInstallationDeleted(context) {
        const { installation } = context.payload;
        const installationId = toInstallationId(installation.id);
        await db_1.db.installation.delete({
            where: { githubInstallationId: installationId },
        });
        logger_js_1.logger.info({ installation_id: installationId }, "Installation deleted from database");
    }
    async handleInstallationSuspended(context) {
        const { installation } = context.payload;
        const installationId = toInstallationId(installation.id);
        await db_1.db.installation.update({
            where: { githubInstallationId: installationId },
            data: {
                suspendedAt: new Date(installation.suspended_at),
                updatedAt: new Date(installation.updated_at),
            },
        });
        logger_js_1.logger.info({ installation_id: installationId }, "Installation suspended");
    }
    async handleInstallationUnsuspended(context) {
        const { installation } = context.payload;
        const installationId = toInstallationId(installation.id);
        await db_1.db.installation.update({
            where: { githubInstallationId: installationId },
            data: {
                suspendedAt: null,
                updatedAt: new Date(installation.updated_at),
            },
        });
        logger_js_1.logger.info({ installation_id: installationId }, "Installation unsuspended");
    }
}
exports.InstallationService = InstallationService;
