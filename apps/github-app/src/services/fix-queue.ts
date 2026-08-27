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

  /**
   * Phase 8: default processor with two-stage validation + auto-downgrade.
   * Generate fix, validate independently, then create Delivery with downgrade if needed.
   */
  static async defaultProcessor(item: FixQueueItem): Promise<void> {
    const { FixGenerator } = await import("./fix-generator.js");
    const { PatchValidator } = await import("./patch-validator.js");
    const { DeliveryEngine } = await import("./delivery-engine.js");

    const impact = await db.notificationImpact.findUnique({
      where: { id: item.impactId },
      include: { repository: true, notification: { include: { vendor: true } } },
    });
    if (!impact) throw new Error(`Impact ${item.impactId} not found`);

    for (const bc of item.breakingChanges) {
      const relevant = item.codeLocations.filter((cl) => cl.symbolPath === bc.symbol);
      if (relevant.length === 0) continue;

      // Need breakingChangeId — try to find existing BreakingChange for this notification's vendor+symbol
      // For manual mode, we synthesize via VendorRelease path; fallback to placeholder handling
      let breakingChangeId: string | null = null;
      try {
        const recentRelease = await db.vendorRelease.findFirst({
          where: { vendorId: item.vendorId },
          orderBy: { releasedAt: "desc" },
        });
        if (recentRelease) {
          const bcRecord = await db.breakingChange.findFirst({
            where: { releaseId: recentRelease.id, symbol: bc.symbol },
          });
          if (bcRecord) breakingChangeId = bcRecord.id;
        }
      } catch {}

      const codeLocsForFix = relevant.map((cl) => ({
        filePath: cl.filePath,
        symbolPath: cl.symbolPath,
        startLine: cl.startLine,
        endLine: cl.endLine,
        surroundingContext: cl.surroundingContext,
        callSignature: cl.callSignature,
      }));

      const fileContents = new Map<string, string>();
      // Use surroundingContext as file content approximation for now
      for (const cl of relevant) {
        if (!fileContents.has(cl.filePath)) fileContents.set(cl.filePath, cl.surroundingContext);
      }

      let fix: any;
      let validation: any = null;

      if (breakingChangeId) {
        // Real path: generate, store, validate, deliver
        const result = await FixGenerator.generateStoreValidateAndDeliver(
          {
            breakingChange: {
              symbol: bc.symbol,
              oldSignature: bc.oldSignature,
              newSignature: bc.newSignature,
              description: bc.description,
              vendor: impact.notification.vendor.name,
              version: impact.notification.version,
            },
            breakingChangeId,
            repository: {
              id: impact.repositoryId,
              fullName: impact.repository.fullName,
              defaultBranch: impact.repository.defaultBranch,
            },
            codeLocations: codeLocsForFix as any,
            fileContents,
            vendorName: impact.notification.vendor.name,
          },
          { validate: true }
        );
        fix = result.fix;
        validation = result.validation;
      } else {
        // Manual mode without BreakingChange FK: dry-run generate + validate without DB FK
        const genResult = await FixGenerator.generate(
          {
            breakingChange: {
              symbol: bc.symbol,
              oldSignature: bc.oldSignature,
              newSignature: bc.newSignature,
              description: bc.description,
              vendor: impact.notification.vendor.name,
              version: impact.notification.version,
            },
            repository: {
              id: impact.repositoryId,
              fullName: impact.repository.fullName,
              defaultBranch: impact.repository.defaultBranch,
            },
            codeLocations: codeLocsForFix as any,
            fileContents,
            vendorName: impact.notification.vendor.name,
          },
          { useLLM: false }
        );

        validation = await PatchValidator.validate(
          {
            breakingChange: { symbol: bc.symbol, oldSignature: bc.oldSignature, newSignature: bc.newSignature, description: bc.description, vendor: impact.notification.vendor.name },
            patches: genResult.patches,
            fileContents,
            repository: { id: impact.repositoryId, fullName: impact.repository.fullName, defaultBranch: impact.repository.defaultBranch, mode: impact.repository.mode, autoPrEnabled: impact.repository.autoPrEnabled },
            codeLocations: codeLocsForFix as any,
          },
          { useLLM: false }
        );

        // Update impact with preview + validation
        await db.notificationImpact.update({
          where: { id: item.impactId },
          data: {
            status: validation.passed ? "fix_generated" : "fix_failed_validation",
            metadata: {
              ...(impact.metadata as any),
              generatedPatches: genResult.patches,
              explanation: genResult.explanation,
              validatorResult: { passed: validation.passed, issues: validation.issues, checks: validation.checks },
              effectiveMode: PatchValidator.getEffectiveDeliveryMode(impact.repository.mode, validation),
            } as any,
          },
        });
        logger.info({ impactId: item.impactId, symbol: bc.symbol, passed: validation.passed }, "FixQueue dry-run validated for manual mode");
        continue;
      }

      // For real path, DeliveryEngine already created delivery with auto-downgrade
      logger.info({ impactId: item.impactId, symbol: bc.symbol, fixId: fix.id, validationPassed: (validation as any)?.passed }, "FixQueue item processed with validation + delivery");
    }

    // Mark impact as done
    await db.notificationImpact.update({
      where: { id: item.impactId },
      data: { status: "fix_generated" },
    });
  }

  /** Convenience: process all queued items with default validation pipeline */
  static async processQueueWithValidation(): Promise<void> {
    return FixQueue.processQueue((item) => FixQueue.defaultProcessor(item));
  }
}