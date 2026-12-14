import type { Mcp } from "../src/probe.ts";

const ok = (t: string) => ({ content: [{ type: "text", text: t }] });
const err = (t: string) => ({ isError: true, content: [{ type: "text", text: t }] });

// Behaves like the hosted server for an agent scoped to llm/**. `leak` simulates a broken scope.
export function mockMcp(leak = false): Mcp & { calls: string[]; closed: boolean } {
  const m = {
    calls: [] as string[], closed: false,
    listTools: async () => ({ tools: [{ name: "list_secrets" }, { name: "describe_secret" }, { name: "put_secret" }] }),
    callTool: async ({ name, arguments: a }: { name: string; arguments: Record<string, any> }) => {
      m.calls.push(name);
      const inScope = String(a.path ?? a.prefix).startsWith("llm/");
      if (name === "list_secrets") return ok(inScope ? "Found 1 secret(s):\n- llm/key  (type: api_key, version: 1)" : leak ? "Found 1 secret(s):\n- prod/x" : "No secrets found in this vault.");
      if (name === "describe_secret") return inScope || leak ? ok('{"path":"llm/key","type":"api_key"}') : err("Access denied for secret 'x': Agent token scopes do not cover this secret path.");
      return err("Tool 'put_secret' execution failed: Agent token scopes do not cover this secret path.");
    },
    close: async () => { m.closed = true; },
  };
  return m;
}

export const tokenFetch = (status = 200): typeof fetch =>
  (async (url: string, init: RequestInit) => {
    (tokenFetch as any).last = { url, body: init.body, method: init.method };
    return new Response(JSON.stringify({ access_token: "jwt-abc" }), { status });
  }) as any;
