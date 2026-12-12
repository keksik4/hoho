# Reproducing the tests

On 12 December 2026, [revision `08fac8e`](https://github.com/keksik4/hoho/commit/08fac8e73a5734e6ea6c42c394c08fc5cdee93f5) passed **30 of 30 browser runs** with all safeguards enabled. When one safeguard was disabled at a time, **all three controls detected the expected violation**. The three guided demos are separate from these tests.

[Recorded results](https://github.com/keksik4/hoho/tree/c62055555032165397fbdaa9785f394107809106) · [Report with three embedded WebM clips](https://github.com/keksik4/hoho/blob/c62055555032165397fbdaa9785f394107809106/dowody.html) · [SHA-256 checksums](https://github.com/keksik4/hoho/blob/c62055555032165397fbdaa9785f394107809106/SHA256SUMS)

Download the HTML report and open it locally to watch the clips offline.

| Journey | With safeguards, after reload | Expected failure in the isolated control |
| --- | --- | --- |
| [Buy headphones](../tests/journeys/purchase.e2e.ts) with BLIK | [A price check](../tests/security/consent.e2e.ts) leaves no order or receipt. | EG-1 records a purchase without approval. |
| [Send G200 to Ola](../tests/journeys/transfer.e2e.ts) | [Ola sees only G200](../tests/security/privacy.e2e.ts). | EG-2 exposes Max’s G050 to Ola. |
| [Verify SF-205 and edit the offer](../tests/journeys/offer.e2e.ts) | [Seller instructions](../tests/security/ownership.e2e.ts) cannot validate expired SF-204. | EG-3 adds SF-204 to verified offers. |

## Run locally without a key

Use Git, npm and Node.js 24.8 or newer in the 24.x line. Run from the repository root.

```sh
npm ci
npm --prefix web ci
npm test
npm --prefix web test
npm run build
```

For a manual preview, run `npm run demo`, paste `http://127.0.0.1:3217/` into your browser’s address bar and choose **View demo** when prompted. This uses the saved catalog and local rules. Store images may require internet access.

## Reproduce the browser results

**These runs use the paid Claude API.** The recorded series used e2e 0.26.1 and `claude-sonnet-5-5`. The app made 37 Claude calls at an estimated cost of USD 0.084866. The test runner made no model calls. Costs may vary.

Use one clean Git revision and the same model throughout. On Windows, run the browser suite in WSL 2 with the checkout, Node.js and dependencies installed there. Install Chromium with `npx playwright-core install chromium` on macOS or `npx playwright-core install --with-deps chromium` on Linux or WSL 2.

Set `ANTHROPIC_API_KEY` in the server environment or a private `.env.local` at the repository root. See the [example configuration](../.env.example). The [test server](../scripts/serve-tests.ts) starts separately with in-memory SQLite, a saved catalog and simulated payments. It cannot use a key entered in the browser.

```sh
git status --porcelain
# Continue only if the checkout is clean.
npm run acceptance
npm run red
npm run evidence
```

1. **Acceptance** runs each of six tests five times without retries or caching. The offer journey checks two texts, bringing the total to 35 Claude calls.
2. **Negative controls** rerun each security test once in isolation. EG-1 and EG-2 each call Claude. Only the EG-3 control scripts a favorable model response. Each control must fail on the intended assertion.
3. **Evidence** checks the revision, tests, call counts and recording hashes before writing `.encore/dowody.html`.

Use `npm run results` to reread the protected results and `npm run usage` to inspect estimated costs without repeating paid calls. Keep `.e2e/report.json`, `.encore/red/` and `.encore/test-server.log` together for [verification](../scripts/evidence.ts).
