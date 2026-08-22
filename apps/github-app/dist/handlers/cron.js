"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.registerCronJobs = registerCronJobs;
exports.stopCronJobs = stopCronJobs;
const release_watcher_js_1 = require("../services/release-watcher.js");
const logger_js_1 = require("../utils/logger.js");
const node_cron_1 = __importDefault(require("node-cron"));
let scheduledTask = null;
function registerCronJobs() {
    // Run every 6 hours (at minute 0 of hours 0, 6, 12, 18)
    scheduledTask = node_cron_1.default.schedule("0 */6 * * *", async () => {
        const log = logger_js_1.logger.child({ job: "release-watcher" });
        log.info("Starting scheduled release check");
        try {
            const watcher = new release_watcher_js_1.ReleaseWatcher();
            await watcher.checkForNewReleases();
            log.info("Scheduled release check complete");
        }
        catch (error) {
            log.error({ error }, "Scheduled release check failed");
        }
    }, {
        timezone: "UTC",
    });
    // Also run once on startup (after a short delay)
    setTimeout(async () => {
        const log = logger_js_1.logger.child({ job: "release-watcher-startup" });
        log.info("Running initial release check on startup");
        try {
            const watcher = new release_watcher_js_1.ReleaseWatcher();
            await watcher.checkForNewReleases();
            log.info("Initial release check complete");
        }
        catch (error) {
            log.error({ error }, "Initial release check failed");
        }
    }, 30000); // 30 seconds after startup
}
function stopCronJobs() {
    if (scheduledTask) {
        scheduledTask.stop();
        scheduledTask = null;
    }
}
