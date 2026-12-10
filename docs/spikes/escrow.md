# T04 Spike — Trustless Work v2 escrow (2026-12-10)

**Result: BLOCKED_NO_KEYS — client implemented for real (build→sign→submit loop), live deploy not captured.**

Evidence (real HTTP to `https://beta.api.trustlesswork.com/escrow/single-release/v2/deploy`):
- Dummy-key probe → `401 {"code":"AUTH_INVALID_FORMAT","detail":"Invalid API key format","traceId":"3172bf3b-..."}`. Endpoint, header (`x-api-key`), and error shape confirmed live.
- `pnpm spike:escrow` prints `BLOCKED_NO_KEYS`; no contract/tx fabricated.

Implemented in `src/escrow/client.ts` (sources: v2 introduction + deploy + fund docs https://docs.trustlesswork.com/trustless-work/v2-en/api-rest/introduction):
- `POST /escrow/single-release/v2/deploy` (roles incl. distinct `admin`, milestones, trustline) → `{unsignedXdr, txHash, contractId}`
- `POST /escrow/single-release/v2/fund`, `POST /escrow/single-release/v2/release-funds`
- `POST /stellar/send-transaction {signedXdr}`, `GET /escrows/{contractId}`
- `signXdrExactly()` signs returned XDR without re-preparing (hash-preservation asserted in test).

Testnet USDC trustline contract from docs example: `CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA`.

**Fallback declared:** EscrowService uses Trustless path when `TRUSTLESS_API_KEY` is set; otherwise falls back to a **Stellar-native testnet escrow hold** (real lock/release/refund payments to/from a dedicated escrow account, memo-bound, labeled `native-hold` in proof bundles and README). This is proven-gap fallback per DECISIONS D11 — it does not pretend to be Trustless Work.

To unblock: request beta testnet API key, set `TRUSTLESS_API_KEY`, re-run `pnpm spike:escrow` (sign with demo funder, submit, fund).
