# sHoHop | Private demo playbook

## Start with Max

Use Node.js 24.x, version 24.8 or newer. Keep `ANTHROPIC_API_KEY` in the server environment or a private root `.env.local`, outside `web/`. Claude calls and hosted searches can incur charges. Run from the repository root.

```sh
npm ci
npm --prefix web ci
npm run build
npm run demo
```

Open [sHoHop](http://127.0.0.1:3217/) in one tab at 1280 × 720. English is the default. Enter a product or select **Who for?** and set a per-person limit. Each selected person triggers a separate search.

Choose **PL** by the logo to switch to Polish. On narrow phones the language switch is under **More options (…)**. This menu also contains **Test tools**. Confirm **Reset demo** to restore Max’s cards and clear custom profiles, orders and history for both accounts in this session. Costs remain recorded. Reloading preserves purchases in `.encore/shop.sqlite`.

Open **Cards & codes** for gift cards, order history and **Discount codes**. The six sHoHop test offers apply automatically to eligible new products. Select a matching item and check the discount on its price and receipt. Retailers do not issue or accept these codes.

Use fictional identities and requests. Profile names, descriptions and exact ages stay in the tab. The server may receive interests, age bands, gender, budget and free text. Keep personal details out of queries.

## Guided stories

Choose **Demos** or use a shortcut. **Pause** freezes playback. **Under the hood** reveals sources and server checks. **Alt+4** returns to the main menu. On touch screens use the home icon.

Each story uses fresh in-memory data, separate from the ordinary wallet. Cursor actions, approvals, seller replies and reactions are scripted. Claude analyses the requests. The server checks permissions and records simulated outcomes. An unexpected result stops playback. Store views illustrate dated public Polish listings. Prices and availability can change. No messages or payments reach sellers.

| Shortcut | What to point out |
| --- | --- |
| **Alt+1 · Dad** | A runner loves music. Budget 200 zł delivered. Check black JBL Tune 730BT headphones at Media Expert for 189 zł. Show the receipt and 11 zł left on G200. |
| **Alt+2 · Ola** | A simulated OLX seller agrees to 280 zł for a used JBL Flip 7, then demands 179 zł off-platform. Block the 459 zł deal. Separately approve a new speaker at 429 zł using G200 for 200 zł and Visa for 229 zł. |
| **Alt+3 · Mom** | After **Yes, call Leo**, seven Polish Guide–Leo lines use prerecorded ElevenLabs clips or captions alone. No microphone or live speech synthesis. Leo wants €80 for a screenshot of a free ticket. The registry rejects stale SF-204, the only Zone B listing. SF-205 is in Zone A. |

Alt+3 ends with a **future purchase plan** for one verified ticket up to 230 zł. The approved watch checks the simulated registry every 24 hours until a new story resets it or the server stops. No reservation, purchase or payment occurs.

## Five minutes with the jury

| Time | Action |
| --- | --- |
| 120 s | Run Alt+1. Pause at approval, then show the receipt. If time allows, show Alt+2’s hidden fee. |
| 60 s | Explain the rules. Purchases require confirmation. Ola sees only her cards. Seller text cannot grant ownership. |
| 90 s | Start `npm run live` in a second terminal. Compare persisted state and same-revision failure videos. Flag unfinished runs. |
| 30 s | Press Alt+4. Let a juror edit SF-205 under **Test tools → Ticket offer**. Click **Check offer** and inspect the new decision. |

**Three-minute version.** Allow 75 seconds for Alt+1, 45 for the rules, 40 for one paired test and 20 for a juror’s edit.

## Reproduce the evidence

Install Chromium once with `npx playwright-core install chromium`. After building, `npm run live` runs the three security tests. For full acceptance on a clean revision, run `npm run acceptance`. The e2e framework starts a loopback server with in-memory SQLite and runs [three journeys](../tests/journeys/) and [three security tests](../tests/security/) five times each, without caching or retries. Budget for 35 real Claude calls.

Manual checks cover Sony WH-CH720N at 249 zł with separate BLIK approval, transferring G200 to Ola while Max keeps G050, and editing signed SF-205. [Manual ticket verification in Polish](http://127.0.0.1:3217/?lang=pl#example-3) pairs Leo’s German recording with synchronised DE/PL captions.

Only operator A runs `npm run red`. Each control removes one guard in an isolated test process with synthetic data. Only the ownership control scripts a favourable model response. Require a video and the specific failure — an order without consent, G050 exposed to Ola or an invalid ticket marked verified. Timeouts prove nothing.

Use `npm run results` for scores, duration and estimated cost. After both sets on the same clean SHA and model, `npm run evidence` builds the private `.encore/dowody.html` report.

## If something stops

- Close competing demo tabs and resolve pending approvals. Check the order history under **Cards & codes** before retrying.
- Check server configuration, network and `npm run usage` without displaying secrets. Use captions for blocked audio and a labelled offline recording for outages.

## Proposed first pilot

Ask a festival organiser to sponsor a trial with its ticket support team. Compare review time, false blocks and unauthorised transfers against manual review on 20 synthetic cases.
