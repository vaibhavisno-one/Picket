import { Request, Response } from "express";
import { db } from "@picket/db";
import { logger } from "../utils/logger.js";

function isAuthorized(req: Request): boolean {
  const secret = process.env.VENDOR_WEBHOOK_SECRET;
  if (!secret) return false;
  return req.headers["x-admin-secret"] === secret;
}

export async function queryAuditLogHandler(req: Request, res: Response) {
  if (!isAuthorized(req)) return res.status(401).json({ error: "Unauthorized" });

  const { repositoryId, installationId, event, limit = "50", level } = req.query as any;

  const where: any = {};
  if (repositoryId) where.repositoryId = String(repositoryId);
  if (installationId) where.installationId = String(installationId);
  if (event) where.event = String(event);
  if (level) where.level = String(level);

  const take = Math.min(parseInt(String(limit), 10) || 50, 200);

  try {
    const logs = await db.auditLog.findMany({
      where,
      orderBy: { createdAt: "desc" },
      take,
    });
    return res.json({ logs, count: logs.length, where });
  } catch (err: any) {
    logger.error({ err: err.message }, "Failed to query audit log");
    return res.status(500).json({ error: err.message });
  }
}

export async function getRepositoryAuditHandler(req: Request, res: Response) {
  if (!isAuthorized(req)) return res.status(401).json({ error: "Unauthorized" });
  const repositoryId = String(req.params.repositoryId);
  const limit = Math.min(parseInt(String(req.query.limit as string), 10) || 50, 200);
  try {
    const logs = await db.auditLog.findMany({
      where: { repositoryId },
      orderBy: { createdAt: "desc" },
      take: limit,
    });
    return res.json({ repositoryId, logs });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
}
