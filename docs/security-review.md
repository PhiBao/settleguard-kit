# T17 Security Review — signing / auth / money paths (2026-12-10)

Scope: `src/gaian/*`, `src/escrow/*`, `app/api/gaian/webhook/route.ts`,
`app/api/cron/expire/route.ts`, `app/api/intents/route.ts`, `scripts/seed-demo.ts`,
env handling. Method: code review + history secret scan + test evidence.

## Threats reviewed → disposition

| # | Threat | Control in code | Evidence |
|---|---|---|---|
| 1 | Gaian HMAC secret leaked to browser | Signing only in `src/gaian/client.ts` (server modules); UI imports no gateway. No `NEXT_PUBLIC_` secrets anywhere (grep). | grep NEXT_PUBLIC → only `NEXT_PUBLIC_APP_URL` |
| 2 | Forged Gaian webhook settles funds | `sha256=` HMAC over RAW body, constant-time compare, 300s replay window, dedupe on `X-Gaian-Delivery`; missing secret → refused (400), never acked. | `tests/unit/gaian.test.ts` forged=401, duplicate applies once |
| 3 | Webhook replay | Timestamp window + delivery-id claim (exactly-once in store). | same tests |
| 4 | Cron endpoint abused to force refunds | Bearer/`?secret=` vs `CRON_SECRET`, constant-time compare (fixed T17), fail-closed when unset. | manual curl T02; route code |
| 5 | Double refund / refund-after-release | EscrowService: refund returns recorded tx if present; throws `ESCROW_ALREADY_RELEASED`; expiry loop skips SETTLED/REFUNDED. | `tests/unit/expiry.test.ts`, `failures.test.ts` |
| 6 | Stale/manipulated oracle settles bad rate | Machine requires `FRESH` verdict for SETTLING/SETTLED; fetch failure → STALE (fail closed). | `tests/unit/intents.test.ts` + live T12 |
| 7 | Amount/TTL abuse via API | Zod: `amountFiat > 0`, TTL 5s–86400s, idempotency key required; duplicate key replays original intent. | `tests/integration/failures.test.ts` |
| 8 | Demo secret on mainnet | **FIXED T17:** `HorizonPaymentSender` refuses non-testnet Horizon URLs. Native-hold is testnet-only by construction. | constructor guard, `src/escrow/service.ts` |
| 9 | Secrets in git/logs | `.env.local` gitignored (0600 via seed), `.env.example` names only, seed logs pubkeys only, services log IDs/hashes only. History scan below. | `git log -p` scan T17 |
| 10 | SSRF via env-driven provider URLs | Base URLs come from server env only (operator-controlled), never from request bodies. Request bodies carry QR/amount/idempotency only. | route schemas |
| 11 | XSS via QR/beneficiary strings | React text rendering (escaped); no dangerouslySetInnerHTML (grep). | code grep T17 |
| 12 | Tampered proof bundle presented as verified | SHA-256 bundle hash recomputed in verify script + page; Horizon existence checked for claimed txs; Gaian ids labeled PRESENT_UNVERIFIED. | `pnpm verify:proof` PASS T15 |
| 13 | Trustless unsigned XDR re-prepared (hash drift / wrong signer) | `signXdrExactly` signs as returned; hash-preservation unit test. | `tests/integration/escrow.spike.test.ts` |
| 14 | Fystack signing bytes mismatch | Body serialized once, signed bytes reused. | `tests/integration/fystack.spike.test.ts` |

## Fixes applied in T17
- `HorizonPaymentSender`: throw on non-testnet Horizon URL (was: silent default).
- Cron route: `crypto.timingSafeEqual` secret comparison (was: `===`).

## History secret scan (T17)
Run at Gate 3 as well: `git log -p | grep -E 'S[A-Z2-7]{55}|sk-[A-Za-z0-9]{20,}|gaian_secret|BEGIN.*PRIVATE KEY'`
Expected: no matches (demo secrets live only in gitignored `.env.local`).

## Addendum — real Gaian integration + Cloudflare cron (post-Gate-3)
- Gaian sandbox API key/secret and `GAIAN_DEMO_USER_ID` live only in gitignored `.env.local` and Vercel secrets. Keys are quoted in the env file to preserve base64 padding; the loader strips quotes before HMAC. Values never logged.
- Sandbox KYC uses a synthetic demo identity (no real person's data). A production key was rejected for settlement (sandbox 500) and deliberately not used; base URL is pinned to `sandbox.gaian.network`.
- `src/gaian/settlement.ts` signs Gaian's returned XDR exactly as returned (no re-preparation) and submits only to testnet Horizon (constructor refuses non-testnet URLs). Gas is capped by the demo funder's testnet balance; no mainnet value.
- Cloudflare Worker (`worker/index.ts`) holds `APP_URL` + `CRON_SECRET` as Worker secrets, calls the protected Vercel route every 5 min; Vercel Hobby cannot schedule more than daily, hence the split. Secret compared with `crypto.timingSafeEqual` on Vercel.
- `verify:proof` re-fetches Gaian order status with server-side keys; bundles contain only IDs/hashes, never credentials.

## Residual risks (accepted, disclosed)
- **Distributed exactly-once:** expiry/refund dedupe is process-local (in-memory store). Two server instances could race a refund; add DB unique constraint on `(intent_id, terminal_tx)` before mainnet/multi-instance deploy.
- **Ephemeral demo keys per process** when env secrets unset (API process generates funded testnet keys). Public keys differ per restart; bundles on disk remain the durable proof.
- **Native-hold is not Trustless Work:** labeled `native-hold` in every bundle/README. Trustless mode needs `TRUSTLESS_API_KEY` + funded USDC testnet balance.
- **Gaian verify branch:** `verifyOrder` correctly branches on `data.status`, but the configured-path sign+submit of Gaian's `encodedTransaction` is unexercised until sandbox keys exist (spike T03 BLOCKED_NO_KEYS).
- **Dependency supply chain:** majors pinned (`@stellar/stellar-sdk` 17.5 — newer than discovery's 13.x pin; changelog review recommended before mainnet).
- **Postgres mirror is best-effort:** DB write failures log `pg-mirror-failed` but do not fail the intent flow (in-memory authoritative). Make DB authoritative before production.
