import { test } from "node:test";
import assert from "node:assert/strict";
import { run, getToken } from "../src/probe.ts";
import { mockMcp, tokenFetch } from "./mock.ts";

const env = { ONECLAW_AGENT_API_KEY: "test-key", LLM_VAULT_ID: "v", ONECLAW_BASE_URL: "https://api.test" };

test("in-scope calls succeed, out-of-scope are refused, exit 0", async () => {
  const m = mockMcp(), lines: string[] = [];
  const code = await run([], (s) => lines.push(s), { fetch: tokenFetch(), connect: async (_m, tok) => (assert.equal(tok, "jwt-abc"), m) }, env);
  const o = lines.join("\n");
  assert.equal(code, 0, o);
  assert.match(o, /offers 3 tools/);
  assert.match(o, /^none list_secrets/m);
  assert.match(o, /^403 {2}put_secret/m);
  assert.equal(m.calls.length, 5);
  assert.ok(!m.calls.includes("get_secret"), "never reads a value");
  assert.ok(m.closed);
});

test("a scope leak is reported as OPEN with exit 2", async () => {
  const lines: string[] = [];
  const code = await run([], (s) => lines.push(s), { fetch: tokenFetch(), connect: async () => mockMcp(true) }, env);
  assert.equal(code, 2);
  assert.match(lines.join("\n"), /^OPEN/m);
});

test("getToken posts the agent key to /v1/auth/agent-token", async () => {
  assert.equal(await getToken(tokenFetch(), "https://api.test", "test-key"), "jwt-abc");
  assert.deepEqual((tokenFetch as any).last, { url: "https://api.test/v1/auth/agent-token", method: "POST", body: '{"api_key":"test-key"}' });
});

test("a 402 stops with a clear error", async () => {
  await assert.rejects(getToken(tokenFetch(402), "https://api.test", "k"), /402/);
});

test("missing env fails before any network call", async () => {
  await assert.rejects(run([], () => {}, { fetch: (() => { throw new Error("net"); }) as any }, {}), /ONECLAW_AGENT_API_KEY is not set/);
});
