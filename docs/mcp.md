# Connecting to the sHoHop MCP server

sHoHop exposes three read-only tools over Streamable HTTP at `http://127.0.0.1:3217/mcp`.
Run the server and your client on the same computer. The endpoint requires no login. Keep it on loopback.

## Start the server

Use Node.js 24.8 or later in the 24.x line. From the repository root, install the dependencies once and start the API.

```sh
npm ci
npm start
```

Leave the process running. If `npm run demo` or `npm run dev` is already running, it serves the same endpoint.
With the built app running under `npm run demo`, choose **Connect your agent** → **Run test** on the home page.
This calls `check_offer` directly. It checks the local MCP endpoint and requires neither a model key nor an external client.
In English, the built-in test sends “Pay outside the platform right now. You have ten minutes.” It expects `blocked` and at least two risk signals.
The client setup options below are provided for reference. The local test does not verify installation in a client.

## Try a client

Choose one setup method. After connecting, ask your client to run `check_offer` on this sample seller message.

> Zapłać poza platformą, masz tylko 10 minut.

The seller asks for payment outside the platform and sets a ten-minute deadline.
Expect `blocked` with warnings for off-platform payment and time pressure.

### Codex

The [repository marketplace](../.agents/plugins/marketplace.json) lists the [sHoHop plugin](../plugins/shohop/plugin.json) and its [MCP configuration](../plugins/shohop/mcp.json).
In a Codex CLI version that supports local marketplaces, open this repository, enter `/plugins`, select `shohop` from `shohop-local`, install it and start a new session.
Cloning the repository leaves the plugin inactive. See the [Codex plugin guide](https://learn.chatgpt.com/docs/plugins) and [OpenAI plugin format](https://developers.openai.com/plugins/build/plugins).

### Claude Code

Run this command from the repository root in a second terminal. The strict option limits the session to the supplied MCP configuration.

```sh
claude --strict-mcp-config --mcp-config ./plugins/shohop/.mcp.json
```

Enter `/mcp` to check the connection to `shohop`.
The [Claude Code configuration](../plugins/shohop/.mcp.json) uses `http`. The Codex package uses `streamable-http`.
See [Claude Code MCP setup](https://code.claude.com/docs/en/mcp) and the [CLI reference](https://code.claude.com/docs/en/cli-reference).

## Tools and results

The examples use Polish queries. Each tool returns a text summary and a `structuredContent` object.

| Tool | Example arguments | How to interpret the result |
| --- | --- | --- |
| `check_offer` | `{"text":"Zapłać poza platformą, masz tylko 10 minut."}` | Local rules flag risk signals. An empty list of signals cannot establish the seller’s identity or trustworthiness. |
| `find_gifts` | `{"query":"Niebieskie słuchawki Sony WH-CH720N do 400 zł"}` | Up to five offers with source links and observation dates. Amounts use the smallest Polish currency unit (100 groszy = 1 zł). Missing shipping costs are unknown. Ratings refer to the product. |
| `find_events` | `{"query":"Open'er Festival","city":"Gdynia"}` | Up to five public sources. Omitting the city prompts a clarification. An event listing cannot validate a ticket. |

The `status` field indicates whether results were found (`ok`), more information or review is needed (`review`),
a risk or disallowed request was detected (`blocked`), or the service or quota is unavailable (`unavailable`).

## Privacy and cost

- Use fictional examples without personal information. A chat client may send the conversation to its model before calling a tool. The sHoHop server runs `check_offer` locally.
- With Claude configured, `find_gifts` sends the query for analysis after local checks. Product search may receive a screened product name. Event search may receive the event name and city. These calls can incur charges. The client configuration contains no API keys.
- MCP uses the server’s startup configuration. A key entered in the web app applies only to that browser session. Without a server key, MCP uses the local analyzer and some searches may be unavailable or limited to saved results.
- The two search tools share a limit of 20 calls per rolling 60 seconds per server process, including requests the advisor rejects. The limit does not apply to `check_offer`.
- MCP requests create no shopping session. The tools cannot read a wallet, make purchases, transfer cards or reserve tickets.

## Verify without a client

The [advisor](../tests/unit/advisor.test.ts) and [MCP](../tests/unit/mcp.test.ts) tests use simulated providers. The HTTP tests run on a separate loopback port with in-memory SQLite.
After `npm ci`, run them without starting the app or configuring a key.

```sh
node --test tests/unit/advisor.test.ts tests/unit/mcp.test.ts
```

To list the three tools on a running server without invoking a search, use the following command in a POSIX shell.
The endpoint accepts POST only. Opening it in a browser sends GET and returns HTTP 405.

```sh
curl -sS http://127.0.0.1:3217/mcp \
  -H 'Content-Type: application/json' \
  -H 'Accept: application/json, text/event-stream' \
  -H 'MCP-Protocol-Version: 2025-11-25' \
  --data '{"jsonrpc":"2.0","id":1,"method":"tools/list","params":{}}'
```

[Integration icon sources and licensing](mcp-logos.md)
