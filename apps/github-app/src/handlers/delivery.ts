import { Request, Response } from "express";
import { db } from "@picket/db";
import { logger } from "../utils/logger.js";
import { DeliveryEngine, type DeliveryMode } from "../services/delivery-engine.js";
import { Octokit } from "@octokit/rest";

function isAuthorizedAdmin(req: Request): boolean {
  const secret = process.env.VENDOR_WEBHOOK_SECRET;
  if (!secret) return false;
  const adminSecret = req.headers["x-admin-secret"] as string;
  if (adminSecret && adminSecret === secret) return true;
  return false;
}

function requireAdminAuth(req: Request, res: Response): boolean {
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

function getOctokit(req: Request): Octokit | undefined {
  const maybe = (req as any).octokit as Octokit | undefined;
  if (maybe) return maybe;
  // Fallback to GITHUB_TOKEN if available (for local/manual triggers)
  const token = process.env.GITHUB_TOKEN;
  if (token) return new Octokit({ auth: token });
  return undefined;
}

// ─────────────────────────────────────────────────────────────
// PATCH /repositories/:repositoryId/mode
// Body: { mode: "notify-only" | "auto-pr", autoPrEnabled?: boolean }
// ─────────────────────────────────────────────────────────────
export async function updateRepositoryModeHandler(req: Request, res: Response) {
  if (!requireAdminAuth(req, res)) return;
  const repositoryId = String(req.params.repositoryId);
  const { mode, autoPrEnabled } = req.body as { mode?: string; autoPrEnabled?: boolean };

  if (!mode || !["notify-only", "auto-pr"].includes(mode)) {
    return res.status(400).json({ error: "Invalid mode. Must be 'notify-only' or 'auto-pr'." });
  }

  try {
    const updated = await DeliveryEngine.updateRepositoryMode(repositoryId, {
      mode: mode as DeliveryMode,
      autoPrEnabled,
    });
    return res.json({ success: true, repository: updated });
  } catch (error: any) {
    logger.error({ error: error.message, repositoryId }, "Failed to update repository mode");
    const status = error.message.includes("not found") ? 404 : 500;
    return res.status(status).json({ error: error.message });
  }
}

// ─────────────────────────────────────────────────────────────
// PATCH /installations/:installationId/settings
// Body: { mode, autoPrEnabled }
// ─────────────────────────────────────────────────────────────
export async function updateInstallationModeHandler(req: Request, res: Response) {
  if (!requireAdminAuth(req, res)) return;
  const installationId = String(req.params.installationId);
  const { mode, autoPrEnabled } = req.body as { mode?: string; autoPrEnabled?: boolean };

  if (!mode || !["notify-only", "auto-pr"].includes(mode)) {
    return res.status(400).json({ error: "Invalid mode. Must be 'notify-only' or 'auto-pr'." });
  }

  try {
    const updated = await DeliveryEngine.updateInstallationMode(installationId, {
      mode: mode as DeliveryMode,
      autoPrEnabled,
    });
    return res.json({ success: true, installationSettings: updated });
  } catch (error: any) {
    logger.error({ error: error.message, installationId }, "Failed to update installation mode");
    const status = error.message.includes("not found") ? 404 : 500;
    return res.status(status).json({ error: error.message });
  }
}

// ─────────────────────────────────────────────────────────────
// GET /repositories/:repositoryId/mode
// ─────────────────────────────────────────────────────────────
export async function getRepositoryModeHandler(req: Request, res: Response) {
  if (!requireAdminAuth(req, res)) return;
  const repositoryId = String(req.params.repositoryId);
  try {
    const repo = await db.repository.findUnique({
      where: { id: repositoryId },
      select: { id: true, fullName: true, mode: true, autoPrEnabled: true },
    });
    if (!repo) return res.status(404).json({ error: "Repository not found" });
    return res.json({ repository: repo });
  } catch (error: any) {
    logger.error({ error: error.message, repositoryId }, "Failed to get repository mode");
    return res.status(500).json({ error: error.message });
  }
}

// ─────────────────────────────────────────────────────────────
// POST /deliveries/:fixId/deliver
// Body: { repositoryId?, mode?: "notify-only"|"auto-pr" }
// Triggers DeliveryEngine.deliverFix for a given ProposedFix
// ─────────────────────────────────────────────────────────────
export async function triggerDeliveryHandler(req: Request, res: Response) {
  if (!requireAdminAuth(req, res)) return;
  const fixId = String(req.params.fixId);
  const { mode } = req.body as { mode?: string; repositoryId?: string };

  if (mode && !["notify-only", "auto-pr"].includes(mode)) {
    return res.status(400).json({ error: "Invalid mode" });
  }

  try {
    const octokit = getOctokit(req);
    if (!octokit) {
      return res.status(500).json({ error: "No GitHub token available (set GITHUB_TOKEN or use installation auth)" });
    }

    const result = await DeliveryEngine.deliverFix(fixId, mode as DeliveryMode | undefined, {
      octokit,
    });

    return res.json({
      success: true,
      deliveryId: result.deliveryId,
      mode: result.mode,
      wasDowngraded: result.wasDowngraded,
      githubIssueNumber: result.githubIssueNumber,
      githubPrNumber: result.githubPrNumber,
      githubUrl: result.githubUrl,
      status: result.status,
    });
  } catch (error: any) {
    logger.error({ error: error.message, fixId }, "Failed to trigger delivery");
    const status = error.message.includes("not found") ? 404 : 500;
    return res.status(status).json({ error: error.message });
  }
}

// ─────────────────────────────────────────────────────────────
// POST /repositories/:repositoryId/deliver-pending
// Deliver all pending deliveries for a repo (backfill)
// ─────────────────────────────────────────────────────────────
export async function deliverPendingHandler(req: Request, res: Response) {
  if (!requireAdminAuth(req, res)) return;
  const repositoryId = String(req.params.repositoryId);

  try {
    const octokit = getOctokit(req);
    if (!octokit) {
      return res.status(500).json({ error: "No GitHub token available" });
    }
    const results = await DeliveryEngine.deliverPendingForRepository(repositoryId, octokit);
    return res.json({ success: true, delivered: results });
  } catch (error: any) {
    logger.error({ error: error.message, repositoryId }, "Failed to deliver pending");
    return res.status(500).json({ error: error.message });
  }
}
