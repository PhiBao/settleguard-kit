# Demo Checklist — 4-minute live slot (public URL, final state)

Live app: https://settleguard-kit.vercel.app · Repo: https://github.com/PhiBao/settleguard-kit

| Time | Beat | Action | Evidence |
|---|---|---|---|
| 0:00–0:10 | Identity | "SettleGuard turns a local QR into traceable fiat with money-back escrow." | Home wordmark + sentence |
| 0:10–1:10 | Real settlement | Press **Create guarded intent**. Trustless lock → Gaian payout → `completed` → collateral release + guard Settled. (~30–50s) | Live public create: SETTLED, Gaian `completed`, guard hashes recorded |
| 1:10–2:10 | Surprise | Open `/verify/intent_2dd31696-d65`: escrow locked, expired, Trustless dispute refund + guard Refunded. | Real refund tx, Horizon-found |
| 2:10–3:20 | Proof | Open `/verify/intent_930626b8-61e`: live re-check (Gaian status, Horizon, guard state) just now. Run `pnpm verify:proof` locally. | All legs VERIFIED incl. guard state match |
| 3:20–4:00 | Payoff | "Every Stellar payments app rebuilds this settlement state machine. We ship the kit + proof." Kit quickstart in `packages/gaian-kit/README.md`. | Live URL + public repo |

## Reliable path
- If Gaian/Trustless APIs degrade live, both seeded bundles stay verifiable on the public URL (live re-check degrades to labeled unavailable, never fake-green).
- Judge needs no wallet, keys, or wallet popup (server-side signing; demo funder pre-funded).
- Reflector stale/depeg → HELD with exact reason before payout (fail-closed, demonstrable).
- No video recorded (founder decision if the form requires one); no mainnet/real money.
