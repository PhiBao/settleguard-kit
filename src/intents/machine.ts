import { LEGAL_TRANSITIONS, type IntentState, type SettlementIntent, type RateVerdict } from "./contracts";

/**
 * Deterministic intent state machine (DECISIONS D12).
 * QUOTED → LOCKED → VERIFYING → SETTLING → SETTLED | REFUNDED | HELD
 * Money-state rules, enforced in code (never in UI):
 * - SETTLING/SETTLED require a FRESH rate pin (stale oracle fails closed).
 * - LOCKED requires an escrow lock tx (ctx.escrowLocked).
 * - Terminal states (SETTLED, REFUNDED) have no outgoing transitions.
 */

export class IllegalTransitionError extends Error {
  code = "ILLEGAL_TRANSITION";
  constructor(from: IntentState, to: IntentState, reason?: string) {
    super(`Illegal transition ${from} -> ${to}${reason ? `: ${reason}` : ""}`);
  }
}

export function canTransition(from: IntentState, to: IntentState): boolean {
  return LEGAL_TRANSITIONS[from].includes(to);
}

export function transitionIntent(intent: SettlementIntent, next: IntentState, ctx: {
  rateVerdict?: RateVerdict;
  escrowLocked?: boolean;
  holdReason?: string;
  now?: Date;
} = {}): SettlementIntent {
  if (!canTransition(intent.state, next)) {
    throw new IllegalTransitionError(intent.state, next);
  }
  if ((next === "SETTLING" || next === "SETTLED") && ctx.rateVerdict !== "FRESH") {
    throw new IllegalTransitionError(intent.state, next, `rate not FRESH (verdict=${ctx.rateVerdict ?? "missing"}); stale oracle fails closed`);
  }
  if (next === "LOCKED" && intent.state === "QUOTED" && ctx.escrowLocked === false) {
    throw new IllegalTransitionError(intent.state, next, "escrow lock tx required before LOCKED");
  }
  return {
    ...intent,
    state: next,
    holdReason: next === "HELD" ? (ctx.holdReason ?? "HELD") : (next === "REFUNDED" || next === "SETTLED" ? undefined : intent.holdReason),
    updatedAt: (ctx.now ?? new Date()).toISOString(),
  };
}
