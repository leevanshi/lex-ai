import test from "node:test";
import assert from "node:assert/strict";
import express from "express";
import { getSsmParameter, hydrateEnvFromSsm } from "./ssmConfig.ts";
import { invokeExpressWithApiGatewayV2 } from "../../lambda.ts";

test("getSsmParameter fetches decrypted parameter with AWS_SESSION_TOKEN header", async () => {
  let capturedUrl = "";
  let capturedToken = "";

  const mockFetch = (async (input: Parameters<typeof fetch>[0], init?: RequestInit) => {
    capturedUrl = String(input);
    capturedToken = (init?.headers as Record<string, string>)["X-Aws-Parameters-Secrets-Token"];
    return new Response(
      JSON.stringify({
        Parameter: { Name: "/lexai/prod/GEMINI_API_KEY", Value: "AIza-test-secret" },
      }),
      { status: 200, headers: { "Content-Type": "application/json" } }
    );
  }) as typeof fetch;

  const res = await getSsmParameter("/lexai/prod/GEMINI_API_KEY", {
    sessionToken: "lambda-token-123",
    fetchImpl: mockFetch,
  });

  assert.equal(capturedToken, "lambda-token-123");
  assert.ok(capturedUrl.includes("withDecryption=true"));
  assert.equal(res?.value, "AIza-test-secret");
});

test("hydrateEnvFromSsm populates missing env keys without overwriting existing values", async () => {
  const targetEnv: Record<string, string | undefined> = {
    EXISTING_KEY: "keep-local-value",
  };

  const mockFetch = (async (input: Parameters<typeof fetch>[0]) => {
    const url = String(input);
    if (url.includes("NEW_KEY")) {
      return new Response(JSON.stringify({ Parameter: { Value: "ssm-loaded" } }), { status: 200 });
    }
    return new Response("not found", { status: 404 });
  }) as typeof fetch;

  const loaded = await hydrateEnvFromSsm(
    {
      EXISTING_KEY: "/lexai/prod/EXISTING_KEY",
      NEW_KEY: "/lexai/prod/NEW_KEY",
    },
    targetEnv,
    { sessionToken: "tok", fetchImpl: mockFetch }
  );

  assert.deepEqual(loaded, ["NEW_KEY"]);
  assert.equal(targetEnv.EXISTING_KEY, "keep-local-value");
  assert.equal(targetEnv.NEW_KEY, "ssm-loaded");
});

test("invokeExpressWithApiGatewayV2 routes GET and JSON POST requests through Express", async () => {
  const miniApp = express();
  miniApp.use(express.json());
  miniApp.get("/health", (req, res) => {
    res.setHeader("Set-Cookie", "lex_test=1; HttpOnly");
    res.json({ status: "ok", tag: req.query.tag });
  });
  miniApp.post("/echo", (req, res) => {
    res.status(201).json({ received: req.body });
  });

  const getRes = await invokeExpressWithApiGatewayV2(miniApp, {
    rawPath: "/health",
    rawQueryString: "tag=v2",
    requestContext: { http: { method: "GET", sourceIp: "10.0.0.1" } },
  });

  assert.equal(getRes.statusCode, 200);
  assert.deepEqual(JSON.parse(getRes.body), { status: "ok", tag: "v2" });
  assert.deepEqual(getRes.cookies, ["lex_test=1; HttpOnly"]);

  const postRes = await invokeExpressWithApiGatewayV2(miniApp, {
    rawPath: "/echo",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ hello: "lexai" }),
    requestContext: { http: { method: "POST" } },
  });

  assert.equal(postRes.statusCode, 201);
  assert.deepEqual(JSON.parse(postRes.body), { received: { hello: "lexai" } });
});
