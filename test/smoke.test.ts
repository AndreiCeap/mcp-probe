// The one live test (ONECLAW_SMOKE=1, real keys in .env). One token exchange + about 7 MCP calls.
import { test } from "node:test";
import assert from "node:assert/strict";
import { run } from "../src/probe.ts";

test("live: scoped agent reaches llm/** metadata only", { skip: process.env.ONECLAW_SMOKE !== "1" }, async () => {
  const lines: string[] = [];
  assert.equal(await run([], (s) => lines.push(s)), 0, lines.join("\n"));
  assert.ok(!/ocv_[A-Za-z0-9]/.test(lines.join("\n")));
});
