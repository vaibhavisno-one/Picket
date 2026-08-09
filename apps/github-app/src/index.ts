import { createProbot } from "probot";
import { config } from "dotenv";
import { logger } from "./utils/logger.js";
import { installationHandler } from "./handlers/installation.js";
import { repositoryHandler } from "./handlers/repository.js";
import { healthCheckHandler } from "./handlers/health.js";

config();

const probot = createProbot({
  overrides: {
    appId: process.env.GITHUB_APP_ID ? parseInt(process.env.GITHUB_APP_ID, 10) : undefined,
    privateKey: process.env.GITHUB_APP_PRIVATE_KEY,
    secret: process.env.GITHUB_APP_WEBHOOK_SECRET,
    logLevel: (process.env.LOG_LEVEL as "trace" | "debug" | "info" | "warn" | "error" | "fatal") || "info",
    port: parseInt(process.env.PORT || "3000", 10),
  },
});

probot.load(async (app, options) => {
  app.log.info("Picket GitHub App starting...");

  // Get router for HTTP endpoints
  const router = options.getRouter?.();
  if (router) {
    router.get("/health", healthCheckHandler);
    router.get("/healthz", healthCheckHandler);
  }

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

  logger.info("Picket GitHub App loaded successfully");
});

export default probot;