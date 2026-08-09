import { Context } from "probot";
import { logger } from "../utils/logger.js";
import { InstallationService } from "../services/installation.js";

const installationService = new InstallationService();

export const installationHandler = {
  async created(context: Context<"installation.created">) {
    const log = logger.child({ event: "installation.created", installation_id: context.payload.installation.id });
    log.info("Installation created");

    try {
      await installationService.handleInstallationCreated(context);
      log.info("Installation created successfully processed");
    } catch (error) {
      log.error({ error }, "Failed to process installation created");
      throw error;
    }
  },

  async deleted(context: Context<"installation.deleted">) {
    const log = logger.child({ event: "installation.deleted", installation_id: context.payload.installation.id });
    log.info("Installation deleted");

    try {
      await installationService.handleInstallationDeleted(context);
      log.info("Installation deleted successfully processed");
    } catch (error) {
      log.error({ error }, "Failed to process installation deleted");
      throw error;
    }
  },

  async suspended(context: Context<"installation.suspend">) {
    const log = logger.child({ event: "installation.suspend", installation_id: context.payload.installation.id });
    log.info("Installation suspended");

    try {
      await installationService.handleInstallationSuspended(context);
      log.info("Installation suspended successfully processed");
    } catch (error) {
      log.error({ error }, "Failed to process installation suspended");
      throw error;
    }
  },

  async unsuspended(context: Context<"installation.unsuspend">) {
    const log = logger.child({ event: "installation.unsuspend", installation_id: context.payload.installation.id });
    log.info("Installation unsuspended");

    try {
      await installationService.handleInstallationUnsuspended(context);
      log.info("Installation unsuspended successfully processed");
    } catch (error) {
      log.error({ error }, "Failed to process installation unsuspended");
      throw error;
    }
  },
};