import { Request, Response } from "express";
import { metrics } from "../services/metrics.js";
import { AlertingService, DEFAULT_THRESHOLDS } from "../services/alerting.js";

function isAuthorized(req: Request): boolean {
  const secret = process.env.VENDOR_WEBHOOK_SECRET;
  if (!secret) return false;
  const token = req.headers["x-admin-secret"] as string;
  return token === secret;
}

export async function metricsHandler(req: Request, res: Response) {
  // Prometheus exposition - allow unauthenticated for scraping if PROMETHEUS_ALLOW_ANONYMOUS=true
  if (process.env.PROMETHEUS_ALLOW_ANONYMOUS !== "true") {
    if (!isAuthorized(req)) {
      return res.status(401).json({ error: "Unauthorized" });
    }
  }
  const body = metrics.toPrometheus();
  res.setHeader("Content-Type", "text/plain; version=0.0.4");
  return res.send(body);
}

export async function metricsJsonHandler(req: Request, res: Response) {
  if (!isAuthorized(req)) return res.status(401).json({ error: "Unauthorized" });
  const counters: any = (metrics as any).counters;
  const histograms: any = (metrics as any).histograms;
  return res.json({
    counters: [...counters.entries()].map(([k, v]: any) => ({ name: k, values: v })),
    histograms: [...histograms.entries()].map(([k, v]: any) => ({ name: k, histogram: v })),
    alerts: AlertingService.checkAll(DEFAULT_THRESHOLDS),
  });
}

export async function alertsHandler(req: Request, res: Response) {
  if (!isAuthorized(req)) return res.status(401).json({ error: "Unauthorized" });
  const alerts = AlertingService.checkAll(DEFAULT_THRESHOLDS);
  return res.json({ alerts, thresholds: DEFAULT_THRESHOLDS });
}

export async function healthMetricsHandler(req: Request, res: Response) {
  // For liveness probes - always 200 with basic metrics
  const alerts = AlertingService.checkAll(DEFAULT_THRESHOLDS);
  const hasCritical = alerts.some((a) => a.severity === "critical");
  const status = hasCritical ? "degraded" : "ok";
  return res.json({
    status,
    metrics: {
      classification_total: (metrics as any).counters.get("picket_classification_total")?.length ?? 0,
      delivery_total: (metrics as any).counters.get("picket_delivery_total")?.length ?? 0,
      fix_total: (metrics as any).counters.get("picket_fix_total")?.length ?? 0,
    },
    alerts,
    timestamp: new Date().toISOString(),
  });
}
