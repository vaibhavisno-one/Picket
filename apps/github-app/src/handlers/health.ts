import { ProbotOctokit } from "probot";
import { logger } from "../utils/logger.js";

interface HealthResponse {
  status: "ok" | "degraded" | "down";
  timestamp: string;
  version: string;
  uptime: number;
  checks: {
    github_api: boolean;
    database: boolean;
  };
}

export async function healthCheckHandler(req: any, res: any) {
  const startTime = Date.now();
  const checks = {
    github_api: false,
    database: false,
  };

  try {
    // Check GitHub API connectivity
    const octokit = new ProbotOctokit({
      authStrategy: () => Promise.resolve({ type: "token", token: process.env.GITHUB_TOKEN || "" }),
    });
    await octokit.rest.users.getAuthenticated();
    checks.github_api = true;
  } catch (error) {
    logger.warn({ error }, "GitHub API health check failed");
  }

  try {
    // Check database connectivity (will implement when DB is set up)
    // await db.$queryRaw`SELECT 1`;
    checks.database = true; // Placeholder
  } catch (error) {
    logger.warn({ error }, "Database health check failed");
  }

  const allHealthy = Object.values(checks).every((v) => v === true);
  const response: HealthResponse = {
    status: allHealthy ? "ok" : "degraded",
    timestamp: new Date().toISOString(),
    version: process.env.npm_package_version || "0.1.0",
    uptime: process.uptime(),
    checks,
  };

  const statusCode = allHealthy ? 200 : 503;
  res.status(statusCode).json(response);
}