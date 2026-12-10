# T03 Spike — Gaian v2 (2026-12-10)

**Result: BLOCKED_NO_KEYS — client implemented for real, live quote not captured.**

Evidence (real HTTP to `https://sandbox.gaian.network/api/v2/parseQr`):
- Dummy-signed probe **without** `X-Request-ID` → `400 {"message":"missing required header: X-Request-ID"}`.
- After adding `X-Request-ID: <uuid>` (client fix) → `500 Internal server error` at tenant resolution (dummy tenant does not exist). Header/signing shape passes gateway validation; endpoint is live.
- `pnpm spike:gaian` prints `BLOCKED_NO_KEYS` and never fabricates a quote/order.

Signing (verified deterministically in `tests/integration/gaian.spike.test.ts`):
`base64url-with-padding(HMAC-SHA256(secret, apiKey+method+path+query+canonicalBody+timestamp))`, canonical body = top-level keys sorted, compact JSON. Source: https://developer.gaian.network/v2/authentication

Endpoints implemented in `src/gaian/client.ts`:
- `POST /api/v2/parseQr`, `POST /api/v2/quote` (chainId 148 = Stellar, USDC only, quote TTL 120s), `POST /api/v2/orders`, `POST /api/v2/orders/{id}/verify`, `GET /api/v2/orders/{id}` (terminal: 10/20/21/22).
Sources: https://developer.gaian.network/v2/api-reference/payments/quote.md , place-order.md , order-status.md

**Fallback declared (per TASKS T03):** KEEP Gaian client as the real settlement leg; it activates end-to-end when sandbox keys are provided server-side (`GAIAN_API_KEY`/`GAIAN_HMAC_SECRET`). Meanwhile the escrow + Reflector legs run on Stellar testnet for real, and intents without Gaian keys are labeled `HELD / GAIAN_NOT_CONFIGURED` — never shown as settled. Product pivot to Policy Composer is NOT triggered: Gaian API itself responded correctly; only credentials are missing.

To unblock: create sandbox key at Gaian self-serve (no support request needed per docs), set env vars, re-run `pnpm spike:gaian`.
