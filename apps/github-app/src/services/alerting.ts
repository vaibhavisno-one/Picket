import { metrics } from "./metrics.js";
import { logger } from "../utils/logger.js";

/**
 * Phase 12: Alerting — thresholds for pipeline health
 * Checks: classification unsure rate, validator failure rate, webhook error rate
 */

export interface AlertThresholds {
  unsureRateThreshold: number; // e.g., 0.3 = 30% unsure
  validatorFailureRateThreshold: number; // e.g., 0.2 = 20% failures
  webhookErrorRateThreshold: number; // e.g., 0.1
  windowMinutes: number;
}

export const DEFAULT_THRESHOLDS: AlertThresholds = {
  unsureRateThreshold: 0.3,
  validatorFailureRateThreshold: 0.2,
  webhookErrorRateThreshold: 0.1,
  windowMinutes: 60,
};

export interface Alert {
  name: string;
  severity: "warning" | "critical";
  message: string;
  value: number;
  threshold: number;
  labels?: Record<string, string>;
}

export class AlertingService {
  static checkUnsureRate(thresholds = DEFAULT_THRESHOLDS): Alert | null {
    // Sum all classifications
    let totalCount = 0;
    let unsureCount = 0;
    const counters: Map<string, any> = (metrics as any).counters;
    const arr = counters.get("picket_classification_total") ?? [];
    for (const c of arr) {
      totalCount += c.value;
      if (c.labels.classification === "unsure") unsureCount += c.value;
    }
    if (totalCount === 0) return null;
    const rate = unsureCount / totalCount;
    if (rate > thresholds.unsureRateThreshold) {
      const alert: Alert = {
        name: "HighUnsureRate",
        severity: rate > thresholds.unsureRateThreshold * 1.5 ? "critical" : "warning",
        message: `Classification unsure rate ${(rate * 100).toFixed(1)}% exceeds threshold ${(thresholds.unsureRateThreshold * 100).toFixed(0)}% (${unsureCount}/${totalCount})`,
        value: rate,
        threshold: thresholds.unsureRateThreshold,
      };
      logger.warn(alert, "Alert: High unsure rate");
      return alert;
    }
    return null;
  }

  static checkValidatorFailureRate(thresholds = DEFAULT_THRESHOLDS): Alert | null {
    const counters: Map<string, any> = (metrics as any).counters;
    const fixArr = counters.get("picket_fix_total") ?? [];
    let total = 0;
    let failed = 0;
    for (const c of fixArr) {
      total += c.value;
      if (c.labels.status === "failed_validation") failed += c.value;
    }
    if (total === 0) return null;
    const rate = failed / total;
    if (rate > thresholds.validatorFailureRateThreshold) {
      const alert: Alert = {
        name: "HighValidatorFailureRate",
        severity: rate > thresholds.validatorFailureRateThreshold * 1.5 ? "critical" : "warning",
        message: `Validator failure rate ${(rate * 100).toFixed(1)}% exceeds threshold ${(thresholds.validatorFailureRateThreshold * 100).toFixed(0)}% (${failed}/${total})`,
        value: rate,
        threshold: thresholds.validatorFailureRateThreshold,
      };
      logger.warn(alert, "Alert: High validator failure rate");
      return alert;
    }
    return null;
  }

  static checkWebhookErrorRate(thresholds = DEFAULT_THRESHOLDS): Alert | null {
    const counters: Map<string, any> = (metrics as any).counters;
    const webhookArr = counters.get("picket_webhook_errors_total") ?? [];
    const deliveryArr = counters.get("picket_delivery_total") ?? [];
    let webhookErrors = 0;
    let deliveries = 0;
    for (const c of webhookArr) webhookErrors += c.value;
    for (const c of deliveryArr) deliveries += c.value;
    const total = webhookErrors + deliveries;
    if (total === 0) return null;
    const rate = webhookErrors / total;
    if (rate > thresholds.webhookErrorRateThreshold) {
      const alert: Alert = {
        name: "HighWebhookErrorRate",
        severity: "warning",
        message: `Webhook error rate ${(rate * 100).toFixed(1)}% exceeds threshold ${(thresholds.webhookErrorRateThreshold * 100).toFixed(0)}%`,
        value: rate,
        threshold: thresholds.webhookErrorRateThreshold,
      };
      logger.warn(alert, "Alert: High webhook error rate");
      return alert;
    }
    return null;
  }

  static checkAll(thresholds = DEFAULT_THRESHOLDS): Alert[] {
    const alerts: Alert[] = [];
    const u = this.checkUnsureRate(thresholds);
    if (u) alerts.push(u);
    const v = this.checkValidatorFailureRate(thresholds);
    if (v) alerts.push(v);
    const w = this.checkWebhookErrorRate(thresholds);
    if (w) alerts.push(w);
    return alerts;
  }

  static reset(): void {
    metrics.reset();
  }
}
