import { describe, it, expect, beforeEach } from "vitest";
import { metrics, PicketMetrics } from "./metrics.js";
import { AlertingService, DEFAULT_THRESHOLDS } from "./alerting.js";

describe("Phase 12 — Alerting thresholds", () => {
  beforeEach(() => metrics.reset());

  it("checkUnsureRate: no alert when below threshold", () => {
    PicketMetrics.incClassification("breaking", "openai");
    PicketMetrics.incClassification("breaking", "openai");
    PicketMetrics.incClassification("unsure", "openai"); // 1/3 = 33% but threshold 30% -> should alert? Let's test below
    // With 2 breaking 1 unsure = 33% >30 so should alert
    const alert = AlertingService.checkUnsureRate({ ...DEFAULT_THRESHOLDS, unsureRateThreshold: 0.5 });
    expect(alert).toBeNull();
  });

  it("checkUnsureRate: alerts when above threshold", () => {
    for (let i = 0; i < 7; i++) PicketMetrics.incClassification("unsure", "openai");
    for (let i = 0; i < 3; i++) PicketMetrics.incClassification("breaking", "openai");
    // 7/10 =70% >30%
    const alert = AlertingService.checkUnsureRate();
    expect(alert).not.toBeNull();
    expect(alert?.name).toBe("HighUnsureRate");
    expect(alert?.value).toBeCloseTo(0.7);
  });

  it("checkUnsureRate: critical when 1.5x threshold", () => {
    for (let i = 0; i < 9; i++) PicketMetrics.incClassification("unsure", "openai");
    for (let i = 0; i < 1; i++) PicketMetrics.incClassification("breaking", "openai");
    // 90% > 45% (1.5*30)
    const alert = AlertingService.checkUnsureRate();
    expect(alert?.severity).toBe("critical");
  });

  it("checkValidatorFailureRate: alerts on high failure", () => {
    for (let i = 0; i < 8; i++) PicketMetrics.incFixResult("failed_validation", "openai", "typescript");
    for (let i = 0; i < 2; i++) PicketMetrics.incFixResult("validated", "openai", "typescript");
    const alert = AlertingService.checkValidatorFailureRate();
    expect(alert).not.toBeNull();
    expect(alert?.name).toBe("HighValidatorFailureRate");
    expect(alert?.value).toBeCloseTo(0.8);
  });

  it("checkValidatorFailureRate: no alert when below threshold", () => {
    PicketMetrics.incFixResult("validated", "openai", "typescript");
    PicketMetrics.incFixResult("validated", "openai", "typescript");
    PicketMetrics.incFixResult("failed_validation", "openai", "typescript");
    // 1/3 =33% >20% so would alert, test with higher threshold
    const alert = AlertingService.checkValidatorFailureRate({ ...DEFAULT_THRESHOLDS, validatorFailureRateThreshold: 0.5 });
    expect(alert).toBeNull();
  });

  it("checkWebhookErrorRate: alerts when webhook errors high", () => {
    for (let i = 0; i < 5; i++) PicketMetrics.incWebhookError("vendor_webhook_invalid_signature");
    for (let i = 0; i < 5; i++) PicketMetrics.incDelivery("notify-only", "openai");
    // 5 errors / (5 errors +5 deliveries)=50% >10%
    const alert = AlertingService.checkWebhookErrorRate();
    expect(alert).not.toBeNull();
    expect(alert?.name).toBe("HighWebhookErrorRate");
  });

  it("checkAll returns all active alerts", () => {
    for (let i = 0; i < 9; i++) PicketMetrics.incClassification("unsure", "openai");
    for (let i = 0; i < 1; i++) PicketMetrics.incClassification("breaking", "openai");
    for (let i = 0; i < 9; i++) PicketMetrics.incFixResult("failed_validation", "openai", "typescript");
    for (let i = 0; i < 1; i++) PicketMetrics.incFixResult("validated", "openai", "typescript");
    const alerts = AlertingService.checkAll();
    expect(alerts.length).toBeGreaterThanOrEqual(2);
    expect(alerts.map((a) => a.name)).toContain("HighUnsureRate");
    expect(alerts.map((a) => a.name)).toContain("HighValidatorFailureRate");
  });

  it("no data returns no alerts", () => {
    const alerts = AlertingService.checkAll();
    expect(alerts).toHaveLength(0);
  });

  it("reset clears", () => {
    PicketMetrics.incClassification("unsure", "openai");
    AlertingService.reset();
    expect(AlertingService.checkAll()).toHaveLength(0);
  });
});
