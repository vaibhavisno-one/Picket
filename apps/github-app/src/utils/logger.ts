import pino from "pino";
import pretty from "pino-pretty";

const isDevelopment = process.env.NODE_ENV !== "production";

const streams = isDevelopment
  ? [
      {
        stream: pretty({
          colorize: true,
          translateTime: "SYS:standard",
          ignore: "pid,hostname",
        }),
      },
    ]
  : [{ stream: process.stdout }];

export const logger = pino(
  {
    level: process.env.LOG_LEVEL || (isDevelopment ? "debug" : "info"),
    base: { service: "picket-github-app" },
  },
  pino.multistream(streams)
);

export function createChildLogger(bindings: Record<string, unknown>) {
  return logger.child(bindings);
}