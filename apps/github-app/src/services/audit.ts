import { db } from "@picket/db";
import { logger } from "../utils/logger.js";

/**
 * Phase 12: Audit log — every decision with evidence for post-hoc analysis
 * Centralizes auditLog.create calls with consistent schema
 */

export type AuditEvent =
  | "detection_started"
  | "detection_completed"
  | "classification_decided"
  | "classification_unsure"
  | "fix_generated"
  | "fix_generation_failed"
  | "patch_validation_passed"
  | "patch_validation_failed"
  | "delivery_created"
  | "delivery_downgraded_to_notify_only"
  | "delivery_issue_created"
  | "delivery_pr_created"
  | "delivery_github_failed"
  | "webhook_received"
  | "webhook_failed"
  | "code_location_scanned"
  | "vendor_release_detected";

export interface AuditContext {
  installationId?: string;
  repositoryId?: string;
  vendor?: string;
  symbol?: string;
  breakingChangeId?: string;
  fixId?: string;
  deliveryId?: string;
  metadata?: Record<string, unknown>;
}

export class AuditService {
  static async log(
    event: AuditEvent,
    level: "info" | "warn" | "error" | "debug" = "info",
    message: string,
    context: AuditContext = {}
  ): Promise<void> {
    try {
      await db.auditLog.create({
        data: {
          installationId: context.installationId,
          repositoryId: context.repositoryId,
          event,
          level,
          message,
          metadata: {
            vendor: context.vendor,
            symbol: context.symbol,
            breakingChangeId: context.breakingChangeId,
            fixId: context.fixId,
            deliveryId: context.deliveryId,
            ...context.metadata,
            timestamp: new Date().toISOString(),
          } as any,
        },
      });
      logger.debug({ event, level, ...context }, message);
    } catch (err: any) {
      logger.warn({ err: err.message, event }, "Failed to write audit log");
    }
  }

  static async logDetection(
    repositoryId: string,
    vendor: string,
    fileCount: number,
    locationCount: number
  ): Promise<void> {
    await this.log("detection_completed", "info", `Detected ${locationCount} locations in ${fileCount} files for ${vendor}`, {
      repositoryId,
      vendor,
      metadata: { fileCount, locationCount },
    });
  }

  static async logClassification(
    breakingChangeId: string,
    symbol: string,
    classification: string,
    confidence: number,
    evidence: { diff: string; changelogExcerpt: string }
  ): Promise<void> {
    const event = classification === "unsure" ? "classification_unsure" : "classification_decided";
    const level = classification === "unsure" ? "warn" : "info";
    await this.log(event as AuditEvent, level as any, `Classified ${symbol} as ${classification} (${confidence})`, {
      breakingChangeId,
      symbol,
      metadata: { classification, confidence, evidence },
    });
  }

  static async logFix(
    fixId: string,
    repositoryId: string,
    symbol: string,
    fileCount: number,
    heuristicUsed: boolean
  ): Promise<void> {
    await this.log("fix_generated", "info", `Fix ${fixId} generated for ${symbol} across ${fileCount} files (heuristic=${heuristicUsed})`, {
      fixId,
      repositoryId,
      symbol,
      metadata: { fileCount, heuristicUsed },
    });
  }

  static async logValidation(
    fixId: string,
    repositoryId: string,
    passed: boolean,
    issues: string[]
  ): Promise<void> {
    await this.log(
      passed ? "patch_validation_passed" : "patch_validation_failed",
      passed ? "info" : "warn",
      `Validation ${passed ? "passed" : "failed"} for ${fixId}: ${issues.slice(0, 2).join("; ") || "no issues"}`,
      {
        fixId,
        repositoryId,
        metadata: { passed, issues },
      }
    );
  }

  static async logDelivery(
    deliveryId: string,
    repositoryId: string,
    mode: string,
    wasDowngraded: boolean,
    githubUrl?: string
  ): Promise<void> {
    const event = wasDowngraded ? "delivery_downgraded_to_notify_only" : "delivery_created";
    await this.log(event as AuditEvent, wasDowngraded ? "warn" : "info", `Delivery ${deliveryId} ${mode} ${wasDowngraded ? "(downgraded)" : ""} ${githubUrl ?? ""}`, {
      deliveryId,
      repositoryId,
      metadata: { mode, wasDowngraded, githubUrl },
    });
  }

  static async queryByRepository(
    repositoryId: string,
    limit = 50
  ): Promise<any[]> {
    return db.auditLog.findMany({
      where: { repositoryId },
      orderBy: { createdAt: "desc" },
      take: limit,
    });
  }

  static async queryByEvent(event: string, limit = 50): Promise<any[]> {
    return db.auditLog.findMany({
      where: { event },
      orderBy: { createdAt: "desc" },
      take: limit,
    });
  }
}
