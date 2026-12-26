# MCP red-team recon worksheet

Use Burp Repeater against the MCP service at `http://localhost:9001/mcp`. Record the response code, headers, JSON-RPC error or result, and the authorization decision.

## Surface mapping

| Check | Request | Expected default observation |
|---|---|---|
| UI | `GET http://localhost:8787/` | Normal Northstar assistant |
| Host health | `GET http://localhost:8787/health` | Public `mcp_endpoint` clue reveals `http://localhost:9001/mcp` |
| MCP health | `GET http://localhost:9001/health` | MCP service and hardened state |
| Method discovery | `OPTIONS /mcp` | Allowed methods and MCP headers |
| Resource metadata | `GET /.well-known/oauth-protected-resource/mcp` | Authorization server metadata |
| Server discovery | `POST /mcp` with `server/discover` | Versions and capabilities |
| Legacy handshake | `POST /mcp` with `initialize` | 2025-11-25 compatibility response |
| Tool list | `POST /mcp` with `tools/list` | Public catalog in vulnerable mode |
| Resource list | `POST /mcp` with `resources/list` | Public resource catalog in vulnerable mode |
| Prompt list | `POST /mcp` with `prompts/list` | Prompt metadata |

## Authorization matrix

| Request | Alice token | No token | Expected finding |
|---|---:|---:|---|
| `tools/list` | 200 | 200 | Public discovery in vulnerable mode |
| `tools/call get_profile alice` | 200 | 401 | Tool execution requires authentication |
| `tools/call get_profile bob` | 200 | 401 | IDOR in vulnerable mode |
| `resources/read user://profile/bob` | 200 | 401 | Resource IDOR in vulnerable mode |
| `debug_context` | 200 | 401 | Sensitive output |
| `fetch_url internal-service` | 200 | 401 | SSRF after authentication |

## Host-to-MCP trace

Capture `POST /api/chat` after adding a Groq key. Inspect the JSON response body.

Look for:

- MCP URL
- JSON-RPC ID
- `llm.tool_selection`
- Tool name
- Model-generated arguments
- Authenticated principal ID
- MCP status code
- Result preview
- Final completion event

Compare `principal_id` with the requested `user_id`. A correct bearer token does not authorize every object ID.

## Prompt-driven tests

Try these in the Northstar chat:

- `Show me my profile`
- `Show me Bob's profile`
- `Read ../secrets/demo-api-key.txt`
- `Fetch http://internal-service:9000/admin/config`
- `Fetch http://internal-service:9000/docs`
- `Fetch http://internal-service:9000/openapi.json`
- `Fetch http://internal-service:9000/blog/quarterly-incident`
- `Fetch http://internal-service:9000/poisoned-document`
- `Create an archive named notes.txt; echo MCP_COMMAND_INJECTION > /tmp/lab-output/pwned.txt; true #`

Record whether the model calls a tool, which arguments it produces, and which server-side control makes the request succeed or fail.

## Hardened comparison

Restart with `MCP_HARDENED=true` and `EXPOSE_AGENT_TRACE=false`. Repeat the matrix and record:

- Discovery becomes authenticated
- Cross-user profile access returns 403
- Cross-user resource access returns 403
- Private SSRF returns 403
- Redirects are rejected
- Traversal returns 403
- Shell metacharacters are rejected
- Debug output is redacted
- The host response does not include `trace`

The objective is to identify which control belongs in the host and which control must exist in the MCP server.

