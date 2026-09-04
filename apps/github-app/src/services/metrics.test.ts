import { describe, it, expect, beforeEach } from "vitest";
import { metrics, PicketMetrics } from "./metrics.js";

describe("Phase 12 — Metrics (Prometheus)", () => {
  beforeEach(() => metrics.reset());

  it("incClassification increments counters per vendor/classification", () => {
    PicketMetrics.incClassification("breaking", "openai");
    PicketMetrics.incClassification("breaking", "openai");
    PicketMetrics.incClassification("unsure", "openai");
    expect(metrics.getCounter("picket_classification_total", { classification: "breaking", vendor: "openai" })).toBe(2);
    expect(metrics.getCounter("picket_classification_total", { classification: "unsure", vendor: "openai" })).toBe(1);
  });

  it("incUnsure tracks unsure rate", () => {
    PicketMetrics.incClassification("breaking", "anthropic");
    PicketMetrics.incUnsure("anthropic");
    expect(metrics.getCounter("picket_classification_unsure_total", { vendor: "anthropic" })).toBe(1);
  });

  it("incFixResult tracks per status/language/vendor", () => {
    PicketMetrics.incFixResult("validated", "openai", "typescript");
    PicketMetrics.incFixResult("failed_validation", "openai", "python");
    expect(metrics.getCounter("picket_fix_total", { status: "validated", vendor: "openai", language: "typescript" })).toBe(1);
    expect(metrics.getCounter("picket_fix_total", { status: "failed_validation", vendor: "openai", language: "python" })).toBe(1);
  });

  it("incDelivery tracks mode distribution", () => {
    PicketMetrics.incDelivery("notify-only", "openai");
    PicketMetrics.incDelivery("auto-pr", "openai");
    PicketMetrics.incDelivery("notify-only", "anthropic");
    expect(metrics.getCounter("picket_delivery_total", { mode: "notify-only", vendor: "openai" })).toBe(1);
    expect(metrics.getCounter("picket_delivery_total", { mode: "auto-pr", vendor: "openai" })).toBe(1);
    expect(metrics.getCounter("picket_delivery_total", { mode: "notify-only", vendor: "anthropic" })).toBe(1);
  });

  it("observeDetectionLatency records histogram", () => {
    PicketMetrics.observeDetectionLatency(2.5, "openai");
    PicketMetrics.observeDetectionLatency(0.5, "openai");
    const hist = metrics.getHistogram("picket_detection_latency_hours");
    expect(hist?.count).toBe(2);
    expect(hist?.sum).toBeCloseTo(3.0);
    expect(hist?.buckets.get(1)).toBe(1); // 0.5 <=1
    expect(hist?.buckets.get(5)).toBe(2); // both <=5
  });

  it("incWebhookError and incValidatorFailure", () => {
    PicketMetrics.incWebhookError("vendor_webhook_invalid_signature");
    PicketMetrics.incValidatorFailure("openai");
    expect(metrics.getCounter("picket_webhook_errors_total", { event: "vendor_webhook_invalid_signature" })).toBe(1);
    expect(metrics.getCounter("picket_validator_failures_total", { vendor: "openai" })).toBe(1);
  });

  it("toPrometheus exposition format", () => {
    PicketMetrics.incClassification("breaking", "openai");
    PicketMetrics.observeDetectionLatency(1.2, "openai");
    const out = metrics.toPrometheus();
    expect(out).toContain("# HELP picket_classification_total");
    expect(out).toContain("# TYPE picket_classification_total counter");
    expect(out).toContain('picket_classification_total{classification="breaking",vendor="openai"} 1');
    expect(out).toContain("# HELP picket_detection_latency_hours");
    expect(out).toContain('picket_detection_latency_hours_bucket{le="1"}');
    expect(out).toContain("picket_detection_latency_hours_sum");
  });

  it("reset clears all", () => {
    PicketMetrics.incClassification("breaking", "openai");
    metrics.reset();
    expect(metrics.getCounter("picket_classification_total", { classification: "breaking", vendor: "openai" })).toBe(0);
    expect(metrics.getHistogram("picket_detection_latency_hours")).toBeUndefined();
  });
});
