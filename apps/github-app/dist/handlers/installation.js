"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.installationHandler = void 0;
const logger_js_1 = require("../utils/logger.js");
const installation_js_1 = require("../services/installation.js");
const installationService = new installation_js_1.InstallationService();
exports.installationHandler = {
    async created(context) {
        const log = logger_js_1.logger.child({ event: "installation.created", installation_id: context.payload.installation.id });
        log.info("Installation created");
        try {
            await installationService.handleInstallationCreated(context);
            log.info("Installation created successfully processed");
        }
        catch (error) {
            log.error({ error }, "Failed to process installation created");
            throw error;
        }
    },
    async deleted(context) {
        const log = logger_js_1.logger.child({ event: "installation.deleted", installation_id: context.payload.installation.id });
        log.info("Installation deleted");
        try {
            await installationService.handleInstallationDeleted(context);
            log.info("Installation deleted successfully processed");
        }
        catch (error) {
            log.error({ error }, "Failed to process installation deleted");
            throw error;
        }
    },
    async suspended(context) {
        const log = logger_js_1.logger.child({ event: "installation.suspend", installation_id: context.payload.installation.id });
        log.info("Installation suspended");
        try {
            await installationService.handleInstallationSuspended(context);
            log.info("Installation suspended successfully processed");
        }
        catch (error) {
            log.error({ error }, "Failed to process installation suspended");
            throw error;
        }
    },
    async unsuspended(context) {
        const log = logger_js_1.logger.child({ event: "installation.unsuspend", installation_id: context.payload.installation.id });
        log.info("Installation unsuspended");
        try {
            await installationService.handleInstallationUnsuspended(context);
            log.info("Installation unsuspended successfully processed");
        }
        catch (error) {
            log.error({ error }, "Failed to process installation unsuspended");
            throw error;
        }
    },
};
