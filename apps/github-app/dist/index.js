"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const probot_1 = require("probot");
const dotenv_1 = require("dotenv");
const logger_js_1 = require("./utils/logger.js");
const installation_js_1 = require("./handlers/installation.js");
const repository_js_1 = require("./handlers/repository.js");
const health_js_1 = require("./handlers/health.js");
const code_location_js_1 = require("./handlers/code-location.js");
const vendor_webhook_js_1 = require("./handlers/vendor-webhook.js");
const vendor_dashboard_js_1 = require("./handlers/vendor-dashboard.js");
const cron_js_1 = require("./handlers/cron.js");
(0, dotenv_1.config)();
const env = {
    ...process.env,
    APP_ID: process.env.APP_ID || process.env.GITHUB_APP_ID,
    PRIVATE_KEY: process.env.PRIVATE_KEY || process.env.GITHUB_APP_PRIVATE_KEY,
    WEBHOOK_SECRET: process.env.WEBHOOK_SECRET || process.env.GITHUB_APP_WEBHOOK_SECRET,
    WEBHOOK_PATH: process.env.WEBHOOK_PATH || "/api/github/webhooks",
};
async function picketApp(app, options) {
    app.log.info("Picket GitHub App starting...");
    // Get router for HTTP endpoints
    const router = options.getRouter?.();
    if (router) {
        router.get("/health", health_js_1.healthCheckHandler);
        router.get("/healthz", health_js_1.healthCheckHandler);
        router.get("/repositories/:repositoryId/code-locations", code_location_js_1.queryCodeLocationsHandler);
        router.post("/vendor/webhook", vendor_webhook_js_1.vendorWebhookHandler);
        router.post("/admin/trigger", vendor_webhook_js_1.manualTriggerHandler);
        router.get("/vendor/:vendor/dashboard", vendor_dashboard_js_1.vendorDashboardHandler);
        router.get("/vendor/notification/:notificationId", vendor_dashboard_js_1.notificationDetailHandler);
        router.get("/repositories/:repositoryId/impacts", vendor_dashboard_js_1.repositoryImpactsHandler);
    }
    // Event listeners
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
    // Register cron jobs
    (0, cron_js_1.registerCronJobs)();
    logger_js_1.logger.info("Picket GitHub App loaded successfully");
}
if (require.main === module) {
    (0, probot_1.run)(picketApp, { env }).catch((error) => {
        logger_js_1.logger.error({ error }, "Failed to start Picket GitHub App");
        process.exit(1);
    });
}
exports.default = picketApp;
