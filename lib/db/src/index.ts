import net from "net";
import { Duplex } from "stream";
import { drizzle } from "drizzle-orm/node-postgres";
import pg from "pg";
import * as schema from "./schema";

const { Pool } = pg;

if (!process.env.DATABASE_URL) {
  throw new Error(
    "DATABASE_URL must be set. Did you forget to provision a database?",
  );
}

const databaseUrl = process.env.DATABASE_URL;
const poolMax = Number(process.env.DB_POOL_MAX || 5);

function isNeonHost(urlStr: string): boolean {
  try {
    const parsed = new URL(urlStr);
    return parsed.hostname.endsWith(".neon.tech");
  } catch {
    return false;
  }
}

function createNeonWsStream(defaultHost: string): Duplex {
  let ws: WebSocket | null = null;
  let connected = false;

  const stream = new Duplex({
    read() {},
    write(chunk, _encoding, callback) {
      if (!ws || ws.readyState !== WebSocket.OPEN) {
        callback(new Error("Neon WebSocket is not open"));
        return;
      }
      try {
        ws.send(chunk);
        callback();
      } catch (err) {
        callback(err instanceof Error ? err : new Error(String(err)));
      }
    },
    final(callback) {
      try {
        ws?.close();
      } catch {
        // Ignore close errors during stream shutdown
      }
      callback();
    },
  });

  const compatStream = stream as Duplex & {
    setNoDelay: (noDelay?: boolean) => Duplex;
    setKeepAlive: (enable?: boolean, initialDelay?: number) => Duplex;
    ref: () => Duplex;
    unref: () => Duplex;
    connect: (_port: number, host?: string) => Duplex;
  };

  compatStream.setNoDelay = () => stream;
  compatStream.setKeepAlive = () => stream;
  compatStream.ref = () => stream;
  compatStream.unref = () => stream;
  compatStream.connect = (_port: number, host?: string) => {
    const targetHost = host || defaultHost;
    ws = new WebSocket(`wss://${targetHost}/v2`);
    ws.binaryType = "arraybuffer";

    ws.addEventListener("open", () => {
      connected = true;
      stream.emit("connect");
    });

    ws.addEventListener("message", (event) => {
      const data = event.data;
      if (data instanceof ArrayBuffer) {
        stream.push(Buffer.from(data));
      } else if (typeof data === "string") {
        stream.push(Buffer.from(data));
      }
    });

    ws.addEventListener("error", () => {
      stream.destroy(new Error("Neon WebSocket connection error"));
    });

    ws.addEventListener("close", () => {
      if (!connected) {
        stream.destroy(new Error("Neon WebSocket closed before connect"));
        return;
      }
      stream.push(null);
      stream.emit("close");
    });

    return stream;
  };

  stream._destroy = (err, callback) => {
    try {
      if (ws && (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING)) {
        ws.close();
      }
    } catch {
      // Ignore close errors on destroy
    }
    callback(err);
  };

  return stream;
}

/**
 * Probes whether PostgreSQL wire protocol on port 5432 responds to SSLRequest.
 * Some VPNs/firewalls complete local TCP SYN-ACK and then drop PG wire packets.
 */
function probePgWireOverTcp(hostname: string, port: number, timeoutMs = 1500): Promise<boolean> {
  return new Promise((resolve) => {
    let settled = false;
    const finish = (ok: boolean) => {
      if (settled) return;
      settled = true;
      socket.destroy();
      resolve(ok);
    };

    const socket = net.connect(port, hostname, () => {
      const sslRequest = Buffer.alloc(8);
      sslRequest.writeInt32BE(8, 0);
      sslRequest.writeInt32BE(80877103, 4);
      socket.write(sslRequest);
    });

    socket.setTimeout(timeoutMs, () => finish(false));
    socket.once("data", (buf) => {
      const code = Buffer.isBuffer(buf)
        ? buf.subarray(0, 1).toString("utf8")
        : String(buf).slice(0, 1);
      finish(code === "S" || code === "N");
    });
    socket.once("error", () => finish(false));
    socket.once("close", () => finish(false));
  });
}

function buildNeonWebSocketPool(urlStr: string): pg.Pool {
  const parsed = new URL(urlStr);
  const wsConn = new URL(urlStr);
  // TLS is terminated by wss:// on port 443; Neon /v2 proxy rejects PG SSLRequest.
  wsConn.searchParams.delete("sslmode");
  wsConn.searchParams.delete("channel_binding");

  const wsPool = new Pool({
    connectionString: wsConn.toString(),
    ssl: false,
    stream: () => createNeonWsStream(parsed.hostname),
    max: poolMax,
    idleTimeoutMillis: 20000,
    connectionTimeoutMillis: 15000,
  } as pg.PoolConfig);
  wsPool.on("error", (err) => {
    console.error("[db] Neon WebSocket pool error:", err.message);
  });
  return wsPool;
}

function buildStandardTcpPool(urlStr: string): pg.Pool {
  // Tuned for Neon Serverless PostgreSQL + Render Free Tier (handles scale-to-zero resume & small RAM)
  const tcpPool = new Pool({
    connectionString: urlStr,
    max: poolMax,
    idleTimeoutMillis: 20000,
    connectionTimeoutMillis: 15000,
  });
  tcpPool.on("error", (err) => {
    console.error("[db] PostgreSQL pool error:", err.message);
  });
  return tcpPool;
}

type PoolEvent = "connect" | "error" | "release" | "acquire" | "remove";

let resolvedPool: pg.Pool | null = null;
let resolvingPool: Promise<pg.Pool> | null = null;
const pendingListeners: Array<{ event: PoolEvent; listener: (...args: any[]) => void }> = [];

async function resolvePool(): Promise<pg.Pool> {
  if (resolvedPool) return resolvedPool;
  if (resolvingPool) return resolvingPool;

  resolvingPool = (async () => {
    const mode = (process.env.DB_TRANSPORT || "auto").toLowerCase();
    let useWebSocket = false;

    if (isNeonHost(databaseUrl)) {
      if (mode === "websocket") {
        useWebSocket = true;
      } else if (mode !== "tcp") {
        const parsed = new URL(databaseUrl);
        const port = Number(parsed.port || 5432);
        const tcpWorks = await probePgWireOverTcp(parsed.hostname, port);
        useWebSocket = !tcpWorks;
      }
    }

    const activePool = useWebSocket
      ? buildNeonWebSocketPool(databaseUrl)
      : buildStandardTcpPool(databaseUrl);

    for (const entry of pendingListeners) {
      activePool.on(entry.event as any, entry.listener);
    }
    pendingListeners.length = 0;

    resolvedPool = activePool;
    return activePool;
  })();

  try {
    return await resolvingPool;
  } catch (err) {
    resolvingPool = null;
    throw err;
  }
}

export const pool = {
  async query(queryTextOrConfig: any, values?: any) {
    const active = await resolvePool();
    return values !== undefined
      ? active.query(queryTextOrConfig, values)
      : active.query(queryTextOrConfig);
  },
  async connect() {
    const active = await resolvePool();
    return active.connect();
  },
  async end() {
    if (resolvedPool) {
      await resolvedPool.end();
      resolvedPool = null;
      resolvingPool = null;
    }
  },
  on(event: PoolEvent, listener: (...args: any[]) => void) {
    if (resolvedPool) {
      resolvedPool.on(event as any, listener);
    } else {
      pendingListeners.push({ event, listener });
    }
    return this;
  },
} as unknown as pg.Pool;

export const db = drizzle(pool, { schema });

export * from "./schema";
