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
    if (input.qrString === VIETQR_SANDBOX) fixtures.push("sandbox-vietqr-prefill");
    if (ttl < 3600) fixtures.push(`demo-ttl-${ttl}s`);
    if (this.escrow.mode() === "native-hold") fixtures.push("native-hold-xlm-demo-asset");

    const { secret: _funderSecret, publicKey: funderPublic } = await this.escrow.ensureDemoFunder().catch(async () => {
      // Ephemeral generated funder already handled inside ensureDemoFunder when
      // no env secret; if friendbot fails, surface it (do not fake funding).
      throw new Error("FUNDER_UNAVAILABLE cannot create guarded intent without a funded demo payer");
    });
    void _funderSecret;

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
    if (rate.pin) this.store.setRatePin(intent.id, rate.pin);
    if (!rate.allowedToSettle) {
      const held = transitionIntent(stored.intent, "HELD", { holdReason: `STALE_RATE: ${rate.reason}` });
      await this.store.updateIntent(held);
      return this.store.get(intent.id)!;
    }

    // 2) Gaian leg (real when configured).
    if (this.gateway.isConfigured() && input.qrString) {
      const quote = await this.gateway.createQuote({
        qrString: input.qrString, amount: input.amountFiat, chainId: 148,
        settlementCurrency: "USDC", fromAddress: funderPublic,
      });
      this.store.setQuote(intent.id, quote);
    }

    // 2b) Bank leg (Gaian Direct, production-only): verify account, then direct quote.
    // Same IntentEngine/state machine downstream — two paths, one engine.
    if (this.gateway.isConfigured() && input.bankAccount) {
      const { GaianBank } = await import("@/gaian/bank");
      const bank = new GaianBank(this.gateway.client);
      const { verified, quote } = await bank.verifyThenQuote({
        accountNumber: input.bankAccount,
        code: input.bankCode ?? "",
        amount: input.amountFiat,
        country: input.bankCountry ?? input.fiatCurrency ?? "VN",
        chainId: 148, settlementCurrency: "USDC", fromAddress: funderPublic,
      });
      this.store.setQuote(intent.id, quote);
      const withName = { ...this.store.get(intent.id)!.intent, beneficiaryName: verified.accountName ?? undefined };
      await this.store.updateIntent(withName);
    }

    // 3) Escrow lock (real tx). Demo lock amount: 10 XLM native / quoted USDC amount when Gaian quoted.
    const current = this.store.get(intent.id)!;
    const quoteNow = current.quote;
    const lockAmount = quoteNow ? quoteNow.settlementAmount : "10";
    const escrowLock = await this.escrow.lock(current.intent, lockAmount);
    this.store.setEscrow(intent.id, escrowLock);
    let cur = transitionIntent(current.intent, "LOCKED", { escrowLocked: true });
    cur = await this.store.updateIntent(cur).then((s) => s.intent);

    // 4) Gaian order+verify when configured.
    if (this.gateway.isConfigured() && quoteNow) {
      cur = transitionIntent(cur, "VERIFYING", {});
      cur = (await this.store.updateIntent(cur)).intent;
      const order = await this.gateway.placeOrder(quoteNow.quoteId).catch(() => null);
      if (order) {
        this.store.setQuote(intent.id, { ...quoteNow, ...order, quoteId: quoteNow.quoteId });
      }
      // Signing Gaian's encodedTransaction needs the funder secret + Horizon
      // submit; exercised when keys exist. Without a completed verify we hold.
    }

    // 5) Settle or hold.
    if (input.demoReleasePath) {
      // Seed-only escrow-release demonstration. Fiat leg NOT executed without
      // Gaian keys; bundle fixtures + holdReason disclose this loudly.
      const payee = input.payee ?? funderPublic;
      cur = transitionIntent(cur, "VERIFYING", {});
      cur = (await this.store.updateIntent(cur)).intent;
      cur = transitionIntent(cur, "SETTLING", { rateVerdict: "FRESH" });
      cur = (await this.store.updateIntent(cur)).intent;
      const released = await this.escrow.release(escrowLock, payee);
      this.store.setEscrow(intent.id, released);
      cur = transitionIntent(cur, "SETTLED", { rateVerdict: "FRESH" });
      cur = { ...cur, holdReason: this.gateway.isConfigured() ? undefined : "ESCROW_RELEASED_FIAT_LEG_NOT_EXECUTED_GAIAN_NOT_CONFIGURED" };
      cur = (await this.store.updateIntent(cur)).intent;
      const s2 = this.store.get(intent.id)!;
      s2.fixtures = fixtures;
      return s2;
    }

    // Default path without completed Gaian settlement: HELD, funds remain
    // locked and auto-refund at expiry (money-back guarantee).
    const held = transitionIntent(cur, "HELD", { holdReason: "GAIAN_NOT_CONFIGURED" });
    await this.store.updateIntent(held);
    const s3 = this.store.get(intent.id)!;
    s3.fixtures = fixtures;
    return s3;
  }
}

export const intentService = new IntentService();
