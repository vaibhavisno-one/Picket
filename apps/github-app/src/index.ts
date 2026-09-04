import { Probot, run, type ApplicationFunctionOptions } from "probot";
import { config } from "dotenv";
import { logger } from "./utils/logger.js";
import { installationHandler } from "./handlers/installation.js";
import { repositoryHandler } from "./handlers/repository.js";
import { healthCheckHandler } from "./handlers/health.js";
import { queryCodeLocationsHandler } from "./handlers/code-location.js";
import { vendorWebhookHandler, manualTriggerHandler } from "./handlers/vendor-webhook.js";
import { vendorDashboardHandler, notificationDetailHandler, repositoryImpactsHandler } from "./handlers/vendor-dashboard.js";
import {
  updateRepositoryModeHandler,
  getRepositoryModeHandler,
  updateInstallationModeHandler,
  triggerDeliveryHandler,
  deliverPendingHandler,
} from "./handlers/delivery.js";
import { metricsHandler, metricsJsonHandler, alertsHandler, healthMetricsHandler } from "./handlers/metrics.js";
import { queryAuditLogHandler, getRepositoryAuditHandler } from "./handlers/audit.js";
import { registerCronJobs } from "./handlers/cron.js";

config();

const env = {
  ...process.env,
  APP_ID: process.env.APP_ID || process.env.GITHUB_APP_ID,
  PRIVATE_KEY: process.env.PRIVATE_KEY || process.env.GITHUB_APP_PRIVATE_KEY,
  WEBHOOK_SECRET: process.env.WEBHOOK_SECRET || process.env.GITHUB_APP_WEBHOOK_SECRET,
  WEBHOOK_PATH: process.env.WEBHOOK_PATH || "/api/github/webhooks",
};

async function picketApp(app: Probot, options: ApplicationFunctionOptions) {
  app.log.info("Picket GitHub App starting...");

  // Get router for HTTP endpoints
  const router = options.getRouter?.();
  if (router) {
    router.get("/health", healthCheckHandler);
    router.get("/healthz", healthCheckHandler);
    router.get("/repositories/:repositoryId/code-locations", queryCodeLocationsHandler);
    router.post("/vendor/webhook", vendorWebhookHandler);
    router.post("/admin/trigger", manualTriggerHandler);
    router.get("/vendor/:vendor/dashboard", vendorDashboardHandler);
    router.get("/vendor/notification/:notificationId", notificationDetailHandler);
    router.get("/repositories/:repositoryId/impacts", repositoryImpactsHandler);
    // Phase 9: Delivery modes & mode switching
    router.get("/repositories/:repositoryId/mode", getRepositoryModeHandler);
    router.patch("/repositories/:repositoryId/mode", updateRepositoryModeHandler);
    router.post("/repositories/:repositoryId/mode", updateRepositoryModeHandler);
    router.patch("/installations/:installationId/settings", updateInstallationModeHandler);
    router.post("/installations/:installationId/settings", updateInstallationModeHandler);
    router.post("/deliveries/:fixId/deliver", triggerDeliveryHandler);
    router.post("/repositories/:repositoryId/deliver-pending", deliverPendingHandler);
    // Phase 12: Metrics / Monitoring & Audit
    router.get("/metrics", metricsHandler);
    router.get("/metrics.json", metricsJsonHandler);
    router.get("/alerts", alertsHandler);
    router.get("/health/metrics", healthMetricsHandler);
    router.get("/audit", queryAuditLogHandler);
    router.get("/repositories/:repositoryId/audit", getRepositoryAuditHandler);
  }
  // Event listeners
  // Installation events
  app.on("installation.created", installationHandler.created);
  app.on("installation.deleted", installationHandler.deleted);
  app.on("installation.suspend", installationHandler.suspended);
  app.on("installation.unsuspend", installationHandler.unsuspended);

  // Repository events
  app.on("installation_repositories.added", repositoryHandler.added);
  app.on("installation_repositories.removed", repositoryHandler.removed);

  // Repository push events (for self-analyzing mode)
  app.on("push", repositoryHandler.push);

  // Error handling
  app.onError((err: Error) => {
    logger.error({ err }, "Probot app error");
  });

  // Register cron jobs
  registerCronJobs();

  logger.info("Picket GitHub App loaded successfully");
}

if (require.main === module) {
  run(picketApp, { env }).catch((error) => {
    logger.error({ error }, "Failed to start Picket GitHub App");
    process.exit(1);
  });
}

export default picketApp;
