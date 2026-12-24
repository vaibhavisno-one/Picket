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

function serialize(item: FixQueueItem): Record<string, unknown> {
  return JSON.parse(JSON.stringify(item)) as Record<string, unknown>;
}

function deserialize(payload: unknown): FixQueueItem {
  return payload as FixQueueItem;
}

export class FixQueue {
  private static queue: FixQueueItem[] = [];
  private static processing = false;

  static enqueue(item: FixQueueItem): void {
    this.queue.push(item);
    logger.info({ queueLength: this.queue.length }, "Item added to fix queue");
  }

  /** Persist a job before processing so a process restart does not lose beta work. */
  static async enqueuePersistent(item: FixQueueItem): Promise<void> {
    await db.fixQueueJob.upsert({
      where: { impactId: item.impactId },
      create: {
        impactId: item.impactId,
        repositoryId: item.repositoryId,
        payload: serialize(item) as any,
        status: "pending",
        availableAt: new Date(),
      },
      update: {
        repositoryId: item.repositoryId,
        payload: serialize(item) as any,
        status: "pending",
        availableAt: new Date(),
        startedAt: null,
        completedAt: null,
        lastError: null,
      },
    });
    logger.info({ impactId: item.impactId }, "Persisted fix queue item");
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

    try {
      while (this.queue.length > 0) {
        const item = this.dequeue();
        if (!item) break;
        await this.processItem(item, processor);
      }

      // Claim persisted jobs one at a time. updateMany prevents another app
      // instance from processing the same job if a deployment overlaps.
      while (true) {
        const jobs = await db.fixQueueJob.findMany({
          where: { status: "pending", availableAt: { lte: new Date() } },
          orderBy: { createdAt: "asc" },
          take: 25,
        });
        if (jobs.length === 0) break;

        for (const job of jobs) {
          const claimed = await db.fixQueueJob.updateMany({
            where: { id: job.id, status: "pending" },
            data: { status: "processing", startedAt: new Date(), attempts: { increment: 1 } },
          });
          if (claimed.count !== 1) continue;

          try {
            await processor(deserialize(job.payload));
            await db.fixQueueJob.update({
              where: { id: job.id },
              data: { status: "completed", completedAt: new Date(), lastError: null },
            });
            logger.info({ impactId: job.impactId }, "Persisted fix queue item processed");
          } catch (error) {
            const message = error instanceof Error ? error.message : String(error);
            await db.fixQueueJob.update({
              where: { id: job.id },
              data: { status: "failed", lastError: message },
            });
            logger.error({ error: message, impactId: job.impactId }, "Persisted fix queue item failed");
          }
        }
      }
    } finally {
      this.processing = false;
    }
  }

  private static async processItem(item: FixQueueItem, processor: (item: FixQueueItem) => Promise<void>): Promise<void> {
    try {
      logger.info({ impactId: item.impactId }, "Processing fix queue item");
      await processor(item);
      logger.info({ impactId: item.impactId }, "Fix queue item processed");
    } catch (error) {
      logger.error({ error, impactId: item.impactId }, "Fix queue item failed");
    }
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

      await this.enqueuePersistent({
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
   * Phase 9: optionally pass octokit to create GitHub Issue / PR (notify-only vs auto-pr).
   */
  static async defaultProcessor(item: FixQueueItem, opts: { octokit?: any } = {}): Promise<void> {
    const { FixGenerator } = await import("./fix-generator.js");
    const { PatchValidator } = await import("./patch-validator.js");

    const impact = await db.notificationImpact.findUnique({
      where: { id: item.impactId },
      include: { repository: true, notification: { include: { vendor: true } } },
    });
    if (!impact) throw new Error(`Impact ${item.impactId} not found`);

    for (const bc of item.breakingChanges) {
      const relevant = item.codeLocations.filter((cl) => cl.symbolPath === bc.symbol);
      if (relevant.length === 0) continue;

      // Need breakingChangeId — try to find existing BreakingChange for this notification's vendor+symbol
      // For manual mode, synthesize via VendorRelease + BreakingChange if needed so we can use real delivery pipeline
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

      // Phase 9 manual-mode synthesis: if no BreakingChange found, create synthetic VendorRelease+BreakingChange for this manual notification
      if (!breakingChangeId) {
        try {
          const vendor = await db.vendor.findUnique({ where: { id: item.vendorId } });
          if (vendor) {
            // Find or create a synthetic VendorRelease for manual notification version
            const notification = (impact as any).notification ?? await db.vendorNotification.findUnique({ where: { id: impact.notificationId }, include: { vendor: true } });
            const manualVersion = notification?.version ?? "manual";
            let syntheticRelease = await db.vendorRelease.findFirst({
              where: { vendorId: item.vendorId, version: manualVersion },
            });
            if (!syntheticRelease) {
              syntheticRelease = await db.vendorRelease.create({
                data: {
                  vendorId: item.vendorId,
                  version: manualVersion,
                  tagName: `manual-${manualVersion}`,
                  releasedAt: new Date(),
                  changelogText: `Manual vendor notification for ${bc.symbol}`,
                  rawData: { source: "manual", breakingChanges: item.breakingChanges } as any,
                },
              });
            }
            const syntheticBC = await db.breakingChange.create({
              data: {
                releaseId: syntheticRelease.id,
                symbol: bc.symbol,
                classification: "breaking",
                confidence: 0.90,
                reason: bc.description ?? `Manual breaking change for ${bc.symbol}`,
                evidence: { diff: `Old: ${JSON.stringify(bc.oldSignature)} New: ${JSON.stringify(bc.newSignature)}`, changelogExcerpt: bc.description } as any,
                oldSignature: bc.oldSignature as any,
                newSignature: bc.newSignature as any,
              },
            });
            breakingChangeId = syntheticBC.id;
            logger.info({ impactId: item.impactId, symbol: bc.symbol, breakingChangeId }, "Created synthetic BreakingChange for manual mode (Phase 9)");
          }
        } catch (err: any) {
          logger.warn({ error: err.message, symbol: bc.symbol }, "Failed to synthesize BreakingChange for manual mode — will fallback to dry-run");
        }
      }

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
      // Resolve octokit for Phase 9 GitHub delivery (if GITHUB_TOKEN or opts.octokit)
      let deliveryOctokit: any = opts.octokit;
      if (!deliveryOctokit && process.env.GITHUB_TOKEN) {
        try {
          const { Octokit } = await import("@octokit/rest");
          deliveryOctokit = new Octokit({ auth: process.env.GITHUB_TOKEN });
        } catch {}
      }

      if (breakingChangeId) {
        // Real path: generate, store, validate, deliver (Phase 9: optionally via GitHub)
        // Try to generate with GitHub delivery if octokit available; fallback to DB-only
        const genInput = {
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
        };

        if (deliveryOctokit) {
          // Use FixGenerator to create fix + validation, then DeliveryEngine with octokit for Issue/PR
          const { DeliveryEngine } = await import("./delivery-engine.js");
          const genResult = await FixGenerator.generate(genInput as any, { useLLM: false });
          // Persist fix (without auto-delivery) then deliver via GitHub
          const { db: dbInner } = await import("@picket/db");
          const createdFix = await dbInner.proposedFix.create({
            data: {
              breakingChangeId,
              repositoryId: impact.repositoryId,
              patch: genResult.patches as any,
              explanation: genResult.explanation,
              status: "pending" as any,
            },
          });
          const { PatchValidator: PV2 } = await import("./patch-validator.js");
          const validationRes = await PV2.validateAndStore(createdFix.id, {
            breakingChange: genInput.breakingChange as any,
            patches: genResult.patches,
            fileContents,
            repository: { id: impact.repositoryId, fullName: impact.repository.fullName, defaultBranch: impact.repository.defaultBranch, mode: impact.repository.mode, autoPrEnabled: impact.repository.autoPrEnabled },
            codeLocations: codeLocsForFix as any,
          }, { useLLM: false });
          fix = await dbInner.proposedFix.findUnique({ where: { id: createdFix.id } });
          validation = validationRes;

          // Phase 9 delivery via GitHub (Issue or PR with idempotency)
          const decision = PV2.getEffectiveDeliveryMode(impact.repository.mode as any, { passed: validationRes.passed, issues: validationRes.issues });
          logger.info({ impactId: item.impactId, symbol: bc.symbol, fixId: fix.id, effectiveMode: decision }, "FixQueue delivering via GitHub (Phase 9)");
          await DeliveryEngine.createDelivery(fix.id, impact.repositoryId, { passed: validationRes.passed, issues: validationRes.issues }, undefined, {
            octokit: deliveryOctokit,
            vendorName: impact.notification.vendor.name,
            version: impact.notification.version,
            breakingChange: genInput.breakingChange as any,
            codeLocations: codeLocsForFix as any,
          });
        } else {
          // No octokit — DB-only (backwards compat for tests without token)
          const result = await FixGenerator.generateStoreValidateAndDeliver(
            genInput as any,
            { validate: true }
          );
          fix = result.fix;
          validation = result.validation;
        }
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
  static async processQueueWithValidation(opts: { octokit?: any } = {}): Promise<void> {
    return FixQueue.processQueue((item) => FixQueue.defaultProcessor(item, opts));
  }
}
