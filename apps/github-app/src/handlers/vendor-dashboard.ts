import { Request, Response } from "express";
import { db } from "@picket/db";
import { logger } from "../utils/logger.js";

export async function vendorDashboardHandler(req: Request, res: Response) {
  const vendor = String(req.params.vendor);

  try {
    const dbVendor = await db.vendor.findUnique({
      where: { name: vendor },
    });

    if (!dbVendor) {
      return res.status(404).json({ error: "Vendor not found" });
    }

    const notifications = await db.vendorNotification.findMany({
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
  } catch (error) {
    logger.error({ error, vendor }, "Failed to fetch vendor dashboard");
    return res.status(500).json({ error: "Internal server error" });
  }
}

export async function notificationDetailHandler(req: Request, res: Response) {
  const notificationId = String(req.params.notificationId);

  try {
    const notification = await db.vendorNotification.findUnique({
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

    const impactsWithDetails = await Promise.all(
      notification.impacts.map(async (impact) => {
        const codeLocations = await db.codeLocation.findMany({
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
      })
    );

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
  } catch (error) {
    logger.error({ error, notificationId }, "Failed to fetch notification detail");
    return res.status(500).json({ error: "Internal server error" });
  }
}

export async function repositoryImpactsHandler(req: Request, res: Response) {
  const repositoryId = String(req.params.repositoryId);

  try {
    const impacts = await db.notificationImpact.findMany({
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
  } catch (error) {
    logger.error({ error, repositoryId }, "Failed to fetch repository impacts");
    return res.status(500).json({ error: "Internal server error" });
  }
}