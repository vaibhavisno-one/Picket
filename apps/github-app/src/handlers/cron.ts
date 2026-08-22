import { ReleaseWatcher } from "../services/release-watcher.js";
import { logger } from "../utils/logger.js";
import cron, { ScheduledTask } from "node-cron";

let scheduledTask: ScheduledTask | null = null;

export function registerCronJobs() {
  // Run every 6 hours (at minute 0 of hours 0, 6, 12, 18)
  scheduledTask = cron.schedule("0 */6 * * *", async () => {
    const log = logger.child({ job: "release-watcher" });
    log.info("Starting scheduled release check");

    try {
      const watcher = new ReleaseWatcher();
      await watcher.checkForNewReleases();
      log.info("Scheduled release check complete");
    } catch (error) {
      log.error({ error }, "Scheduled release check failed");
    }
  }, {
    timezone: "UTC",
  });

  // Also run once on startup (after a short delay)
  setTimeout(async () => {
    const log = logger.child({ job: "release-watcher-startup" });
    log.info("Running initial release check on startup");

    try {
      const watcher = new ReleaseWatcher();
      await watcher.checkForNewReleases();
      log.info("Initial release check complete");
    } catch (error) {
      log.error({ error }, "Initial release check failed");
    }
  }, 30000); // 30 seconds after startup
}

export function stopCronJobs() {
  if (scheduledTask) {
    scheduledTask.stop();
    scheduledTask = null;
  }
}
