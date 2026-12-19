import { EventEmitter } from "node:events";
import { PassThrough } from "node:stream";
import type { Express } from "express";
import { hydrateDefaultLexAiSecrets } from "./lib/aws/ssmConfig.ts";

export interface ApiGatewayV2Event {
  version?: string;
  routeKey?: string;
  rawPath?: string;
  rawQueryString?: string;
  cookies?: string[];
  headers?: Record<string, string | undefined>;
  requestContext?: {
    domainName?: string;
    http?: {
      method?: string;
      path?: string;
      sourceIp?: string;
      protocol?: string;
    };
  };
  body?: string;
  isBase64Encoded?: boolean;
}

export interface LambdaContextLike {
  callbackWaitsForEmptyEventLoop?: boolean;
  awsRequestId?: string;
}

export interface ApiGatewayV2Result {
  statusCode: number;
  headers: Record<string, string>;
  cookies?: string[];
  body: string;
  isBase64Encoded: boolean;
}

const BINARY_CONTENT_PREFIXES = [
  "application/pdf",
  "application/octet-stream",
  "application/vnd.openxmlformats-officedocument",
  "application/msword",
  "application/zip",
  "image/",
  "audio/",
  "video/",
];

function isBinaryContentType(contentType: string | undefined): boolean {
  if (!contentType) return false;
  const lower = contentType.toLowerCase();
  return BINARY_CONTENT_PREFIXES.some((prefix) => lower.startsWith(prefix));
}

/**
 * Dispatches an AWS API Gateway HTTP API v2 event through an Express 5 application
 * without requiring external serverless wrapper packages.
 */
export async function invokeExpressWithApiGatewayV2(
  app: Express,
  event: ApiGatewayV2Event
): Promise<ApiGatewayV2Result> {
  const method = (event.requestContext?.http?.method || "GET").toUpperCase();
  const rawPath = event.rawPath || event.requestContext?.http?.path || "/";
  const query = event.rawQueryString ? `?${event.rawQueryString}` : "";
  const url = `${rawPath}${query}`;

  const normalizedHeaders: Record<string, string> = {};
  for (const [k, v] of Object.entries(event.headers || {})) {
    if (typeof v === "string") {
      normalizedHeaders[k.toLowerCase()] = v;
    }
  }
  if (Array.isArray(event.cookies) && event.cookies.length > 0 && !normalizedHeaders.cookie) {
    normalizedHeaders.cookie = event.cookies.join("; ");
  }
  if (!normalizedHeaders.host && event.requestContext?.domainName) {
    normalizedHeaders.host = event.requestContext.domainName;
  }
  if (!normalizedHeaders["x-forwarded-proto"]) {
    normalizedHeaders["x-forwarded-proto"] = "https";
  }
  if (!normalizedHeaders["x-forwarded-for"] && event.requestContext?.http?.sourceIp) {
    normalizedHeaders["x-forwarded-for"] = event.requestContext.http.sourceIp;
  }

  const bodyBuffer = event.body
    ? Buffer.from(event.body, event.isBase64Encoded ? "base64" : "utf8")
    : Buffer.alloc(0);

  if (bodyBuffer.length > 0 && !normalizedHeaders["content-length"]) {
    normalizedHeaders["content-length"] = String(bodyBuffer.length);
  }

  return new Promise<ApiGatewayV2Result>((resolve, reject) => {
    const reqStream = new PassThrough() as any;
    reqStream.url = url;
    reqStream.originalUrl = url;
    reqStream.method = method;
    reqStream.headers = normalizedHeaders;
    reqStream.rawHeaders = Object.entries(normalizedHeaders).flat();
    reqStream.httpVersion = "1.1";
    reqStream.httpVersionMajor = 1;
    reqStream.httpVersionMinor = 1;
    const mockSocket = new PassThrough() as any;
    mockSocket.remoteAddress = event.requestContext?.http?.sourceIp || "127.0.0.1";
    mockSocket.encrypted = true;
    reqStream.socket = mockSocket;
    reqStream.connection = mockSocket;

    if (bodyBuffer.length > 0) {
      reqStream.end(bodyBuffer);
    } else {
      reqStream.end();
    }

    const responseHeaders: Record<string, string> = {};
    const setCookies: string[] = [];
    const chunks: Buffer[] = [];

    const resStream = new EventEmitter() as any;
    resStream.statusCode = 200;
    resStream.statusMessage = "OK";
    resStream.headersSent = false;
    resStream.finished = false;
    resStream.writableEnded = false;
    resStream.locals = {};

    resStream.setHeader = (name: string, value: string | number | string[]) => {
      const lower = name.toLowerCase();
      if (lower === "set-cookie") {
        setCookies.length = 0;
        const list = Array.isArray(value) ? value.map(String) : [String(value)];
        setCookies.push(...list);
      } else {
        responseHeaders[lower] = Array.isArray(value) ? value.join(", ") : String(value);
      }
      return resStream;
    };

    resStream.appendHeader = (name: string, value: string | number | string[]) => {
      const lower = name.toLowerCase();
      const list = Array.isArray(value) ? value.map(String) : [String(value)];
      if (lower === "set-cookie") {
        setCookies.push(...list);
      } else {
        const existing = responseHeaders[lower];
        responseHeaders[lower] = existing ? `${existing}, ${list.join(", ")}` : list.join(", ");
      }
      return resStream;
    };

    resStream.getHeader = (name: string) => {
      const lower = name.toLowerCase();
      if (lower === "set-cookie") return setCookies.length > 0 ? [...setCookies] : undefined;
      return responseHeaders[lower];
    };

    resStream.getHeaderNames = () => {
      const names = Object.keys(responseHeaders);
      if (setCookies.length > 0) names.push("set-cookie");
      return names;
    };

    resStream.getHeaders = () => ({
      ...responseHeaders,
      ...(setCookies.length > 0 ? { "set-cookie": [...setCookies] } : {}),
    });
    resStream.hasHeader = (name: string) => {
      const lower = name.toLowerCase();
      return lower === "set-cookie" ? setCookies.length > 0 : lower in responseHeaders;
    };
    resStream.removeHeader = (name: string) => {
      const lower = name.toLowerCase();
      if (lower === "set-cookie") {
        setCookies.length = 0;
      } else {
        delete responseHeaders[lower];
      }
    };
    resStream.req = reqStream;
    reqStream.res = resStream;
    resStream.writeHead = (
      statusCode: number,
      reasonOrHeaders?: string | Record<string, string | string[]>,
      maybeHeaders?: Record<string, string | string[]>
    ) => {
      resStream.statusCode = statusCode;
      const hdrs = typeof reasonOrHeaders === "object" ? reasonOrHeaders : maybeHeaders;
      if (hdrs) {
        for (const [k, v] of Object.entries(hdrs)) {
          resStream.setHeader(k, v);
        }
      }
      resStream.headersSent = true;
      return resStream;
    };
    resStream.flushHeaders = () => {
      resStream.headersSent = true;
    };

    resStream.write = (chunk: Buffer | string, encoding?: BufferEncoding) => {
      resStream.headersSent = true;
      if (chunk !== undefined && chunk !== null) {
        chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk, encoding || "utf8"));
      }
      return true;
    };

    resStream.end = (chunk?: Buffer | string, encoding?: BufferEncoding) => {
      if (chunk !== undefined && chunk !== null) {
        resStream.write(chunk, encoding);
      }
      resStream.headersSent = true;
      resStream.finished = true;
      resStream.writableEnded = true;
      resStream.emit("finish");
      resStream.emit("close");

      const fullBuffer = Buffer.concat(chunks);
      const isBase64Encoded = isBinaryContentType(responseHeaders["content-type"]);

      resolve({
        statusCode: resStream.statusCode,
        headers: responseHeaders,
        ...(setCookies.length > 0 ? { cookies: setCookies } : {}),
        body: isBase64Encoded ? fullBuffer.toString("base64") : fullBuffer.toString("utf8"),
        isBase64Encoded,
      });
      return resStream;
    };

    try {
      (app as any)(reqStream, resStream, (err?: unknown) => {
        if (err) {
          reject(err);
          return;
        }
        if (!resStream.writableEnded) {
          resStream.statusCode = 404;
          resStream.end(JSON.stringify({ error: "Not found" }));
        }
      });
    } catch (err) {
      reject(err);
    }
  });
}

let cachedAppPromise: Promise<Express> | null = null;

async function getInitializedApp(): Promise<Express> {
  if (!cachedAppPromise) {
    cachedAppPromise = (async () => {
      await hydrateDefaultLexAiSecrets();
      const mod = await import("./app.ts");
      return mod.default;
    })();
  }
  return cachedAppPromise;
}

/**
 * AWS Lambda API Gateway HTTP API v2 handler (`dist/lambda.mjs#handler`).
 */
export async function handler(
  event: ApiGatewayV2Event,
  context?: LambdaContextLike
): Promise<ApiGatewayV2Result> {
  if (context) {
    // Allow warm Lambda invocations to return immediately with an idle pg.Pool socket open.
    context.callbackWaitsForEmptyEventLoop = false;
  }
  const app = await getInitializedApp();
  return invokeExpressWithApiGatewayV2(app, event);
}
