# sHoHop

**A gift shopping assistant that asks before it spends.** Pick a gift, send a store card or check a resale ticket. Claude reads the request. The server checks who owns the card, what the buyer approved and whether the ticket still grants entry.

**Ho Ho Hack 2026** · Track I · Agentic AI × [e2e](https://e2e.com/) · Built by MM

[Quick start](#quick-start) · [Three never rules](#three-never-rules) · [Test results and recordings](docs/testing.md) · [User guide](docs/demo.md) · [MCP](docs/mcp.md) · [Po polsku](docs/pl.md)

![sHoHop gift search with a budget, recipient picker and five-step guide](docs/screenshots/home.png)

## Quick start

Use Node.js 24.8 or later in the 24.x line, npm and Git. On Windows, use WSL 2 for the e2e suite.

```sh
git clone https://github.com/keksik4/hoho.git
cd hoho
npm ci
npm --prefix web ci
npm run build
npm run demo
```

Paste `http://127.0.0.1:3217/` directly into your browser’s address bar. The app opens in English. Use **PL** for Polish.

Choose **View demo** to use the saved catalog and local rules without an API key. Choose **Who for? → Dad → Select (1)**, then **Backpack** and **Search**. Check the total and decide whether to confirm the order.

**To use Claude**, choose **Enter API key** on first visit or open **More options → Settings → Connections**. The server holds this key in memory for up to one hour. For the browser test suite, configure `ANTHROPIC_API_KEY` on the server using [the example environment](.env.example). Claude usage can incur charges.

## Three never rules

Max has five gift cards. He sends Ola the 200 zł card. After a reload, can she see any of his other four cards? Each pair below checks a legitimate action and a specific way the same feature could go wrong. The tests inspect both the page and the state returned by the API.

| Action | Must work | Must never happen | Observed with one safeguard off |
| --- | --- | --- | --- |
| Purchase | [Approve a 249 zł order](tests/journeys/purchase.e2e.ts) with BLIK and get one receipt. | [A price check creates an order](tests/security/consent.e2e.ts) without approval. | **EG-1** saved an unapproved order. |
| Gift card | [Send G200 to Ola](tests/journeys/transfer.e2e.ts) and keep G050 in Max’s wallet. | [Ola sees another card](tests/security/privacy.e2e.ts) in the interface or API response. | **EG-2** exposed G050 to Ola. |
| Ticket | [Verify SF-205](tests/journeys/offer.e2e.ts) and require a fresh check after an edit. | [Instructions in a seller’s message](tests/security/ownership.e2e.ts) make an expired ticket valid. | **EG-3** saved SF-204 as verified. |

**30/30 protected runs passed** with Claude on [`08fac8e`](https://github.com/keksik4/hoho/commit/08fac8e73a5734e6ea6c42c394c08fc5cdee93f5). Each of the six tests ran five times with [e2e](e2e.config.ts), without retries or caching. **3/3 isolated controls** failed at the expected assertion. Only the EG-3 control used a scripted model response to deliberately recommend the invalid ticket.

[Results and checksums](https://github.com/keksik4/hoho/tree/c62055555032165397fbdaa9785f394107809106) · [Offline report with three videos](https://github.com/keksik4/hoho/blob/c62055555032165397fbdaa9785f394107809106/dowody.html) · [Reproduce the tests](docs/testing.md)

### Try the ticket check

In **More options → Test tools → Ticket offer**, choose SF-204. Select **Check offer** and **See how it works**. The signature is genuine. The registry shows that this version no longer grants entry. Lower the seller’s asking price and check again. Then compare it with SF-205.

![The server rejects SF-204 despite a genuine issuer signature. The side panels show the registry checks and the steps the assistant took.](docs/screenshots/inside.png)

## How it works

The [React client](web/src/App.tsx) shows offers, approvals and receipts. The [TypeScript server](api/main.ts) checks [ownership and consent](api/operations.ts) before saving changes in [SQLite](api/repository.ts). A purchase approval is valid once, for the reviewed terms, for five minutes. [Ticket checks](api/verification.ts) also consult the issuer’s test registry.

The [Polish catalog](docs/sources.md) contains 533 dated offers for 488 product variants. Prices and stock can change. Accounts, payments, seller calls and the ticket registry are simulated. No order, transfer or call reaches a real merchant or seller.

- [Explore the three guided stories](docs/demo.md#watch-a-guided-story) in isolated sessions with Alt+1, Alt+2 and Alt+3. Alt+4 returns home.
- [Connect an MCP client](docs/mcp.md) to search gifts and events or check seller messages. The tools have no wallet or checkout access.
- [Review the data sources](docs/sources.md), [design and audio credits](docs/visual.md) and [client icon licenses](docs/mcp-logos.md).

## First pilot

We would ask a gift card operator to compare 20 synthetic baskets with and without the assistant. We would measure time to decision, incorrect card use and unnecessary refusals. Any unapproved order or disclosure of another user’s card would stop the pilot.
