"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.NotificationProcessor = void 0;
const db_1 = require("@picket/db");
const logger_js_1 = require("../utils/logger.js");
const dependency_detector_js_1 = require("./dependency-detector.js");
class NotificationProcessor {
    octokit;
    constructor(octokit) {
        this.octokit = octokit;
    }
    async processNotification(notificationId) {
        const log = logger_js_1.logger.child({ notificationId, service: "notification-processor" });
        try {
            await db_1.db.vendorNotification.update({
                where: { id: notificationId },
                data: { status: "processing" },
            });
            const notification = await db_1.db.vendorNotification.findUnique({
                where: { id: notificationId },
                include: { vendor: true },
            });
            if (!notification) {
                log.error("Notification not found");
                return;
            }
            const payload = notification.payload;
            const reposUsingVendor = await db_1.db.repositoryVendor.findMany({
                where: { vendorId: notification.vendorId },
                include: { repository: true },
            });
            log.info({
                repositoryCount: reposUsingVendor.length,
                breakingChanges: payload.breakingChanges.length
            }, "Found repositories using vendor; creating impacts");
            const impacts = await db_1.db.$transaction(async (tx) => {
                const createdImpacts = [];
                for (const rv of reposUsingVendor) {
                    const impact = await tx.notificationImpact.create({
                        data: {
                            notificationId,
                            repositoryId: rv.repositoryId,
                            status: "pending",
                        },
                    });
                    createdImpacts.push(impact);
                }
                return createdImpacts;
            });
            log.info({ impactsCreated: impacts.length }, "Created notification impacts");
            for (const impact of impacts) {
                await this.scanRepositoryForBreakingChanges(impact.id, payload, notification.vendorId);
            }
            await db_1.db.vendorNotification.update({
                where: { id: notificationId },
                data: { processedAt: new Date(), status: "completed" },
            });
            log.info("Notification processing complete");
        }
        catch (error) {
            log.error({ error }, "Failed to process notification");
            await db_1.db.vendorNotification.update({
                where: { id: notificationId },
                data: { status: "failed" },
            });
            throw error;
        }
    }
    async scanRepositoryForBreakingChanges(impactId, payload, vendorId) {
        const log = logger_js_1.logger.child({ impactId, service: "notification-processor" });
        try {
            const impact = await db_1.db.notificationImpact.findUnique({
                where: { id: impactId },
                include: { repository: true },
            });
            if (!impact) {
                log.error("Impact not found");
                return;
            }
            const repo = impact.repository;
            await db_1.db.notificationImpact.update({
                where: { id: impactId },
                data: { status: "scanning" },
            });
            const detector = new dependency_detector_js_1.DependencyDetector(this.octokit);
            await detector.detectAndStore(repo.id, repo.installationId, repo.fullName.split("/")[0], repo.fullName.split("/")[1], repo.defaultBranch);
            const codeLocations = await db_1.db.codeLocation.findMany({
                where: {
                    repositoryId: repo.id,
                    vendorId,
                    symbolPath: {
                        in: payload.breakingChanges.map((bc) => bc.symbol),
                    },
                },
            });
            if (codeLocations.length === 0) {
                log.info({ repository: repo.fullName }, "No code locations match breaking changes");
                await db_1.db.notificationImpact.update({
                    where: { id: impactId },
                    data: { status: "no_matches" },
                });
                return;
            }
            log.info({
                repository: repo.fullName,
                matchingLocations: codeLocations.length
            }, "Found matching code locations for breaking changes");
            await db_1.db.notificationImpact.update({
                where: { id: impactId },
                data: {
                    status: "affected",
                    metadata: {
                        matchingLocations: codeLocations.map((cl) => ({
                            filePath: cl.filePath,
                            symbolPath: cl.symbolPath,
                            startLine: cl.startLine,
                            endLine: cl.endLine,
                        })),
                        breakingChanges: payload.breakingChanges,
                    },
                },
            });
        }
        catch (error) {
            log.error({ error }, "Failed to scan repository for breaking changes");
            await db_1.db.notificationImpact.update({
                where: { id: impactId },
                data: { status: "scan_failed" },
            });
        }
    }
    async scanAllRepositoriesForVendor(vendorName, breakingChanges, octokit) {
        const log = logger_js_1.logger.child({ vendor: vendorName, service: "notification-processor" });
        const dbVendor = await db_1.db.vendor.findUnique({ where: { name: vendorName } });
        if (!dbVendor) {
            log.error("Vendor not found");
            return;
        }
        const reposUsingVendor = await db_1.db.repositoryVendor.findMany({
            where: { vendorId: dbVendor.id },
            include: { repository: true },
        });
        log.info({ repositoryCount: reposUsingVendor.length }, "Scanning all repositories for vendor");
        for (const rv of reposUsingVendor) {
            const repo = rv.repository;
            try {
                const detector = new dependency_detector_js_1.DependencyDetector(octokit);
                await detector.detectAndStore(repo.id, repo.installationId, repo.fullName.split("/")[0], repo.fullName.split("/")[1], repo.defaultBranch);
                const codeLocations = await db_1.db.codeLocation.findMany({
                    where: {
                        repositoryId: repo.id,
                        vendorId: dbVendor.id,
                        symbolPath: { in: breakingChanges.map((bc) => bc.symbol) },
                    },
                });
                if (codeLocations.length > 0) {
                    log.info({ repository: repo.fullName, matches: codeLocations.length }, "Repository affected by breaking changes");
                }
            }
            catch (error) {
                log.error({ repository: repo.fullName, error }, "Failed to scan repository");
            }
        }
    }
}
exports.NotificationProcessor = NotificationProcessor;
