import express, { type Express, type Request, type Response } from "express";
import helmet from "helmet";
import rateLimit from "express-rate-limit";
import cors from "cors";
import { pinoHttp } from "pino-http";
import { clerkMiddleware } from "@clerk/express";
import { publishableKeyFromHost } from "@clerk/shared/keys";
import { config } from "./lib/config";
import {
  CLERK_PROXY_PATH,
  clerkProxyMiddleware,
  getClerkProxyHost,
} from "./middlewares/clerkProxyMiddleware";
import router from "./routes";
import { logger } from "./lib/logger";
import { cloudwatchService } from "./lib/aws/cloudwatchService";
import { userAiQuotaGuard } from "./lib/security";

userAiQuotaGuard.configure(config.MAX_AI_REQUESTS_PER_USER);

const app: Express = express();

app.set("trust proxy", 1);
app.disable("x-powered-by");

app.use(
  helmet({
    crossOriginResourcePolicy: { policy: "cross-origin" },
  }),
);

const allowedOrigins = config.FRONTEND_URL.split(",")
  .map((origin) => origin.trim().replace(/\/+$/, ""))
  .filter(Boolean);

app.use(
  cors({
    credentials: true,
    origin(origin, callback) {
      // Allow same-origin / server-to-server / curl requests without an Origin header
      if (!origin) {
        callback(null, true);
        return;
      }
      const normalized = origin.replace(/\/+$/, "");
      if (allowedOrigins.includes(normalized)) {
        callback(null, true);
        return;
      }
      callback(new Error(`Origin ${origin} is not allowed by CORS policy`));
    },
  }),
);

app.use(
  pinoHttp({
    logger,
    serializers: {
      req(req) {
        return {
          id: req.id,
          method: req.method,
          url: req.url?.split("?")[0],
        };
      },
      res(res) {
        return {
          statusCode: res.statusCode,
        };
      },
    },
  }),
);

app.use(CLERK_PROXY_PATH, clerkProxyMiddleware());

app.use(express.json({ limit: "2mb" }));
app.use(express.urlencoded({ extended: true, limit: "2mb" }));

// Health check before Clerk middleware and rate limiter (no auth required)
app.get("/health", (_req, res) => {
  res.json({ status: "ok" });
});
app.get("/healthz", (_req, res) => {
  res.json({ status: "ok" });
});

const apiRateLimiter = rateLimit({
  windowMs: config.RATE_LIMIT_WINDOW,
  max: config.RATE_LIMIT_REQUESTS,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Too many requests, please try again later." },
});

app.use("/api", apiRateLimiter);

app.use("/api", (req, res, next) => {
  const startedAt = Date.now();
  res.on("finish", () => {
    cloudwatchService.recordApiRequest({
      route: req.path || "/api",
      method: req.method,
      statusCode: res.statusCode,
      latencyMs: Date.now() - startedAt,
    });
  });
  next();
});

app.use(
  clerkMiddleware((req) => ({
    publishableKey: publishableKeyFromHost(
      getClerkProxyHost(req) ?? "",
      config.CLERK_PUBLISHABLE_KEY,
    ),
  })),
);

app.use("/api", router);

// Global error handler
app.use((err: any, req: Request, res: Response, _next: express.NextFunction) => {
  if (err?.message?.includes("not allowed by CORS policy")) {
    res.status(403).json({ error: "CORS origin not allowed" });
    return;
  }

  if (err?.name === "MulterError") {
    const status = err.code === "LIMIT_FILE_SIZE" ? 413 : 400;
    res.status(status).json({ error: err.message || "Invalid file upload" });
    return;
  }

  if (err?.message?.startsWith("Unsupported file type")) {
    res.status(400).json({ error: err.message });
    return;
  }

  const clerkUserId = (req as any).clerkUserId || "unauthenticated";
  logger.error(
    {
      method: req.method,
      route: req.url,
      clerkUserId,
      errName: err?.name || typeof err,
      errMessage: err?.message || String(err),
    },
    "LexAI API Error",
  );

  res.status(500).json({
    error: "Internal server error",
    message: "Unable to process the request",
  });
});

export default app;
