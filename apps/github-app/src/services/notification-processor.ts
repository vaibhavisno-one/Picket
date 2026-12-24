import { db } from "@picket/db";
import { logger } from "../utils/logger.js";
import { DependencyDetector } from "./dependency-detector.js";
import { VendorName } from "@picket/shared";
import { Octokit } from "@octokit/rest";

export interface BreakingChangeInput {
  symbol: string;
  oldSignature: Record<string, unknown>;
  newSignature: Record<string, unknown>;
  description: string;
}

export interface VendorNotificationPayload {
  vendor: VendorName;
  version: string;
  breakingChanges: BreakingChangeInput[];
}

export class NotificationProcessor {
  private octokit: Octokit;

  constructor(octokit: Octokit) {
    this.octokit = octokit;
  }

  async processNotification(notificationId: string): Promise<void> {
    const log = logger.child({ notificationId, service: "notification-processor" });

    try {
      await db.vendorNotification.update({
        where: { id: notificationId },
        data: { status: "processing" },
      });

      const notification = await db.vendorNotification.findUnique({
        where: { id: notificationId },
        include: { vendor: true },
      });

      if (!notification) {
        log.error("Notification not found");
        return;
      }

      const payload = notification.payload as unknown as VendorNotificationPayload;

      const reposUsingVendor = await db.repositoryVendor.findMany({
        where: { vendorId: notification.vendorId },
        include: { repository: true },
      });

      log.info({ 
        repositoryCount: reposUsingVendor.length,
        breakingChanges: payload.breakingChanges.length 
      }, "Found repositories using vendor; creating impacts");

      const impacts = await db.$transaction(async (tx) => {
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

      // Queue affected repositories after the scan. Jobs are persisted before
      // processing so a restart does not silently drop a beta notification.
      const { FixQueue } = await import("./fix-queue.js");
      const queued = await FixQueue.createFixQueueItems(notificationId);
      if (queued > 0) {
        await FixQueue.processQueueWithValidation({ octokit: this.octokit });
      }

      await db.vendorNotification.update({
        where: { id: notificationId },
        data: { processedAt: new Date(), status: "completed" },
      });

      log.info("Notification processing complete");
    } catch (error) {
      log.error({ error }, "Failed to process notification");
      await db.vendorNotification.update({
        where: { id: notificationId },
        data: { status: "failed" },
      });
      throw error;
    }
  }

  private async scanRepositoryForBreakingChanges(
    impactId: string,
    payload: VendorNotificationPayload,
    vendorId: string
  ): Promise<void> {
    const log = logger.child({ impactId, service: "notification-processor" });

    try {
      const impact = await db.notificationImpact.findUnique({
        where: { id: impactId },
        include: { repository: true },
      });

      if (!impact) {
        log.error("Impact not found");
        return;
      }

      const repo = impact.repository;

      await db.notificationImpact.update({
        where: { id: impactId },
        data: { status: "scanning" },
      });

      const detector = new DependencyDetector(this.octokit);

      await detector.detectAndStore(
        repo.id,
        repo.installationId,
        repo.fullName.split("/")[0],
        repo.fullName.split("/")[1],
        repo.defaultBranch
      );

      const codeLocations = await db.codeLocation.findMany({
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
        await db.notificationImpact.update({
          where: { id: impactId },
          data: { status: "no_matches" },
        });
        return;
      }

      log.info({ 
        repository: repo.fullName, 
        matchingLocations: codeLocations.length 
      }, "Found matching code locations for breaking changes");

      await db.notificationImpact.update({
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
          } as any,
        },
      });
    } catch (error) {
      log.error({ error }, "Failed to scan repository for breaking changes");
      await db.notificationImpact.update({
        where: { id: impactId },
        data: { status: "scan_failed" },
      });
    }
  }

  async scanAllRepositoriesForVendor(
    vendorName: VendorName,
    breakingChanges: BreakingChangeInput[],
    octokit: Octokit
  ): Promise<void> {
    const log = logger.child({ vendor: vendorName, service: "notification-processor" });

    const dbVendor = await db.vendor.findUnique({ where: { name: vendorName } });
    if (!dbVendor) {
      log.error("Vendor not found");
      return;
    }

    const reposUsingVendor = await db.repositoryVendor.findMany({
      where: { vendorId: dbVendor.id },
      include: { repository: true },
    });

    log.info({ repositoryCount: reposUsingVendor.length }, "Scanning all repositories for vendor");

    for (const rv of reposUsingVendor) {
      const repo = rv.repository;
      try {
        const detector = new DependencyDetector(octokit);
        await detector.detectAndStore(
          repo.id,
          repo.installationId,
          repo.fullName.split("/")[0],
          repo.fullName.split("/")[1],
          repo.defaultBranch
        );

        const codeLocations = await db.codeLocation.findMany({
          where: {
            repositoryId: repo.id,
            vendorId: dbVendor.id,
            symbolPath: { in: breakingChanges.map((bc) => bc.symbol) },
          },
        });

        if (codeLocations.length > 0) {
          log.info({ repository: repo.fullName, matches: codeLocations.length }, "Repository affected by breaking changes");
        }
      } catch (error) {
        log.error({ repository: repo.fullName, error }, "Failed to scan repository");
      }
    }
  }
}
