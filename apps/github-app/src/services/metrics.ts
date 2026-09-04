import { logger } from "../utils/logger.js";

/**
 * Phase 12: Metrics — Prometheus / OpenTelemetry style
 * Tracks: detection latency, classification accuracy, fix success rate, delivery mode distribution
 * Simple in-memory implementation with Prometheus text exposition at /metrics
 */

export type MetricLabels = Record<string, string>;

interface Counter {
  value: number;
  labels: MetricLabels;
}

interface Histogram {
  sum: number;
  count: number;
  buckets: Map<number, number>; // le -> count
}

class MetricsRegistry {
  private counters: Map<string, Counter[]> = new Map();
  private histograms: Map<string, Histogram> = new Map();
  private gauges: Map<string, { value: number; labels: MetricLabels }> = new Map();

  // Counter
  inc(name: string, labels: MetricLabels = {}, value = 1): void {
    const key = this.key(name, labels);
    let arr = this.counters.get(name);
    if (!arr) {
      arr = [];
      this.counters.set(name, arr);
    }
    let entry = arr.find((c) => this.key(name, c.labels) === key);
    if (!entry) {
      entry = { value: 0, labels };
      arr.push(entry);
    }
    entry.value += value;
  }

  // Histogram observe
  observe(name: string, value: number, buckets: number[] = [0.1, 0.5, 1, 2, 5, 10]): void {
    let hist = this.histograms.get(name);
    if (!hist) {
      hist = { sum: 0, count: 0, buckets: new Map(buckets.map((b) => [b, 0])) };
      // Add +Inf bucket
      hist.buckets.set(Infinity, 0);
      this.histograms.set(name, hist);
    }
    hist.sum += value;
    hist.count += 1;
    for (const le of hist.buckets.keys()) {
      if (value <= le) {
        hist.buckets.set(le, (hist.buckets.get(le) ?? 0) + 1);
      }
    }
  }

  // Gauge
  setGauge(name: string, value: number, labels: MetricLabels = {}): void {
    this.gauges.set(this.key(name, labels), { value, labels });
  }

  getCounter(name: string, labels: MetricLabels = {}): number {
    const arr = this.counters.get(name);
    if (!arr) return 0;
    const key = this.key(name, labels);
    const entry = arr.find((c) => this.key(name, c.labels) === key);
    return entry?.value ?? 0;
  }

  getHistogram(name: string): Histogram | undefined {
    return this.histograms.get(name);
  }

  // Prometheus exposition
  toPrometheus(): string {
    const lines: string[] = [];
    for (const [name, arr] of this.counters.entries()) {
      lines.push(`# HELP ${name} counter`);
      lines.push(`# TYPE ${name} counter`);
      for (const c of arr) {
        const labelStr = this.formatLabels(c.labels);
        lines.push(`${name}${labelStr} ${c.value}`);
      }
    }
    for (const [name, hist] of this.histograms.entries()) {
      lines.push(`# HELP ${name} histogram`);
      lines.push(`# TYPE ${name} histogram`);
      for (const [le, count] of [...hist.buckets.entries()].sort((a, b) => a[0] - b[0])) {
        const leStr = le === Infinity ? "+Inf" : String(le);
        lines.push(`${name}_bucket{le="${leStr}"} ${count}`);
      }
      lines.push(`${name}_sum ${hist.sum}`);
      lines.push(`${name}_count ${hist.count}`);
    }
    for (const [key, g] of this.gauges.entries()) {
      const name = key.split("{")[0];
      const labelStr = this.formatLabels(g.labels);
      lines.push(`${name}${labelStr} ${g.value}`);
    }
    return lines.join("\n") + "\n";
  }

  reset(): void {
    this.counters.clear();
    this.histograms.clear();
    this.gauges.clear();
  }

  private key(name: string, labels: MetricLabels): string {
    const labelStr = Object.entries(labels)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([k, v]) => `${k}="${v}"`)
      .join(",");
    return labelStr ? `${name}{${labelStr}}` : name;
  }

  private formatLabels(labels: MetricLabels): string {
    if (Object.keys(labels).length === 0) return "";
    const str = Object.entries(labels)
      .map(([k, v]) => `${k}="${v}"`)
      .join(",");
    return `{${str}}`;
  }
}

export const metrics = new MetricsRegistry();

// ─────────────────────────────────────────────────────────────
// Convenience helpers for Picket domains
// ─────────────────────────────────────────────────────────────

export const PicketMetrics = {
  // Detection latency: time from vendor release to issue/PR
  observeDetectionLatency(hours: number, vendor: string): void {
    metrics.observe("picket_detection_latency_hours", hours);
    metrics.inc("picket_detection_latency_count", { vendor });
    logger.debug({ vendor, hours }, "Metrics: detection latency observed");
  },

  // Classification: breaking / non-breaking / unsure
  incClassification(classification: string, vendor: string): void {
    metrics.inc("picket_classification_total", { classification, vendor });
  },

  // For accuracy tracking (when human feedback available)
  incClassificationAccuracy(isCorrect: boolean, vendor: string): void {
    metrics.inc("picket_classification_accuracy", { correct: String(isCorrect), vendor });
  },

  // Fix success: validated vs failed_validation
  incFixResult(status: string, vendor: string, language: string): void {
    metrics.inc("picket_fix_total", { status, vendor, language });
  },

  // Delivery mode distribution
  incDelivery(mode: string, vendor: string): void {
    metrics.inc("picket_delivery_total", { mode, vendor });
  },

  // Webhook errors
  incWebhookError(event: string): void {
    metrics.inc("picket_webhook_errors_total", { event });
  },

  // Validator failure
  incValidatorFailure(vendor: string): void {
    metrics.inc("picket_validator_failures_total", { vendor });
  },

  // Unsure rate
  incUnsure(vendor: string): void {
    metrics.inc("picket_classification_unsure_total", { vendor });
  },

  // For testing: get snapshot
  snapshot(): Record<string, any> {
    return {
      counters: [...(metrics as any).counters.entries()],
      histograms: [...(metrics as any).histograms.entries()],
    };
  },
};
