# Demo Checklist — 4-minute live slot (public URL verified 2026-12-10)

Live app: https://settleguard-kit.vercel.app · Repo: https://github.com/PhiBao/settleguard-kit

| Time | Beat | Action | Evidence |
|---|---|---|---|
| 0:00–0:10 | Identity | "SettleGuard turns a local QR into traceable fiat with money-back escrow." | Home wordmark + sentence |
| 0:10–1:20 | Real settlement | Press **Create guarded intent** (VietQR pre-filled). Quote → escrow lock → Gaian XLM payment → `completed`. | Live public create: 201 in ~27s, `SETTLED`, quote `6d434f40…`, order `8f46beab…`, status `completed` |
| 1:20–2:20 | Surprise | Open `/verify/intent_ff70608a-080`: escrow locked, TTL passed, real refund tx. | REFUNDED, refund `e5dfacb9…`, Horizon-found |
| 2:20–3:20 | Proof | Open `/verify/intent_fbde5851-3f7` (all legs), then `pnpm verify:proof`: hashes, Horizon txs, Gaian status=10. | PASS on both bundles |
| 3:20–4:00 | Payoff | "Every Stellar payments app rebuilds this. We ship the kit." README 60-second path + repo. | Live URL + public repo + Passport link |

## Reliable path
- Gaian sandbox reachable; if it degrades, both deterministic seeded bundles stay live on the public URL (`/verify/...`).
- Stellar testnet: server-side signing; judges need no wallet/popup.
- Reflector stale → HELD `STALE_RATE` before lock (fail-closed).
- Short TTL is a disclosed fixture; the 5-minute Cloudflare cron calls the protected Vercel expiry endpoint (endpoint 200 verified; local `wrangler dev --test-scheduled` blocked by env IPC error).
- No video recorded (founder decision if the form requires one).

## Not in demo
Mainnet, real fiat, judge keys/credentials.
