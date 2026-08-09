"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.logger = void 0;
exports.createChildLogger = createChildLogger;
const pino_1 = __importDefault(require("pino"));
const pino_pretty_1 = __importDefault(require("pino-pretty"));
const isDevelopment = process.env.NODE_ENV !== "production";
const streams = isDevelopment
    ? [
        {
            stream: (0, pino_pretty_1.default)({
                colorize: true,
                translateTime: "SYS:standard",
                ignore: "pid,hostname",
            }),
        },
    ]
    : [{ stream: process.stdout }];
exports.logger = (0, pino_1.default)({
    level: process.env.LOG_LEVEL || (isDevelopment ? "debug" : "info"),
    base: { service: "picket-github-app" },
}, pino_1.default.multistream(streams));
function createChildLogger(bindings) {
    return exports.logger.child(bindings);
}
