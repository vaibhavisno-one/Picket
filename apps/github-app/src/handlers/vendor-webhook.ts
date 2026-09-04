import { Request, Response } from "express";
import { db } from "@picket/db";
import { logger } from "../utils/logger.js";
import crypto from "crypto";
import { NotificationProcessor } from "../services/notification-processor.js";
import { Octokit } from "@octokit/rest";
import { PicketMetrics } from "../services/metrics.js";
import { AuditService } from "../services/audit.js";

function getVendorWebhookSecret(): string | undefined {
  return process.env.VENDOR_WEBHOOK_SECRET;
}

export interface VendorWebhookPayload {
  vendor: "openai" | "anthropic" | "google-gemini";
  version: string;
  breakingChanges: Array<{
    symbol: string;
    oldSignature: Record<string, unknown>;
    newSignature: Record<string, unknown>;
    description: string;
  }>;
}

async function verifySignature(req: Request): Promise<boolean> {
  const secret = getVendorWebhookSecret();
  if (!secret) {
    logger.warn("VENDOR_WEBHOOK_SECRET not configured; rejecting vendor webhook");
    return false;
  }

  const signature = req.headers["x-picket-signature"] as string;
  if (!signature) {
    logger.warn("Missing x-picket-signature header");
    return false;
  }

  // Prefer rawBody captured by middleware; fall back to JSON.stringify for backwards-compat
  const rawBody: string | Buffer | undefined = (req as any).rawBody;
  const payload = rawBody !== undefined
    ? (Buffer.isBuffer(rawBody) ? rawBody.toString("utf-8") : String(rawBody))
    : JSON.stringify(req.body);

  const expectedSignature = crypto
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
    return crypto.timingSafeEqual(expectedBuf, providedBuf);
  } catch {
    return false;
  }
}

function getOctokit(req: Request): Octokit {
  return (req as any).octokit || new Octokit({ auth: process.env.GITHUB_TOKEN });
}

export async function vendorWebhookHandler(req: Request, res: Response) {
  const log = logger.child({ endpoint: "vendor-webhook" });

  if (!(await verifySignature(req))) {
    log.warn("Invalid signature");
    PicketMetrics.incWebhookError("vendor_webhook_invalid_signature");
    await AuditService.log("webhook_failed", "warn", "Vendor webhook invalid signature", { metadata: { reason: "invalid_signature" } });
    return res.status(401).json({ error: "Invalid signature" });
  }

  const payload = req.body as VendorWebhookPayload;
  log.info({ vendor: payload.vendor, version: payload.version, changes: payload.breakingChanges.length }, "Received vendor notification");
  await AuditService.log("webhook_received", "info", `Vendor webhook ${payload.vendor} v${payload.version}`, { vendor: payload.vendor, metadata: { version: payload.version, changeCount: payload.breakingChanges.length } });

  try {
    const dbVendor = await db.vendor.findUnique({
      where: { name: payload.vendor },
    });

    if (!dbVendor) {
      log.warn({ vendor: payload.vendor }, "Vendor not found in database");
      return res.status(404).json({ error: "Vendor not found" });
    }

    const notification = await db.vendorNotification.create({
      data: {
        vendorId: dbVendor.id,
        version: payload.version,
        payload: payload as any,
        status: "pending",
      },
    });

    const processor = new NotificationProcessor(getOctokit(req));
    processor.processNotification(notification.id).catch((err) => {
      log.error({ error: err, notificationId: notification.id }, "Background processing failed");
    });

    return res.json({
      success: true,
      notificationId: notification.id,
      message: "Notification received and processing started",
    });
  } catch (error) {
    log.error({ error }, "Failed to process vendor webhook");
    PicketMetrics.incWebhookError("vendor_webhook_processing_failed");
    await AuditService.log("webhook_failed", "error", "Vendor webhook processing failed", { metadata: { error: String(error) } });
    return res.status(500).json({ error: "Internal server error" });
  }
}

export async function manualTriggerHandler(req: Request, res: Response) {
  const log = logger.child({ endpoint: "manual-trigger" });

  const secret = getVendorWebhookSecret();
  if (!secret) {
    return res.status(500).json({ error: "VENDOR_WEBHOOK_SECRET not configured" });
  }

  const providedSecret = req.headers["x-admin-secret"] as string;
  if (providedSecret !== secret) {
    log.warn("Invalid admin secret");
    return res.status(401).json({ error: "Invalid admin secret" });
  }

  const payload = req.body as VendorWebhookPayload;

  const dbVendor = await db.vendor.findUnique({
    where: { name: payload.vendor },
  });

  if (!dbVendor) {
    return res.status(404).json({ error: "Vendor not found" });
  }

  const notification = await db.vendorNotification.create({
    data: {
      vendorId: dbVendor.id,
      version: payload.version,
      payload: payload as any,
      status: "pending",
    },
  });

  const processor = new NotificationProcessor(getOctokit(req));
  processor.processNotification(notification.id).catch((err) => {
    log.error({ error: err, notificationId: notification.id }, "Background processing failed");
  });

  return res.json({
    success: true,
    notificationId: notification.id,
  });
}