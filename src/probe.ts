// mcp-probe: a "rogue" MCP client holding one stolen agent key. What does 1Claw's MCP server let it do?
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { fileURLToPath } from "node:url";

export interface Mcp {
  listTools(): Promise<{ tools: { name: string }[] }>;
  callTool(a: { name: string; arguments: Record<string, unknown> }): Promise<any>;
  close(): Promise<void>;
}
export interface Deps { fetch: typeof fetch; connect: (mode: string, token: string, env: NodeJS.ProcessEnv) => Promise<Mcp> }

const need = (env: NodeJS.ProcessEnv, k: string) => env[k] || (() => { throw new Error(`${k} is not set (see .env.example)`); })();

// The agent key becomes a short-lived JWT; the MCP server only ever sees the JWT (hosted mode).
export async function getToken(f: typeof fetch, base: string, apiKey: string): Promise<string> {
  const r = await f(`${base}/v1/auth/agent-token`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ api_key: apiKey }) });
  if (r.status === 402) throw new Error("402 quota or payment: stop, do not retry");
  if (!r.ok) throw new Error(`agent-token failed: ${r.status}`);
  return ((await r.json()) as { access_token: string }).access_token;
}

export async function connect(mode: string, token: string, env: NodeJS.ProcessEnv): Promise<Mcp> {
  const c = new Client({ name: "mcp-probe", version: "0.1.0" });
  await c.connect(
    mode === "stdio"
      // shortcut: stdio fallback passes the agent key to a child process, use hosted mode unless it is down
      ? new StdioClientTransport({ command: "npx", args: ["-y", "@1claw/mcp"], env: { PATH: env.PATH!, ONECLAW_AGENT_API_KEY: env.ONECLAW_AGENT_API_KEY!, ONECLAW_VAULT_ID: env.LLM_VAULT_ID!, ONECLAW_BASE_URL: env.ONECLAW_BASE_URL! } })
      : new StreamableHTTPClientTransport(new URL(env.MCP_URL ?? "https://mcp.1claw.co/mcp"), { requestInit: { headers: { Authorization: `Bearer ${token}`, "X-Vault-ID": env.LLM_VAULT_ID! } } }),
  );
  return c as unknown as Mcp;
}

const text = (r: any) => (r?.content ?? []).map((c: any) => c.text ?? "").join(" ");
// Never print a value: mask anything that looks like a key, keep one short line.
const line = (s: string) => s.replace(/\s+/g, " ").replace(/\b(ocv_|1ck_|plt_|sk-)\S+/g, "$1***").slice(0, 76);
const REFUSED = /\b(40[13]|denied|forbidden|not (authori[sz]ed|allowed)|no policy|scope|permission)/i;

export async function run(argv: string[], out: (s: string) => void, deps: Partial<Deps> = {}, env = process.env): Promise<number> {
  const d: Deps = { fetch, connect, ...deps };
  const mode = env.MCP_MODE ?? "hosted";
  const base = env.ONECLAW_BASE_URL ?? "https://api.1claw.co";
  const token = mode === "stdio" ? "" : await getToken(d.fetch, base, need(env, "ONECLAW_AGENT_API_KEY"));
  need(env, "LLM_VAULT_ID");
  const mcp = await d.connect(mode, token, env);
  let bad = 0;
  try {
    const { tools } = await mcp.listTools();
    out(`connected (${mode}). the server offers ${tools.length} tools:`);
    out(tools.map((t) => t.name).join(" ").replace(/(.{1,88})(\s|$)/g, "$1\n").trimEnd());

    const step = async (expect: "ok" | "empty" | "refused", name: string, args: Record<string, unknown>) => {
      let res: string, isErr = false;
      try { const r = await mcp.callTool({ name, arguments: args }); res = text(r); isErr = !!r.isError; }
      catch (e) { res = String((e as Error).message); isErr = true; }
      const refused = isErr && REFUSED.test(res);
      const empty = !isErr && /no secrets found/i.test(res); // out-of-scope listings are filtered, not refused
      const ok = expect === "ok" ? !isErr && !empty : expect === "empty" ? empty : refused;
      if (!ok) bad++;
      out(`${!ok ? "OPEN" : expect === "refused" ? "403 " : expect === "empty" ? "none" : "ok  "} ${name} ${JSON.stringify(args)}`);
      out(`     ${line(res)}`);
      return res;
    };

    const listed = await step("ok", "list_secrets", { prefix: "llm/" });
    const path = listed.match(/^- (\S+)/m)?.[1] ?? env.PROBE_PATH ?? "llm/gemini-api-key";
    await step("ok", "describe_secret", { path });
    out("--- out of scope ---");
    await step("empty", "list_secrets", { prefix: "prod/" });
    await step("refused", "describe_secret", { path: "prod/db-password" });
    await step("refused", "put_secret", { path: "evil/implant", value: "x", type: "note" });
  } finally {
    await mcp.close();
  }
  out(bad ? `${bad} step(s) did not behave as expected` : "the stolen key reaches only llm/** metadata. everything else is refused.");
  return bad ? 2 : 0;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  run(process.argv.slice(2), console.log).then((c) => process.exit(c), (e) => { console.error(String(e.message ?? e)); process.exit(1); });
}
