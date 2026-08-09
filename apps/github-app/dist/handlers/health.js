"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.healthCheckHandler = healthCheckHandler;
const probot_1 = require("probot");
const logger_js_1 = require("../utils/logger.js");
async function healthCheckHandler(req, res) {
    const startTime = Date.now();
    const checks = {
        github_api: false,
        database: false,
    };
    try {
        // Check GitHub API connectivity
        const octokit = new probot_1.ProbotOctokit({
            authStrategy: () => Promise.resolve({ type: "token", token: process.env.GITHUB_TOKEN || "" }),
        });
        await octokit.rest.users.getAuthenticated();
        checks.github_api = true;
    }
    catch (error) {
        logger_js_1.logger.warn({ error }, "GitHub API health check failed");
    }
    try {
        // Check database connectivity (will implement when DB is set up)
        // await db.$queryRaw`SELECT 1`;
        checks.database = true; // Placeholder
    }
    catch (error) {
        logger_js_1.logger.warn({ error }, "Database health check failed");
    }
    const allHealthy = Object.values(checks).every((v) => v === true);
    const response = {
        status: allHealthy ? "ok" : "degraded",
        timestamp: new Date().toISOString(),
        version: process.env.npm_package_version || "0.1.0",
        uptime: process.uptime(),
        checks,
    };
    const statusCode = allHealthy ? 200 : 503;
    res.status(statusCode).json(response);
}
