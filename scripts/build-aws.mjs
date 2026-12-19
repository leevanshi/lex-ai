import { createRequire } from "node:module";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, statSync } from "node:fs";
import { cp, mkdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const apiDir = path.join(rootDir, "artifacts", "api-server");
const frontendDir = path.join(rootDir, "artifacts", "lexai");
const outDir = path.join(rootDir, "dist-aws");
const apiStageDir = path.join(outDir, "api");
const workerStageDir = path.join(outDir, "worker");
const frontendStageDir = path.join(outDir, "frontend");
const skipFrontend = process.argv.includes("--skip-frontend");

// Resolve esbuild from api-server's devDependencies
const esbuild = require(require.resolve("esbuild", { paths: [apiDir] }));

// Externalize only native / optional / unbundleable packages.
// Note: @aws-sdk/* is intentionally BUNDLED here so Lambda zips are 100% self-contained
// (including @aws-sdk/s3-request-presigner, which is not guaranteed in the Lambda runtime).
const EXTERNAL_PACKAGES = [
  "*.node",
  "sharp",
  "better-sqlite3",
  "sqlite3",
  "canvas",
  "bcrypt",
  "argon2",
  "fsevents",
  "re2",
  "farmhash",
  "xxhash-addon",
  "bufferutil",
  "utf-8-validate",
  "ssh2",
  "cpu-features",
  "dtrace-provider",
  "isolated-vm",
  "lightningcss",
  "pg-native",
  "oracledb",
  "mongodb-client-encryption",
  "nodemailer",
  "handlebars",
  "knex",
  "typeorm",
  "protobufjs",
  "onnxruntime-node",
  "@tensorflow/*",
  "@prisma/client",
  "@mikro-orm/*",
  "@grpc/*",
  "@swc/*",
  "@azure/*",
  "@opentelemetry/*",
  "@google-cloud/*",
  "@google/*",
  "googleapis",
  "firebase-admin",
  "@parcel/watcher",
  "@sentry/profiling-node",
  "@tree-sitter/*",
  "aws-sdk",
  "classic-level",
  "dd-trace",
  "ffi-napi",
  "grpc",
  "hiredis",
  "kerberos",
  "leveldown",
  "miniflare",
  "mysql2",
  "newrelic",
  "odbc",
  "piscina",
  "realm",
  "ref-napi",
  "rocksdb",
  "sass-embedded",
  "sequelize",
  "serialport",
  "snappy",
  "tinypool",
  "usb",
  "workerd",
  "wrangler",
  "zeromq",
  "zeromq-prebuilt",
  "playwright",
  "puppeteer",
  "puppeteer-core",
  "electron",
  "pino-pretty",
];

const ESM_BANNER = `import { createRequire as __bannerCrReq } from 'node:module';
import __bannerPath from 'node:path';
import __bannerUrl from 'node:url';

globalThis.require = __bannerCrReq(import.meta.url);
globalThis.__filename = __bannerUrl.fileURLToPath(import.meta.url);
globalThis.__dirname = __bannerPath.dirname(globalThis.__filename);
`;

function loadDotEnvIfPresent(envPath) {
  if (!existsSync(envPath)) return {};
  const loaded = {};
  const content = readFileSync(envPath, "utf8");
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const eqIndex = line.indexOf("=");
    if (eqIndex <= 0) continue;
    const key = line.slice(0, eqIndex).trim();
    const val = line.slice(eqIndex + 1).trim().replace(/^["']|["']$/g, "");
    loaded[key] = val;
  }
  return loaded;
}

function formatMb(bytes) {
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function zipDirectory(sourceDir, destinationZip) {
  if (process.platform === "win32") {
    execFileSync(
      "powershell",
      [
        "-NoProfile",
        "-NonInteractive",
        "-Command",
        `$ProgressPreference = 'SilentlyContinue'; Compress-Archive -Path '${sourceDir}\\*' -DestinationPath '${destinationZip}' -CompressionLevel Optimal -Force`,
      ],
      { stdio: "inherit" }
    );
    return;
  }

  execFileSync("zip", ["-qr", destinationZip, "."], {
    cwd: sourceDir,
    stdio: "inherit",
  });
}

async function bundleLambdaEntry({ entryPoint, outFile, label }) {
  console.log(`Bundling ${label}...`);
  await esbuild.build({
    entryPoints: [entryPoint],
    outfile: outFile,
    bundle: true,
    platform: "node",
    target: "node20",
    format: "esm",
    minify: true,
    sourcemap: false,
    external: EXTERNAL_PACKAGES,
    banner: { js: ESM_BANNER },
    logLevel: "warning",
  });

  const size = statSync(outFile).size;
  console.log(`  -> ${path.relative(rootDir, outFile)} (${formatMb(size)})`);
}

function runPnpm(args, extraEnv = {}) {
  const cmd = process.platform === "win32" ? "pnpm.cmd" : "pnpm";
  execFileSync(cmd, args, {
    cwd: rootDir,
    stdio: "inherit",
    shell: process.platform === "win32",
    env: { ...process.env, ...extraEnv },
  });
}

async function main() {
  console.log("Preparing Lex-AI AWS serverless deployment artifacts...");
  await rm(outDir, { recursive: true, force: true });
  await mkdir(apiStageDir, { recursive: true });
  await mkdir(workerStageDir, { recursive: true });

  // 1. Bundle self-contained Lambda handlers (no external @aws-sdk runtime mismatch)
  await bundleLambdaEntry({
    entryPoint: path.join(apiDir, "src", "lambda.ts"),
    outFile: path.join(apiStageDir, "lambda.mjs"),
    label: "API Lambda (lambda.mjs)",
  });
  await writeFile(
    path.join(apiStageDir, "package.json"),
    JSON.stringify({ name: "lexai-api-lambda", private: true, type: "module" }, null, 2) + "\n"
  );

  await bundleLambdaEntry({
    entryPoint: path.join(apiDir, "src", "lib", "ingestion", "worker.ts"),
    outFile: path.join(workerStageDir, "worker.mjs"),
    label: "Ingestion Worker Lambda (worker.mjs)",
  });
  await writeFile(
    path.join(workerStageDir, "package.json"),
    JSON.stringify({ name: "lexai-worker-lambda", private: true, type: "module" }, null, 2) + "\n"
  );

  // 2. Zip Lambda artifacts
  const apiZip = path.join(outDir, "api-lambda.zip");
  const workerZip = path.join(outDir, "worker-lambda.zip");
  console.log("Creating Lambda deployment ZIP archives...");
  zipDirectory(apiStageDir, apiZip);
  zipDirectory(workerStageDir, workerZip);

  const apiZipSize = statSync(apiZip).size;
  const workerZipSize = statSync(workerZip).size;
  console.log(`  -> ${path.relative(rootDir, apiZip)} (${formatMb(apiZipSize)})`);
  console.log(`  -> ${path.relative(rootDir, workerZip)} (${formatMb(workerZipSize)})`);

  if (apiZipSize > 50 * 1024 * 1024) {
    throw new Error(`api-lambda.zip exceeds Lambda 50 MB direct-upload limit (${formatMb(apiZipSize)})`);
  }

  // 3. Build React + Vite SPA for same-origin CloudFront hosting (VITE_API_BASE_URL="")
  if (!skipFrontend) {
    const dotEnv = loadDotEnvIfPresent(path.join(rootDir, ".env"));
    const clerkPubKey =
      process.env.VITE_CLERK_PUBLISHABLE_KEY ||
      process.env.CLERK_PUBLISHABLE_KEY ||
      dotEnv.VITE_CLERK_PUBLISHABLE_KEY ||
      dotEnv.CLERK_PUBLISHABLE_KEY ||
      "";

    if (!clerkPubKey) {
      console.warn(
        "WARNING: VITE_CLERK_PUBLISHABLE_KEY is not set; frontend build will need it configured before deployment."
      );
    }

    console.log("Building frontend SPA for CloudFront (VITE_API_BASE_URL='')...");
    runPnpm(["--filter", "@workspace/lexai", "run", "build"], {
      VITE_API_BASE_URL: "",
      ...(clerkPubKey ? { VITE_CLERK_PUBLISHABLE_KEY: clerkPubKey } : {}),
    });

    await cp(path.join(frontendDir, "dist", "public"), frontendStageDir, { recursive: true });
    console.log(`  -> ${path.relative(rootDir, frontendStageDir)} (ready for S3 sync)`);
  }

  console.log("\nAWS build complete. Artifacts in dist-aws/:");
  console.log("  - dist-aws/api-lambda.zip");
  console.log("  - dist-aws/worker-lambda.zip");
  if (!skipFrontend) {
    console.log("  - dist-aws/frontend/");
  }
}

main().catch((err) => {
  console.error("AWS build failed:", err);
  process.exit(1);
});
