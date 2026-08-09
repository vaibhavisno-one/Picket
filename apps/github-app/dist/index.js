"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const probot_1 = require("probot");
const dotenv_1 = require("dotenv");
const logger_js_1 = require("./utils/logger.js");
const installation_js_1 = require("./handlers/installation.js");
const repository_js_1 = require("./handlers/repository.js");
const health_js_1 = require("./handlers/health.js");
(0, dotenv_1.config)();
const probot = (0, probot_1.createProbot)({
    overrides: {
        appId: process.env.GITHUB_APP_ID ? parseInt(process.env.GITHUB_APP_ID, 10) : undefined,
        privateKey: process.env.GITHUB_APP_PRIVATE_KEY,
        secret: process.env.GITHUB_APP_WEBHOOK_SECRET,
        logLevel: process.env.LOG_LEVEL || "info",
        port: parseInt(process.env.PORT || "3000", 10),
    },
});
probot.load(async (app, options) => {
    app.log.info("Picket GitHub App starting...");
    // Get router for HTTP endpoints
    const router = options.getRouter?.();
    if (router) {
        router.get("/health", health_js_1.healthCheckHandler);
        router.get("/healthz", health_js_1.healthCheckHandler);
    }
    // Installation events
    app.on("installation.created", installation_js_1.installationHandler.created);
    app.on("installation.deleted", installation_js_1.installationHandler.deleted);
    app.on("installation.suspend", installation_js_1.installationHandler.suspended);
    app.on("installation.unsuspend", installation_js_1.installationHandler.unsuspended);
    // Repository events
    app.on("installation_repositories.added", repository_js_1.repositoryHandler.added);
    app.on("installation_repositories.removed", repository_js_1.repositoryHandler.removed);
    // Repository push events (for self-analyzing mode)
    app.on("push", repository_js_1.repositoryHandler.push);
    // Error handling
    app.onError((err) => {
        logger_js_1.logger.error({ err }, "Probot app error");
    });
    logger_js_1.logger.info("Picket GitHub App loaded successfully");
});
exports.default = probot;
