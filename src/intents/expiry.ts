import type { EscrowService } from "@/escrow/service";
import type { IntentStore } from "./store";

/**
 * Expiry worker: intents past intentExpiresAt that are not SETTLED refund
 * exactly once. Settled intents are never touched. Refund target = payer
 * (intent.fromAddress, else demo funder public key via service callback).
 */
export async function expireIntents(opts: {
  store: IntentStore;
  escrow: EscrowService;
  now?: Date;
  payerRefundTo: string;
}): Promise<{ checked: number; refunded: string[]; skippedSettled: number; errors: { intentId: string; error: string }[] }> {
  await opts.store.hydrate();
  const now = (opts.now ?? new Date()).getTime();
  const refunded: string[] = [];
  const errors: { intentId: string; error: string }[] = [];
  let checked = 0; let skippedSettled = 0;

  for (const stored of opts.store.list()) {
    const intent = stored.intent;
    if (intent.state === "SETTLED" || intent.state === "REFUNDED") { if (intent.state === "SETTLED") skippedSettled++; continue; }
    if (new Date(intent.intentExpiresAt).getTime() > now) continue;
    checked++;
    if (!stored.escrow?.lockTxHash) {
      errors.push({ intentId: intent.id, error: "NO_ESCROW_LOCK no funds held; nothing to refund" });
      continue;
    }
    try {
      const next = await opts.escrow.refund(stored.escrow, opts.payerRefundTo);
      await opts.store.setEscrow(intent.id, next);
      await opts.store.updateIntent({
        ...intent, state: "REFUNDED", holdReason: undefined,
        updatedAt: new Date().toISOString(),
      });
      refunded.push(intent.id);
    } catch (e) {
      errors.push({ intentId: intent.id, error: e instanceof Error ? e.message : String(e) });
    }
  }
  return { checked, refunded, skippedSettled, errors };
}
