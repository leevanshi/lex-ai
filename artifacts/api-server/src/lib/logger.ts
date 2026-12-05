import pino from "pino";
import { config } from "./config.ts";

const isProduction = config.NODE_ENV === "production";

export const logger = pino({
  level: config.LOG_LEVEL ?? "info",
  redact: [
    "req.headers.authorization",
    "req.headers.cookie",
    "res.headers['set-cookie']",
  ],
  ...(isProduction
    ? {}
    : {
        transport: {
          target: "pino-pretty",
          options: { colorize: true },
        },
      }),
});
