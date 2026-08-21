"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.FixQueue = void 0;
const db_1 = require("@picket/db");
const logger_js_1 = require("../utils/logger.js");
class FixQueue {
    static queue = [];
    static processing = false;
    static enqueue(item) {
        this.queue.push(item);
        logger_js_1.logger.info({ queueLength: this.queue.length }, "Item added to fix queue");
    }
    static dequeue() {
        return this.queue.shift();
    }
    static isProcessing() {
        return this.processing;
    }
    static setProcessing(value) {
        this.processing = value;
    }
    static getQueueLength() {
        return this.queue.length;
    }
    static async processQueue(processor) {
        if (this.processing) {
            logger_js_1.logger.debug("Queue already processing");
            return;
        }
        this.processing = true;
        while (this.queue.length > 0) {
            const item = this.dequeue();
            if (!item)
                break;
            try {
                logger_js_1.logger.info({ impactId: item.impactId }, "Processing fix queue item");
                await processor(item);
                logger_js_1.logger.info({ impactId: item.impactId }, "Fix queue item processed");
            }
            catch (error) {
                logger_js_1.logger.error({ error, impactId: item.impactId }, "Fix queue item failed");
            }
        }
        this.processing = false;
    }
    static async createFixQueueItems(notificationId) {
        const impacts = await db_1.db.notificationImpact.findMany({
            where: { notificationId, status: "affected" },
            include: {
                notification: { include: { vendor: true } },
                repository: true,
            },
        });
        let created = 0;
        for (const impact of impacts) {
            if (!impact.metadata)
                continue;
            const metadata = impact.metadata;
            const codeLocations = await db_1.db.codeLocation.findMany({
                where: {
                    repositoryId: impact.repositoryId,
                    vendorId: impact.notification.vendorId,
                    symbolPath: { in: metadata.matchingLocations.map((m) => m.symbolPath) },
                },
            });
            this.enqueue({
                impactId: impact.id,
                repositoryId: impact.repositoryId,
                vendorId: impact.notification.vendorId,
                breakingChanges: metadata.breakingChanges,
                codeLocations: codeLocations.map((cl) => ({
                    filePath: cl.filePath,
                    symbolPath: cl.symbolPath,
                    startLine: cl.startLine,
                    endLine: cl.endLine,
                    surroundingContext: cl.surroundingContext || "",
                    callSignature: cl.callSignature || {},
                })),
            });
            created++;
        }
        logger_js_1.logger.info({ created, notificationId }, "Created fix queue items");
        return created;
    }
}
exports.FixQueue = FixQueue;
