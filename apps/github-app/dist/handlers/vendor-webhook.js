"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.vendorWebhookHandler = vendorWebhookHandler;
exports.manualTriggerHandler = manualTriggerHandler;
const db_1 = require("@picket/db");
const logger_js_1 = require("../utils/logger.js");
const crypto_1 = __importDefault(require("crypto"));
const notification_processor_js_1 = require("../services/notification-processor.js");
const rest_1 = require("@octokit/rest");
function getVendorWebhookSecret() {
    return process.env.VENDOR_WEBHOOK_SECRET;
}
async function verifySignature(req) {
    const secret = getVendorWebhookSecret();
    if (!secret) {
        logger_js_1.logger.warn("VENDOR_WEBHOOK_SECRET not configured; rejecting vendor webhook");
        return false;
    }
    const signature = req.headers["x-picket-signature"];
    if (!signature) {
        logger_js_1.logger.warn("Missing x-picket-signature header");
        return false;
    }
    // Prefer rawBody captured by middleware; fall back to JSON.stringify for backwards-compat
    const rawBody = req.rawBody;
    const payload = rawBody !== undefined
        ? (Buffer.isBuffer(rawBody) ? rawBody.toString("utf-8") : String(rawBody))
        : JSON.stringify(req.body);
    const expectedSignature = crypto_1.default
        .createHmac("sha256", secret)
        .update(payload)
        .digest("hex");
    const providedSignature = signature.replace("sha256=", "");
    const expectedBuf = Buffer.from(expectedSignature, "utf-8");
    const providedBuf = Buffer.from(providedSignature, "utf-8");
    if (expectedBuf.length !== providedBuf.length) {
        return false;
    }
    try {
        return crypto_1.default.timingSafeEqual(expectedBuf, providedBuf);
    }
    catch {
        return false;
    }
}
function getOctokit(req) {
    return req.octokit || new rest_1.Octokit({ auth: process.env.GITHUB_TOKEN });
}
async function vendorWebhookHandler(req, res) {
    const log = logger_js_1.logger.child({ endpoint: "vendor-webhook" });
    if (!(await verifySignature(req))) {
        log.warn("Invalid signature");
        return res.status(401).json({ error: "Invalid signature" });
    }
    const payload = req.body;
    log.info({ vendor: payload.vendor, version: payload.version, changes: payload.breakingChanges.length }, "Received vendor notification");
    try {
        const dbVendor = await db_1.db.vendor.findUnique({
            where: { name: payload.vendor },
        });
        if (!dbVendor) {
            log.warn({ vendor: payload.vendor }, "Vendor not found in database");
            return res.status(404).json({ error: "Vendor not found" });
        }
        const notification = await db_1.db.vendorNotification.create({
            data: {
                vendorId: dbVendor.id,
                version: payload.version,
                payload: payload,
                status: "pending",
            },
        });
        const processor = new notification_processor_js_1.NotificationProcessor(getOctokit(req));
        processor.processNotification(notification.id).catch((err) => {
            log.error({ error: err, notificationId: notification.id }, "Background processing failed");
        });
        return res.json({
            success: true,
            notificationId: notification.id,
            message: "Notification received and processing started",
        });
    }
    catch (error) {
        log.error({ error }, "Failed to process vendor webhook");
        return res.status(500).json({ error: "Internal server error" });
    }
}
async function manualTriggerHandler(req, res) {
    const log = logger_js_1.logger.child({ endpoint: "manual-trigger" });
    const secret = getVendorWebhookSecret();
    if (!secret) {
        return res.status(500).json({ error: "VENDOR_WEBHOOK_SECRET not configured" });
    }
    const providedSecret = req.headers["x-admin-secret"];
    if (providedSecret !== secret) {
        log.warn("Invalid admin secret");
        return res.status(401).json({ error: "Invalid admin secret" });
    }
    const payload = req.body;
    const dbVendor = await db_1.db.vendor.findUnique({
        where: { name: payload.vendor },
    });
    if (!dbVendor) {
        return res.status(404).json({ error: "Vendor not found" });
    }
    const notification = await db_1.db.vendorNotification.create({
        data: {
            vendorId: dbVendor.id,
            version: payload.version,
            payload: payload,
            status: "pending",
        },
    });
    const processor = new notification_processor_js_1.NotificationProcessor(getOctokit(req));
    processor.processNotification(notification.id).catch((err) => {
        log.error({ error: err, notificationId: notification.id }, "Background processing failed");
    });
    return res.json({
        success: true,
        notificationId: notification.id,
    });
}
