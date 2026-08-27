import { db } from "@picket/db";
import { logger } from "../utils/logger.js";
import type { ValidationResult } from "@picket/shared";
import { PatchValidator } from "./patch-validator.js";
import type { FilePatch } from "@picket/shared";

export type DeliveryMode = "notify-only" | "auto-pr";

export interface DeliveryDecision {
  requestedMode: DeliveryMode;
  effectiveMode: DeliveryMode;
  wasDowngraded: boolean;
  reason?: string;
  validatorResult?: ValidationResult | null;
}

export class DeliveryEngine {
  /**
   * Decide delivery mode with auto-downgrade per Phase 8.
   * If validation failed, force notify-only regardless of repo/installation setting.
   */
  static decideDeliveryMode(
    repo: { mode?: string | null; autoPrEnabled?: boolean | null } | null,
    validationResult: ValidationResult | null | undefined
  ): DeliveryDecision {
    const requested: DeliveryMode =
      repo?.autoPrEnabled && repo?.mode === "auto-pr" ? "auto-pr" : "notify-only";

    const effective = PatchValidator.getEffectiveDeliveryMode(requested, validationResult);
    const wasDowngraded = requested === "auto-pr" && effective === "notify-only";

    return {
      requestedMode: requested,
      effectiveMode: effective,
      wasDowngraded,
      reason: wasDowngraded
        ? `Auto-downgraded to notify-only: validation ${validationResult?.passed ? "passed" : "failed"} — ${validationResult?.issues.slice(0, 2).join("; ") || "validator issues"}`
        : undefined,
      validatorResult: validationResult ?? null,
    };
  }

  /**
   * Create a Delivery record (stub for Phase 9). Currently logs and writes DB entry with mode.
   * In Phase 9 this will create GitHub Issue or PR.
   */
  static async createDelivery(
    proposedFixId: string,
    repositoryId: string,
    validationResult: ValidationResult | null,
    explicitMode?: DeliveryMode
  ): Promise<{ id: string; mode: DeliveryMode; wasDowngraded: boolean }> {
    const repo = await db.repository.findUnique({ where: { id: repositoryId } });
    const decision = explicitMode
      ? {
          requestedMode: explicitMode,
          effectiveMode: PatchValidator.getEffectiveDeliveryMode(explicitMode, validationResult),
          wasDowngraded: explicitMode === "auto-pr" && PatchValidator.getEffectiveDeliveryMode(explicitMode, validationResult) === "notify-only",
          validatorResult: validationResult,
        } as DeliveryDecision
      : DeliveryEngine.decideDeliveryMode(repo, validationResult);

    const fix = await db.proposedFix.findUnique({ where: { id: proposedFixId } });
    if (!fix) throw new Error(`ProposedFix ${proposedFixId} not found`);

    // Idempotency: if delivery already exists for this fix+repo, return existing
    const existing = await db.delivery.findFirst({
      where: { fixId: proposedFixId, repositoryId },
    });
    if (existing) {
      logger.info({ deliveryId: existing.id, fixId: proposedFixId }, "Delivery already exists (idempotent)");
      return { id: existing.id, mode: existing.mode as DeliveryMode, wasDowngraded: decision.wasDowngraded };
    }

    const delivery = await db.delivery.create({
      data: {
        fixId: proposedFixId,
        repositoryId,
        mode: decision.effectiveMode,
        status: "pending",
      },
    });

    // Audit log
    try {
      await db.auditLog.create({
        data: {
          repositoryId,
          event: decision.wasDowngraded ? "delivery_downgraded_to_notify_only" : "delivery_created",
          level: decision.wasDowngraded ? "warn" : "info",
          message: decision.wasDowngraded
            ? `Delivery ${delivery.id} downgraded to notify-only (requested ${decision.requestedMode}) due to validation failure`
            : `Delivery ${delivery.id} created with mode ${decision.effectiveMode} for fix ${proposedFixId}`,
          metadata: {
            fixId: proposedFixId,
            repositoryId,
            requestedMode: decision.requestedMode,
            effectiveMode: decision.effectiveMode,
            wasDowngraded: decision.wasDowngraded,
            validatorPassed: validationResult?.passed ?? null,
            reason: decision.reason,
          } as any,
        },
      });
    } catch (err: any) {
      logger.warn({ error: err.message }, "Failed to write delivery audit log");
    }

    logger.info(
      { deliveryId: delivery.id, fixId: proposedFixId, mode: decision.effectiveMode, wasDowngraded: decision.wasDowngraded },
      "Delivery created"
    );

    // In Phase 9, here we would:
    // - if effectiveMode === 'notify-only' -> create GitHub Issue with patch
    // - if auto-pr -> create branch, commit, PR
    // For now we just record DB and leave GitHub integration for Phase 9.

    return { id: delivery.id, mode: decision.effectiveMode, wasDowngraded: decision.wasDowngraded };
  }

  /**
   * Helper to get patches from ProposedFix and validate downgrade.
   */
  static async deliverFix(
    proposedFixId: string,
    explicitMode?: DeliveryMode
  ): Promise<{ deliveryId: string; mode: DeliveryMode; wasDowngraded: boolean }> {
    const fix = await db.proposedFix.findUnique({
      where: { id: proposedFixId },
      include: { repository: true },
    });
    if (!fix) throw new Error(`ProposedFix ${proposedFixId} not found`);

    const validatorResult = fix.validatorResult as unknown as ValidationResult | null;
    const { id: deliveryId, mode, wasDowngraded } = await DeliveryEngine.createDelivery(
      proposedFixId,
      fix.repositoryId,
      validatorResult,
      explicitMode
    );

    // Update proposedFix status to delivered if delivery created
    // Do not overwrite failed_validation status — keep it but mark delivery
    // For now, just ensure status reflects validation
    return { deliveryId, mode, wasDowngraded };
  }
}
