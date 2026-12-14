# mcp-probe

> **Threat:** a rogue MCP client holds a stolen agent key and goes shopping. **Result:** it reaches metadata of `llm/**` only; every other path gets a 403 or an empty list, writes included.

**A tiny MCP client that attacks its own agent key.** It connects to [1Claw](https://1claw.co)'s hosted MCP server and shows what a stolen key can actually do.

![mcp-probe demo](docs/demo.gif)

The probe exchanges an agent key for a short-lived JWT, connects with the official `@modelcontextprotocol/sdk` client, lists every tool the server offers (28), then:

- **In scope (`llm/**`):** `list_secrets` and `describe_secret` work. Only metadata comes back.
- **Out of scope:** `list_secrets` on `prod/` is silently empty, `describe_secret` and `put_secret` are refused with "Agent token scopes do not cover this secret path".

It never calls `get_secret`, so no secret value is ever fetched or printed. Output is masked and cut to one short line per call.

## How 1Claw is used

| 1Claw feature | File | Endpoint / tool |
|---|---|---|
| Agent key to short-lived JWT | `src/probe.ts` (`getToken`) | `POST /v1/auth/agent-token` |
| Hosted MCP server (streamable HTTP) | `src/probe.ts` (`connect`) | `https://mcp.1claw.co/mcp` with `Authorization: Bearer <jwt>` + `X-Vault-ID` |
| Tool discovery | `src/probe.ts` | MCP `tools/list` |
| Scoped read of one path | `src/probe.ts` | MCP tools `list_secrets`, `describe_secret` |
| Deny by default, path policy `llm/**` | `src/probe.ts` | refusals from `describe_secret` and `put_secret`, empty `list_secrets` |
| stdio fallback | `src/probe.ts` | `MCP_MODE=stdio` spawns `npx -y @1claw/mcp` |

Verified live on 2026-12-14: **hosted worked**, the stdio fallback was not needed.

## Run it

Needs Node 22.18+ and a Pro or Free 1Claw account with an agent that has a read policy on `llm/**`.

```bash
npm install
cp .env.example .env     # fill in the agent key and the vault id
npm run probe
npm test                 # mocked, no network
npm run smoke            # one live run: ONECLAW_SMOKE=1
```

The key lives only in `.env` (git-ignored). The probe exits 2 if any out-of-scope call is not refused.

MIT licensed.
