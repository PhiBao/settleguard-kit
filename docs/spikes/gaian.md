# T03 Spike — Gaian v2 (final, 2026-12-10) — LIVE SETTLEMENT PASS

**Result: PASS.** Real sandbox key (founder provided; `GAIAN_API_KEY`/`GAIAN_API_SECRET` in gitignored `.env.local`, values quoted to preserve `=` padding; loader strips quotes).

Evidence:
- Sandbox key authenticates: `POST /api/v2/parseQr` → 200 with decoded VietQR (tran minh quang, Vietcombank). The earlier production key gave sandbox 500 and production `banks` 200 — it was replaced per founder.
- `POST /api/v2/users` → userId; `POST /api/v2/users/{id}/wallets` linked the demo Stellar G…; `POST /api/v2/users/{id}/kyc` (synthetic sandbox identity) → VN market `APPROVED` after polling. Nationality `US` works; `VN` nationality was blocked by tenant config (`ERR_COUNTRY_BLOCKED`).
- `POST /api/v2/quote` → quoteId (`chainId 148`, USDC), `POST /api/v2/orders` with `sourceAsset: "XLM"` → `encodedTransaction` (unsigned Stellar XDR base64) + order memo.
- Signed the returned XDR exactly (no re-preparation) with the demo funder key, submitted to Horizon testnet (`8bfe7534…`), `POST /api/v2/orders/{id}/verify` → `status 1 verified`, then polled `GET /api/v2/orders/{id}` → **`status 10 completed`**.
- Live public app create-intent reproduced the whole flow in ~27s → `SETTLED`, Gaian `completed`.

Signing (deterministic tests in `tests/integration/gaian.spike.test.ts`): HMAC-SHA256 over `apiKey+method+path+query+canonicalBody+timestamp`, base64 with `+/`→`-_` and padding kept. Gateway requires `X-Request-ID` (found by first probe; fixed in client). Quote TTL 120s; identity exactly one of userId/email/walletAddress.

Endpoints in `src/gaian/client.ts` + real orchestration in `src/gaian/settlement.ts`. Proof: `proof/intent_fbde5851-3f7.json`; `pnpm verify:proof` re-fetches Gaian order status=10.
