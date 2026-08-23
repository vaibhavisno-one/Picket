"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.vendorDashboardHandler = vendorDashboardHandler;
exports.notificationDetailHandler = notificationDetailHandler;
exports.repositoryImpactsHandler = repositoryImpactsHandler;
const db_1 = require("@picket/db");
const logger_js_1 = require("../utils/logger.js");
function isAuthorizedAdmin(req) {
    const secret = process.env.VENDOR_WEBHOOK_SECRET;
    if (!secret)
        return false;
    const provided = req.headers["x-admin-secret"] || req.headers["x-picket-signature"]?.replace("sha256=", "");
    // Accept either x-admin-secret exact match or allow health checks in dev without secret
    const adminSecret = req.headers["x-admin-secret"];
    if (adminSecret && adminSecret === secret)
        return true;
    // Also allow if caller provides valid HMAC? For dashboard we require admin secret
    return false;
}
function requireAdminAuth(req, res) {
    if (!process.env.VENDOR_WEBHOOK_SECRET) {
        res.status(500).json({ error: "VENDOR_WEBHOOK_SECRET not configured" });
        return false;
    }
    if (!isAuthorizedAdmin(req)) {
        res.status(401).json({ error: "Unauthorized: missing or invalid x-admin-secret" });
        return false;
    }
    return true;
}
async function vendorDashboardHandler(req, res) {
    if (!requireAdminAuth(req, res))
        return;
    const vendor = String(req.params.vendor);
    try {
        const dbVendor = await db_1.db.vendor.findUnique({
            where: { name: vendor },
        });
        if (!dbVendor) {
            return res.status(404).json({ error: "Vendor not found" });
        }
        const notifications = await db_1.db.vendorNotification.findMany({
            where: { vendorId: dbVendor.id },
            orderBy: { receivedAt: "desc" },
            take: 50,
            include: {
                impacts: {
                    include: {
                        repository: {
                            select: {
                                id: true,
                                fullName: true,
                                private: true,
                            },
                        },
                    },
                },
            },
        });
        const formatted = notifications.map((n) => ({
            id: n.id,
            version: n.version,
            status: n.status,
            receivedAt: n.receivedAt,
            processedAt: n.processedAt,
            impacts: n.impacts.map((i) => ({
                id: i.id,
                repository: i.repository,
                status: i.status,
                metadata: i.metadata,
                createdAt: i.createdAt,
            })),
        }));
        return res.json({ vendor: dbVendor.name, notifications: formatted });
    }
    catch (error) {
        logger_js_1.logger.error({ error, vendor }, "Failed to fetch vendor dashboard");
        return res.status(500).json({ error: "Internal server error" });
    }
}
async function notificationDetailHandler(req, res) {
    if (!requireAdminAuth(req, res))
        return;
    const notificationId = String(req.params.notificationId);
    try {
        const notification = await db_1.db.vendorNotification.findUnique({
            where: { id: notificationId },
            include: {
                vendor: true,
                impacts: {
                    include: {
                        repository: true,
                    },
                },
            },
        });
        if (!notification) {
            return res.status(404).json({ error: "Notification not found" });
        }
        const impactsWithDetails = await Promise.all(notification.impacts.map(async (impact) => {
            const codeLocations = await db_1.db.codeLocation.findMany({
                where: {
                    repositoryId: impact.repositoryId,
                    vendorId: notification.vendorId,
                },
                take: 20,
            });
            return {
                ...impact,
                codeLocations: codeLocations.map((cl) => ({
                    filePath: cl.filePath,
                    symbolPath: cl.symbolPath,
                    startLine: cl.startLine,
                    endLine: cl.endLine,
                })),
            };
        }));
        return res.json({
            id: notification.id,
            vendor: notification.vendor.name,
            version: notification.version,
            status: notification.status,
            payload: notification.payload,
            receivedAt: notification.receivedAt,
            processedAt: notification.processedAt,
            impacts: impactsWithDetails,
        });
    }
    catch (error) {
        logger_js_1.logger.error({ error, notificationId }, "Failed to fetch notification detail");
        return res.status(500).json({ error: "Internal server error" });
    }
}
async function repositoryImpactsHandler(req, res) {
    if (!requireAdminAuth(req, res))
        return;
    const repositoryId = String(req.params.repositoryId);
    try {
        const impacts = await db_1.db.notificationImpact.findMany({
            where: { repositoryId },
            orderBy: { createdAt: "desc" },
            include: {
                notification: {
                    include: {
                        vendor: true,
                    },
                },
            },
        });
        return res.json({
            repositoryId,
            impacts: impacts.map((i) => ({
                id: i.id,
                status: i.status,
                metadata: i.metadata,
                createdAt: i.createdAt,
                notification: {
                    id: i.notification.id,
                    vendor: i.notification.vendor.name,
                    version: i.notification.version,
                    status: i.notification.status,
                },
            })),
        });
    }
    catch (error) {
        logger_js_1.logger.error({ error, repositoryId }, "Failed to fetch repository impacts");
        return res.status(500).json({ error: "Internal server error" });
    }
}
