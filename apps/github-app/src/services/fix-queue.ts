import { db } from "@picket/db";
import { logger } from "../utils/logger.js";

export interface FixQueueItem {
  impactId: string;
  repositoryId: string;
  vendorId: string;
  breakingChanges: Array<{
    symbol: string;
    oldSignature: Record<string, unknown>;
    newSignature: Record<string, unknown>;
    description: string;
  }>;
  codeLocations: Array<{
    filePath: string;
    symbolPath: string;
    startLine: number;
    endLine: number;
    surroundingContext: string;
    callSignature: Record<string, unknown>;
  }>;
}

export class FixQueue {
  private static queue: FixQueueItem[] = [];
  private static processing = false;

  static enqueue(item: FixQueueItem): void {
    this.queue.push(item);
    logger.info({ queueLength: this.queue.length }, "Item added to fix queue");
  }

  static dequeue(): FixQueueItem | undefined {
    return this.queue.shift();
  }

  static isProcessing(): boolean {
    return this.processing;
  }

  static setProcessing(value: boolean): void {
    this.processing = value;
  }

  static getQueueLength(): number {
    return this.queue.length;
  }

  static async processQueue(
    processor: (item: FixQueueItem) => Promise<void>
  ): Promise<void> {
    if (this.processing) {
      logger.debug("Queue already processing");
      return;
    }

    this.processing = true;

    while (this.queue.length > 0) {
      const item = this.dequeue();
      if (!item) break;

      try {
        logger.info({ impactId: item.impactId }, "Processing fix queue item");
        await processor(item);
        logger.info({ impactId: item.impactId }, "Fix queue item processed");
      } catch (error) {
        logger.error({ error, impactId: item.impactId }, "Fix queue item failed");
      }
    }

    this.processing = false;
  }

  static async createFixQueueItems(notificationId: string): Promise<number> {
    const impacts = await db.notificationImpact.findMany({
      where: { notificationId, status: "affected" },
      include: {
        notification: { include: { vendor: true } },
        repository: true,
      },
    });

    let created = 0;

    for (const impact of impacts) {
      if (!impact.metadata) continue;

      const metadata = impact.metadata as {
        matchingLocations: Array<{
          filePath: string;
          symbolPath: string;
          startLine: number;
          endLine: number;
        }>;
        breakingChanges: Array<{
          symbol: string;
          oldSignature: Record<string, unknown>;
          newSignature: Record<string, unknown>;
          description: string;
        }>;
      };

      const codeLocations = await db.codeLocation.findMany({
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
          callSignature: (cl.callSignature as Record<string, unknown>) || {},
        })),
      });

      created++;
    }

    logger.info({ created, notificationId }, "Created fix queue items");
    return created;
  }
}