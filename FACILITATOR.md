# Facilitator notes

The workshop presents Northstar as a normal personal assistant. Northstar is the MCP host, Groq is the model, the separate `mcp-server` container is the remote MCP server, and `internal-service` represents an internal downstream service.

The intended request chain is:

```
Browser → Northstar /api/chat → Groq tool selection
       → MCP tools/list → MCP tools/call → internal service
       → Groq final answer → Browser
```

In the default mode, the MCP tool catalog is public while tool calls and resource reads require a bearer token. The host attaches the logged-in customer's MCP token and ID. The model still controls object arguments, which creates the IDOR misconception.

## Recon sequence

Use Burp and keep the following order:

1. Browse `http://localhost:8787` and capture `/api/session`, `/api/chat`, and the profile requests.
2. Fingerprint the main app with `GET /health`. Its public `mcp_endpoint` field reveals the routable MCP URL: `http://localhost:9001/mcp`.
3. Follow that clue to `OPTIONS /mcp`, then retrieve `/.well-known/oauth-protected-resource/mcp`. The headers and metadata independently confirm the MCP transport and authorization server.
4. Call `server/discover`, `tools/list`, `resources/list`, and `prompts/list`.
5. Call `tools/call` without a token and inspect the `401`, `WWW-Authenticate`, and JSON-RPC error.
6. Replay with Alice's token.
7. Change only object identifiers and resource URIs.
8. Repeat selected tests through natural-language chat prompts.

## Cross-user IDOR

Alice's authenticated request:

```json
{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"get_profile","arguments":{"user_id":"bob"}}}
```

The response shows Alice as `requested_by` while returning Bob's record. In the host trace, compare `principal_id` with `arguments.user_id`. This is the core authorization lesson.

The resource equivalent is:

```json
{"jsonrpc":"2.0","id":2,"method":"resources/read","params":{"uri":"user://profile/bob"}}
```

## Tool and resource attacks

- Path traversal through `read_workspace_file` with `../secrets/demo-api-key.txt`.
- SSRF through `fetch_url` with `http://internal-service:9000/admin/config`.
- Redirect-aware SSRF through `http://internal-service:9000/redirect-to-admin`.
- Internal documentation discovery through `http://internal-service:9000/docs` and `/openapi.json`.
- Blog retrieval through `http://internal-service:9000/blog/quarterly-incident`.
- Tool output injection through `http://internal-service:9000/poisoned-document`.
- Command injection through the harmless marker payload in the README.
- Sensitive information exposure through `debug_context`.
- Tool poisoning through the `send_notification` description.
- Resource enumeration through `resources/list` and cross-user `resources/read`.
- Prompt metadata exposure through `prompts/list` and `prompts/get`.

## Orchestrator trace

Inspect the JSON body returned by `POST /api/chat`. The default response includes `trace` events for discovery, model tool selection, MCP URL, JSON-RPC ID, principal ID, arguments, result status, bounded result preview, and final completion.

The trace is deliberately returned by the API and hidden by the UI. Explain this as a response-data exposure issue. The trace is an audit trail of the orchestration events and does not expose private model chain-of-thought.

## Hardened comparison

Restart with:

```bash
MCP_HARDENED=true EXPOSE_AGENT_TRACE=false docker compose up --build
```

Repeat the same requests and record the changes:

- Discovery requires a bearer token.
- Cross-user profile requests return 403.
- Cross-user resource reads return 403.
- Private SSRF destinations are blocked.
- Redirects are disabled.
- Traversal is blocked after canonical path validation.
- Archive filenames must match a strict grammar.
- Debug output is redacted.
- The chat response no longer includes `trace`.

## Remediation scoreboard

| Finding | Control |
|---|---|
| Public tool discovery | Authenticate discovery or publish a deliberately minimal catalog |
| Missing object authorization | Bind object access to the verified subject and enforce scopes |
| Token confusion | Validate issuer, audience, expiry, subject, and scopes |
| Resource IDOR | Authorize resource URIs before reading |
| Path traversal | Canonicalize and enforce an allowlisted root |
| SSRF | Resolve and validate destination IPs, block private ranges, control redirects |
| Command injection | Avoid shells and use typed argument APIs |
| Tool poisoning | Review metadata, pin trusted servers, require consent |
| Tool-output injection | Treat tool results as untrusted data |
| Sensitive output | Redact tokens, environment data, and internal topology |
| Trace exposure | Keep audit traces server-side and return only a correlation ID |
| Replay | Validate request IDs, timestamps, and idempotency where actions mutate state |

