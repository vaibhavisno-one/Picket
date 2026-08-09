"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.repositoryHandler = void 0;
const logger_js_1 = require("../utils/logger.js");
const repository_js_1 = require("../services/repository.js");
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
            log.info("Repositories added successfully processed");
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
            await repositoryService.handleRepositoriesRemoved(context);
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
        const defaultBranch = `refs/heads/${repo.default_branch}`;
        if (ref !== defaultBranch) {
            return; // Ignore non-default branch pushes
        }
        const log = logger_js_1.logger.child({
            event: "push",
            repository: repo.full_name,
            branch: repo.default_branch,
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
