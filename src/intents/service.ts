import { GaianGateway } from "@/gaian/gateway";
import { EscrowService } from "@/escrow/service";
import { fetchRatePin } from "@/reflector/guard";
import { transitionIntent } from "./machine";
import { intentStore, type StoredIntent } from "./store";
import type { SettlementIntent } from "./contracts";
import { VIETQR_SANDBOX } from "@/gaian/client";

/**
 * Guarded-intent orchestration (deterministic; no model).
 * Order: idempotent create → rate pin (fresh?) → Gaian quote/order (if keys)
 * → escrow lock → verify → settle (release) or hold.
 * Without Gaian keys the intent is HELD with GAIAN_NOT_CONFIGURED after
 * locking funds (money-back guarantee stays armed); settlement via the
 * escrow-release demo path is only executed when explicitly requested
 * (seed script) and is labeled in the bundle fixtures.
 */

export interface CreateIntentInput {
  qrString?: string;
  bankAccount?: string;
  bankCode?: string;
  bankCountry?: string;
  bankName?: string;
  amountFiat: number;
  fiatCurrency?: string;
  idempotencyKey: string;
  ttlSeconds?: number;
  demoReleasePath?: boolean;
  /** Demo-only: lock funds but intentionally skip Gaian settlement to prove expiry refund. */
  skipGaianSettlement?: boolean;
  payee?: string; // merchant G... receiving escrow release on settle
}

export class IntentService {
  constructor(
    private gateway: GaianGateway = new GaianGateway(),
    private escrow: EscrowService = new EscrowService(),
    private store = intentStore,
  ) {}

  async createGuardedIntent(input: CreateIntentInput): Promise<StoredIntent> {
    const now = new Date();
    const ttl = input.ttlSeconds ?? Number(process.env.DEMO_TTL_SECONDS ?? 120);
    const fixtures: string[] = [];
    if (input.skipGaianSettlement) fixtures.push("demo-skip-gaian-settlement-expiry-path");
    if (input.qrString === VIETQR_SANDBOX) fixtures.push("sandbox-vietqr-prefill");
    if (ttl < 3600) fixtures.push(`demo-ttl-${ttl}s`);
    if (this.escrow.mode() === "native-hold") fixtures.push("native-hold-xlm-demo-asset");

    const { secret: _funderSecret, publicKey: funderPublic } = await this.escrow.ensureDemoFunder().catch(async () => {
      // Ephemeral generated funder already handled inside ensureDemoFunder when
      // no env secret; if friendbot fails, surface it (do not fake funding).
      throw new Error("FUNDER_UNAVAILABLE cannot create guarded intent without a funded demo payer");
    });
    const funderSecret = _funderSecret;

    const intent: SettlementIntent = {
      id: `intent_${crypto.randomUUID().slice(0, 12)}`,
      kind: input.bankAccount ? "bank" : "qr",
      qrString: input.qrString,
      bankAccount: input.bankAccount,
      bankName: input.bankName,
      amountFiat: input.amountFiat,
      fiatCurrency: input.fiatCurrency ?? "VND",
      settlementCurrency: "USDC",
      chainId: 148,
      fromAddress: funderPublic,
      state: "QUOTED",
      providerMode: this.gateway.isConfigured() ? "gaian-sandbox" : "gaian-not-configured",
      idempotencyKey: input.idempotencyKey,
      intentExpiresAt: new Date(now.getTime() + ttl * 1000).toISOString(),
      createdAt: now.toISOString(),
      updatedAt: now.toISOString(),
    };

    const { stored, created } = await this.store.create(intent);
    if (!created) return stored; // idempotent replay

    // 1) Rate pin first: stale oracle = hold before any money moves.
    const rate = await fetchRatePin();
    if (rate.pin) await this.store.setRatePin(intent.id, rate.pin);
    if (!rate.allowedToSettle) {
      const held = transitionIntent(stored.intent, "HELD", { holdReason: `STALE_RATE: ${rate.reason}` });
      await this.store.updateIntent(held);
      return this.store.get(intent.id)!;
    }

    // 2) Gaian leg (REAL sandbox settlement when configured).
    let gaianCompleted = false;
    let gaianFailure: string | undefined;
    if (input.skipGaianSettlement) gaianFailure = "GAIAN_SETTLEMENT_SKIPPED_DEMO_EXPIRY";
    if (!input.skipGaianSettlement && this.gateway.isConfigured() && input.qrString && !input.bankAccount) {
      try {
        const { gaianSettlement } = await import("@/gaian/settlement");
        const userId = await gaianSettlement.ensureUser(funderPublic);
        const quote = await gaianSettlement.createQuote(input.qrString, input.amountFiat, funderPublic, userId);
        await this.store.setQuote(intent.id, quote);
      } catch (e) {
        gaianFailure = `GAIAN_QUOTE_FAILED: ${e instanceof Error ? e.message : String(e)}`;
      }
    }

    // 2b) Bank leg (Gaian Direct, production-only): verify account, then direct quote.
    // Same IntentEngine/state machine downstream — two paths, one engine.
    if (this.gateway.isConfigured() && input.bankAccount) {
      try {
        const { GaianBank } = await import("@/gaian/bank");
      const bank = new GaianBank(this.gateway.client);
      const { verified, quote } = await bank.verifyThenQuote({
        accountNumber: input.bankAccount,
        code: input.bankCode ?? "",
        amount: input.amountFiat,
        country: input.bankCountry ?? input.fiatCurrency ?? "VN",
        chainId: 148, settlementCurrency: "USDC", fromAddress: funderPublic,
      });
        await this.store.setQuote(intent.id, quote);
        const withName = { ...this.store.get(intent.id)!.intent, beneficiaryName: verified.accountName ?? undefined };
        await this.store.updateIntent(withName);
      } catch (e) {
        // Direct Bank Transfer is production-only; sandbox keys cannot exercise it.
        gaianFailure = `GAIAN_BANK_DIRECT_UNAVAILABLE: ${e instanceof Error ? e.message : String(e)}`;
      }
    }

    // 3) Escrow lock (real tx). Demo lock amount: 10 XLM native / quoted USDC amount when Gaian quoted.
    const current = this.store.get(intent.id)!;
    const quoteNow = current.quote;
    const lockAmount = quoteNow ? quoteNow.settlementAmount : "10";
    const escrowLock = await this.escrow.lock(current.intent, lockAmount);
    await this.store.setEscrow(intent.id, escrowLock);
    let cur = transitionIntent(current.intent, "LOCKED", { escrowLocked: true });
    cur = await this.store.updateIntent(cur).then((s) => s.intent);

    // 4) Gaian order + real on-chain payment + verify + poll (when configured).
    if (this.gateway.isConfigured() && quoteNow && !input.bankAccount && !gaianFailure) {
      cur = transitionIntent(cur, "VERIFYING", {});
      cur = (await this.store.updateIntent(cur)).intent;
      try {
        const { gaianSettlement } = await import("@/gaian/settlement");
        const exec = await gaianSettlement.payAndVerify(quoteNow, funderSecret);
        await this.store.setQuote(intent.id, exec.quote);
        gaianCompleted = exec.terminalStatus === 10;
      } catch (e) {
        gaianFailure = `GAIAN_SETTLEMENT_FAILED: ${e instanceof Error ? e.message : String(e)}`;
      }
    }

    // 5) Settle or hold.
    if (gaianCompleted) {
      // Real fiat settlement completed on Gaian sandbox; release escrow to merchant.
      const payee = input.payee ?? funderPublic;
      cur = transitionIntent(cur, "SETTLING", { rateVerdict: "FRESH" });
      cur = (await this.store.updateIntent(cur)).intent;
      const released = await this.escrow.release(escrowLock, payee);
      await this.store.setEscrow(intent.id, released);
      cur = transitionIntent(cur, "SETTLED", { rateVerdict: "FRESH" });
      cur = (await this.store.updateIntent(cur)).intent;
      const done = this.store.get(intent.id)!;
      done.fixtures = fixtures;
      return done;
    }

    if (input.demoReleasePath && !this.gateway.isConfigured()) {
      // Seed-only escrow-release demonstration WITHOUT Gaian keys: fiat leg not executed, labeled.
      const payee = input.payee ?? funderPublic;
      cur = transitionIntent(cur, "VERIFYING", {});
      cur = (await this.store.updateIntent(cur)).intent;
      cur = transitionIntent(cur, "SETTLING", { rateVerdict: "FRESH" });
      cur = (await this.store.updateIntent(cur)).intent;
      const released = await this.escrow.release(escrowLock, payee);
      await this.store.setEscrow(intent.id, released);
      cur = transitionIntent(cur, "SETTLED", { rateVerdict: "FRESH" });
      cur = { ...cur, holdReason: this.gateway.isConfigured() ? undefined : "ESCROW_RELEASED_FIAT_LEG_NOT_EXECUTED_GAIAN_NOT_CONFIGURED" };
      cur = (await this.store.updateIntent(cur)).intent;
      const s2 = this.store.get(intent.id)!;
      s2.fixtures = fixtures;
      return s2;
    }

    // Default path: HELD with exact cause, funds remain locked and auto-refund at expiry.
    const held = transitionIntent(cur, "HELD", {
      holdReason: gaianFailure ?? "GAIAN_NOT_CONFIGURED",
    });
    await this.store.updateIntent(held);
    const s3 = this.store.get(intent.id)!;
    s3.fixtures = fixtures;
    return s3;
  }
}

export const intentService = new IntentService();
