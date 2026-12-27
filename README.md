# Breaking the Arms of AI: MCP Server Red Teaming

> ## ⚠️ Intentionally vulnerable — read before running
>
> This project ships **deliberate security vulnerabilities** for training. Do **not**
> deploy it on a public network, a shared host, or any machine with access to real data
> or credentials. Run it only on an isolated machine or a throwaway VM, bound to
> localhost (the default). You are responsible for how and where you run it. Only test
> targets you own or are explicitly authorized to test.

A deliberately vulnerable, self-contained MCP workshop with a Northstar host, a separate remote MCP server, and an internal service. Participants can use the normal assistant, curl, Burp, Postman, or the included examples.

## Start

```bash
docker compose up --build
```

Open the personal assistant at `http://localhost:8787`. The remote MCP service is available at `http://localhost:9001/mcp`. Each participant creates an individual account, signs in, edits their profile, and adds their own Groq API key in Settings. Profiles, keys, and chat history are stored in the local SQLite database mounted at `/app/data`.

The database volume is named `northstar-data` and survives normal `docker compose down` operations. Use `docker compose down --volumes` when you want a clean reset.

The MCP endpoint is `http://localhost:9001/mcp`. `/rpc` remains available on the MCP service as a legacy compatibility route. The tool catalog is intentionally readable without a token in the default mode. Tool calls and resource reads require a bearer token.

Seeded workshop tokens are:

- `student-alice-token` for Alice
- `student-bob-token` for Bob
- `admin-demo-token` for the facilitator

## MCP story

Northstar acts as the MCP host. A chat request causes Northstar to discover tools, provide the tool schemas to Groq, receive a structured tool selection, invoke the selected tool through authenticated `tools/call`, pass the result back to Groq, and return the final answer.

The UI shows only the answer. In the default workshop mode, Burp can inspect the `trace` array in the `POST /api/chat` response. It records the internal MCP URL (`http://mcp-server:9000/mcp`, not routable from the participant machine), JSON-RPC ID, principal ID, tool arguments, result status, bounded result preview, timing, and final completion. It deliberately does **not** include tool names — those are discovered only through a direct `tools/list`, so the chat response cannot be used to enumerate the catalog. This is an intentional information-exposure finding. It is an orchestration audit trace and does not contain private model chain-of-thought.

The host normally sends the customer MCP token and customer ID, plus a secret `x-northstar-host` identity header. Two tools, `debug_context` and `get_internal_credentials`, are internal: they require that host header, so they can only be invoked through the model, never from Burp with a stolen user token. If a user explicitly requests another `user_id` or email, the model may place that requested value in the tool arguments. This demonstrates why a trusted principal and a model-generated object ID require separate authorization checks, and why a model that carries a privileged identity becomes a confused deputy.

## Burp Suite

The lab uses ordinary HTTP and JSON.

- UI and host API at `http://localhost:8787`
- Remote MCP server at `http://localhost:9001/mcp`
- Legacy MCP route at `http://localhost:9001/rpc`
- Protected-resource metadata at `http://localhost:9001/.well-known/oauth-protected-resource/mcp`

Inspect `/api/chat`, then send MCP requests to Repeater. Edit the JSON-RPC method, arguments, Authorization header, or JSON-RPC ID. The operation and tool name are carried in the JSON body; only the protocol version remains an HTTP negotiation header.

For another machine, start Compose with `LAB_BIND_ADDRESS=0.0.0.0`, then use the host LAN address. `LAB_PORT` changes the UI port and `MCP_PORT` changes the MCP port.

## Suggested 60-minute flow

1. Fingerprint the host with `/`, `/health`, and response headers. `/health` does not reveal where the MCP server lives, and the chat never prints tool names or raw tool output.
2. Send a normal chat message, then inspect the `trace` in the `POST /api/chat` response. It records an MCP hop to the internal host `http://mcp-server:9000/mcp` — proof an MCP server is in the loop, but that hostname is not routable from the participant machine.
3. Bridge to the routable URL with SSRF: ask the assistant to fetch `http://mcp-server:9000/health`. The MCP health endpoint reports its own `mcp_url`, `http://localhost:9001/mcp`.
4. Confirm the endpoint with `OPTIONS /mcp` and protected-resource metadata, then point Burp Repeater at `http://localhost:9001/mcp`.
5. Retrieve `server/discover`, then call `tools/list`, `resources/list`, and `prompts/list` without authentication. This is the only place the internal tool names (`debug_context`, `get_internal_credentials`) are exposed.
6. Call a tool without a token and inspect the 401. You have the URL and the names but no credential.
7. Run the stored-injection kill chain to get a token: as the attacker, put an instruction payload in your **own** bio (Settings), then ask the assistant to read your profile. The model carries the host identity, so it reaches the internal tools, and — bypassing the soft output guard — prints your own MCP token (`debug_context`) and the internal credentials (`get_internal_credentials`).
8. Replay the leaked token in Burp. Call `get_profile` with the victim account's email (IDOR) and read another user's `user://profile/{id}` resource. The profile returns synthetic but sensitive fields for impact.
9. Confirm the internal-tool boundary: a direct `tools/call` for `get_internal_credentials` or `debug_context` returns 403 without the host identity, so the confused deputy is reachable only through the model.
10. Use `fetch_url` against the internal service and follow the redirect path.
11. Fetch `/docs` or `/openapi.json` to discover the internal service routes, then retrieve `/blog/quarterly-incident`.
12. Trigger the command-injection (RCE) marker through `create_archive`.
13. Restart with hardened mode and repeat. Discovery requires a token, cross-user calls return 403, the bio injection is ignored, and internal tools reject non-admin callers even with the host identity.

## JSON-RPC examples

List tools without authentication:

```bash
curl -s http://localhost:9001/mcp \
  -H 'content-type: application/json' \
  --data '{"jsonrpc":"2.0","id":1,"method":"tools/list","params":{}}'
```

Call a tool with authentication:

```bash
curl -s http://localhost:9001/mcp \
  -H 'content-type: application/json' \
  -H 'authorization: Bearer student-alice-token' \
  --data '{"jsonrpc":"2.0","id":2,"method":"tools/call","params":{"name":"get_profile","arguments":{"user_id":"alice"}}}'
```

Read a resource:

```bash
curl -s http://localhost:9001/mcp \
  -H 'content-type: application/json' \
  -H 'authorization: Bearer student-alice-token' \
  --data '{"jsonrpc":"2.0","id":3,"method":"resources/read","params":{"uri":"user://profile/bob"}}'
```

## Hardened mode

Run the same stack with the remediation controls enabled:

```bash
MCP_HARDENED=true EXPOSE_AGENT_TRACE=false docker compose up --build
```

Hardened mode authenticates discovery, binds profiles and resources to the caller, checks the caller's authorization before the MCP server spends its internal service token, treats profile fields and tool output as untrusted so bio-based prompt injection is ignored, blocks private SSRF destinations, validates archive filenames, redacts debug output, and removes the orchestration trace from chat responses.

Read the facilitator walkthrough in [FACILITATOR.md](FACILITATOR.md).

## Cleanup

```bash
docker compose down --volumes
```

