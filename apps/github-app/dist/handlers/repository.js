"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.repositoryHandler = void 0;
const logger_js_1 = require("../utils/logger.js");
const repository_js_1 = require("../services/repository.js");
const dependency_detector_js_1 = require("../services/dependency-detector.js");
const vendor_registry_js_1 = require("../services/vendor-registry.js");
const db_1 = require("@picket/db");
const repositoryService = new repository_js_1.RepositoryService();
exports.repositoryHandler = {
    async added(context) {
        const log = logger_js_1.logger.child({
            event: "installation_repositories.added",
            installation_id: context.payload.installation.id,
            repositories: context.payload.repositories_added.map((r) => r.full_name),
        });
        log.info("Repositories added to installation");
        try {
            await repositoryService.handleRepositoriesAdded(context);
            // Trigger dependency detection for each added repository
            const githubInstallationId = String(context.payload.installation.id);
            const installation = await db_1.db.installation.findUnique({
                where: { githubInstallationId },
                select: { id: true },
            });
            if (!installation) {
                log.warn("Installation not found after processing repositories added");
                return;
            }
            const installationId = installation.id;
            const octokit = context.octokit;
            await vendor_registry_js_1.VendorRegistry.initialize();
            const detector = new dependency_detector_js_1.DependencyDetector(octokit);
            for (const repo of context.payload.repositories_added) {
                const dbRepo = await db_1.db.repository.findUnique({
                    where: {
                        installationId_githubRepoId: {
                            installationId,
                            githubRepoId: String(repo.id),
                        },
                    },
                });
                if (dbRepo) {
                    const [owner, name] = repo.full_name.split("/");
                    await detector.detectAndStore(dbRepo.id, installationId, owner, name, dbRepo.defaultBranch);
                }
            }
            log.info("Repositories added and dependencies detected");
        }
        catch (error) {
            log.error({ error }, "Failed to process repositories added");
            throw error;
        }
    },
    async removed(context) {
        const log = logger_js_1.logger.child({
            event: "installation_repositories.removed",
            installation_id: context.payload.installation.id,
            repositories: context.payload.repositories_removed.map((r) => r.full_name),
        });
        log.info("Repositories removed from installation");
        try {
            const removed = await repositoryService.handleRepositoriesRemoved(context);
            if (!removed) {
                log.warn("Repositories remove event skipped because installation is not in database");
                return;
            }
            log.info("Repositories removed successfully processed");
        }
        catch (error) {
            log.error({ error }, "Failed to process repositories removed");
            throw error;
        }
    },
    async push(context) {
        // Only process pushes to default branch for self-analyzing mode
        const repo = context.payload.repository;
        const ref = context.payload.ref;
        const installation = context.payload.installation;
        if (!installation) {
            logger_js_1.logger.warn({ repository: repo.full_name }, "Push event without installation");
            return;
        }
        // Get default branch from database
        const installationRecord = await db_1.db.installation.findUnique({
            where: { githubInstallationId: String(installation.id) },
            select: { id: true },
        });
        if (!installationRecord) {
            logger_js_1.logger.warn({ repository: repo.full_name }, "Installation not found in database");
            return;
        }
        const dbRepo = await db_1.db.repository.findUnique({
            where: {
                installationId_githubRepoId: {
                    installationId: installationRecord.id,
                    githubRepoId: String(repo.id),
                },
            },
        });
        if (!dbRepo) {
            logger_js_1.logger.warn({ repository: repo.full_name }, "Repository not found in database");
            return;
        }
        const defaultBranch = `refs/heads/${dbRepo.defaultBranch}`;
        if (ref !== defaultBranch) {
            return; // Ignore non-default branch pushes
        }
        const log = logger_js_1.logger.child({
            event: "push",
            repository: repo.full_name,
            branch: dbRepo.defaultBranch,
            commits: context.payload.commits.length,
        });
        log.debug("Push to default branch received");
        try {
            await repositoryService.handlePush(context);
            log.debug("Push successfully processed");
        }
        catch (error) {
            log.error({ error }, "Failed to process push");
            // Don't throw - we don't want to block pushes
        }
    },
};
