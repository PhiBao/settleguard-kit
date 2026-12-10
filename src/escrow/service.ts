import { Asset, Keypair, Memo, Networks, Operation, TransactionBuilder, Horizon } from "@stellar/stellar-sdk";
import { TrustlessClient, signXdrExactly, txHashOf } from "./client";
import type { EscrowLock, SettlementIntent } from "@/intents/contracts";

/**
 * EscrowService.
 * - trustless mode (TRUSTLESS_API_KEY + DEMO_FUNDER_SECRET): build unsigned
 *   escrow tx via Trustless API (v1 dev or v2 beta by base URL), sign EXACTLY
 *   as returned, submit. v1 roles: payer funds + receives collateral back;
 *   server operator approves/releases/resolves (3-party separation).
 * - native-hold mode (fallback, no Trustless key): real Stellar testnet
 *   payments payer -> escrow account -> payee/payer with memo=intent id.
 *   Labeled `native-hold` everywhere; demo asset is XLM (see fixtures in proof).
 * Exactly-once: release/refund are no-ops returning the recorded tx when the
 * terminal tx already exists; refund after release throws.
 */
export const TESTNET_USDC_ISSUER = "GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5";

export interface PaymentSender {
  payXlm(args: { fromSecret: string; to: string; amount: string; memo?: string }): Promise<string>;
  fundViaFriendbot(publicKey: string): Promise<void>;
}

export class HorizonPaymentSender implements PaymentSender {
  constructor(private horizonUrl = process.env.STELLAR_HORIZON_URL ?? "https://horizon-testnet.stellar.org") {
    // Security (T17): native demo escrow is testnet-only. Refuse mainnet Horizon
    // so a misconfigured env can never move demo funds on mainnet.
    if (!this.horizonUrl.includes("testnet")) {
      throw new Error(`Refusing non-testnet Horizon URL for demo escrow: ${this.horizonUrl}`);
    }
  }

  async fundViaFriendbot(publicKey: string): Promise<void> {
    const res = await fetch(`https://friendbot.stellar.org?addr=${encodeURIComponent(publicKey)}`);
    if (!res.ok && res.status !== 400) throw new Error(`friendbot failed (${res.status})`);
    // Friendbot credits asynchronously; wait until Horizon can load the account.
    const server = new Horizon.Server(this.horizonUrl);
    for (let i = 0; i < 15; i++) {
      try { await server.loadAccount(publicKey); return; }
      catch { await new Promise((r) => setTimeout(r, 2000)); }
    }
    throw new Error(`account not funded/visible after friendbot wait: ${publicKey}`);
  }

  async payXlm(args: { fromSecret: string; to: string; amount: string; memo?: string }): Promise<string> {
    const kp = Keypair.fromSecret(args.fromSecret);
    const server = new Horizon.Server(this.horizonUrl);
    let source: Awaited<ReturnType<typeof server.loadAccount>> | null = null;
    for (let attempt = 0; attempt < 6 && !source; attempt++) {
      try { source = await server.loadAccount(kp.publicKey()); }
      catch { await new Promise((r) => setTimeout(r, 2000)); }
    }
    if (!source) throw new Error(`account not found on Horizon after funding wait: ${kp.publicKey()}`);
    const tx = new TransactionBuilder(source, { fee: "100", networkPassphrase: Networks.TESTNET })
      .addOperation(Operation.payment({ destination: args.to, asset: Asset.native(), amount: args.amount }))
      .addMemo(args.memo ? Memo.text(args.memo.slice(0, 28)) : Memo.none())
      .setTimeout(120)
      .build();
    tx.sign(kp);
    try {
      const submitted = await server.submitTransaction(tx);
      return submitted.hash;
    } catch (e) {
      const detail = (e as { response?: { data?: { extras?: { result_codes?: unknown } } } })?.response?.data;
      const codes = detail?.extras?.result_codes;
      throw new Error(`tx submission failed codes=${codes ? JSON.stringify(codes) : detail ? JSON.stringify(detail).slice(0, 400) : e instanceof Error ? e.message : String(e)}`);
    }
  }
}

export interface EscrowServiceOpts {
  trustless?: TrustlessClient;
  funderSecret?: string;
  funderPublic?: string;
  escrowSecret?: string;
  payments?: PaymentSender;
  passphrase?: string;
  testnetUsdcContractId?: string;
}

export class EscrowService {
  private trustless: TrustlessClient;
  private funderSecret: string;
  private escrowSecret: string;
  private escrowPublic: string;
  private payments: PaymentSender;
  private passphrase: string;
  private usdcContractId: string;
  private escrowFunded = false;

  constructor(opts: EscrowServiceOpts = {}) {
    this.trustless = opts.trustless ?? new TrustlessClient();
    this.funderSecret = opts.funderSecret ?? process.env.DEMO_FUNDER_SECRET ?? "";
    this.passphrase = opts.passphrase ?? process.env.STELLAR_NETWORK_PASSPHRASE ?? Networks.TESTNET;
    this.usdcContractId = opts.testnetUsdcContractId ?? "CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA";
    this.payments = opts.payments ?? new HorizonPaymentSender();
    // Native-hold escrow account: dedicated key (never the funder itself).
    const escrowSecretInput = opts.escrowSecret ?? process.env.DEMO_ESCROW_SECRET ?? "";
    const escrowKp = escrowSecretInput ? Keypair.fromSecret(escrowSecretInput) : Keypair.random();
    this.escrowSecret = escrowKp.secret();
    this.escrowPublic = escrowKp.publicKey();
  }

  mode(): "trustless" | "native-hold" {
    return this.trustless.isConfigured() && this.funderSecret.length > 0 ? "trustless" : "native-hold";
  }

  funderPublicKey(): string {
    if (this.funderPublicCache) return this.funderPublicCache;
    if (this.funderSecret) return (this.funderPublicCache = Keypair.fromSecret(this.funderSecret).publicKey());
    throw new Error("DEMO_FUNDER_SECRET not configured and no generated funder");
  }
  private funderPublicCache: string | undefined;

  escrowAccount(): string {
    return this.escrowPublic;
  }

  /** Server-only signer for the native-hold escrow account. Never serialize into API/proof payloads. */
  escrowSignerSecret(): string {
    return this.escrowSecret;
  }

  /** Ensure funder secret exists (generate + friendbot-fund for local demo). */
  async ensureDemoFunder(): Promise<{ secret: string; publicKey: string }> {
    if (!this.funderSecret) {
      const kp = Keypair.random();
      this.funderSecret = kp.secret();
      this.funderPublicCache = kp.publicKey();
      await this.payments.fundViaFriendbot(kp.publicKey());
    }
    await this.ensureEscrowFunded();
    return { secret: this.funderSecret, publicKey: this.funderPublicKey() };
  }

  private async ensureEscrowFunded() {
    if (this.escrowFunded) return;
    await this.payments.fundViaFriendbot(this.escrowPublic);
    this.escrowFunded = true;
  }

  async lock(intent: SettlementIntent, amountHuman: string): Promise<EscrowLock> {
    const memo = intent.id;
    if (this.mode() === "trustless" && this.trustless.version() === "v1") {
      return this.lockTrustlessV1(intent, amountHuman, memo);
    }
    if (this.mode() === "trustless") {
      const funder = this.funderPublicKey();
      const admin = Keypair.random().publicKey();
      const roles = {
        approvers: [funder], serviceProviders: [funder], platform: funder,
        releaseSigners: [funder], disputeResolvers: [funder], receiver: funder,
        admin, observers: [] as string[],
      };
      const deploy = await this.trustless.deployEscrow({
        signer: funder, engagementId: intent.id, title: `SettleGuard ${intent.id}`,
        description: "Guarded settlement escrow (SettleGuard Kit)",
        roles, amount: Number(amountHuman), platformFee: 0,
        milestones: [{ description: "Settlement", status: "pending", approvalsTarget: 1 }],
        trustline: { contractId: this.usdcContractId },
      });
      if (deploy.status !== 200 || !deploy.json.contractId) throw new Error(`Trustless deploy failed (${deploy.status})`);
      const signedDeploy = signXdrExactly(deploy.json.unsignedXdr, this.funderSecret, this.passphrase);
      await this.trustless.sendTransaction(signedDeploy);
      const fund = await this.trustless.fundEscrow({ contractId: deploy.json.contractId, signer: funder, amount: Number(amountHuman) });
      if (fund.status !== 200) throw new Error(`Trustless fund build failed (${fund.status})`);
      const signedFund = signXdrExactly(fund.json.unsignedXdr, this.funderSecret, this.passphrase);
      const sent = await this.trustless.sendTransaction(signedFund);
      return {
        mode: "trustless", contractId: deploy.json.contractId, engagementId: intent.id,
        amount: amountHuman, assetCode: "USDC", memo,
        lockTxHash: sent.json.hash ?? fund.json.txHash, lockedAt: new Date().toISOString(),
      };
    }
    // native-hold: real XLM payment payer -> escrow account, memo-bound.
    const { secret: funderSecret, publicKey: funder } = await this.ensureDemoFunder();
    void funder;
    const payerSecret = this.funderSecret; // demo payer is the funder wallet
    const to = this.escrowPublic;
    const hash = await this.payments.payXlm({ fromSecret: payerSecret ?? funderSecret, to, amount: amountHuman, memo });
    return {
      mode: "native-hold", escrowAccount: this.escrowPublic,
      amount: amountHuman, assetCode: "XLM", memo,
      lockTxHash: hash, lockedAt: new Date().toISOString(),
    };
  }

  async release(escrow: EscrowLock, payee: string): Promise<EscrowLock> {
    if (escrow.releaseTxHash) return escrow; // exactly-once
    if (escrow.refundTxHash) throw new Error("ESCROW_ALREADY_REFUNDED cannot release");
    if (escrow.mode === "trustless" && this.trustless.version() === "v1") {
      return this.releaseTrustlessV1(escrow);
    }
    if (escrow.mode === "trustless") {
      const rel = await this.trustless.releaseFunds({
        contractId: escrow.contractId!, releaseSigner: this.funderPublicKey(), milestoneIndexes: [0],
      });
      if (rel.status !== 200) throw new Error(`Trustless release build failed (${rel.status})`);
      const signed = signXdrExactly(rel.json.unsignedXdr, this.funderSecret, this.passphrase);
      const sent = await this.trustless.sendTransaction(signed);
      return { ...escrow, releaseTxHash: sent.json.hash ?? rel.json.txHash, releasedAt: new Date().toISOString() };
    }
    const hash = await this.payments.payXlm({ fromSecret: this.escrowSecret, to: payee, amount: escrow.amount, memo: escrow.memo });
    return { ...escrow, releaseTxHash: hash, releasedAt: new Date().toISOString() };
  }

  async refund(escrow: EscrowLock, payerRefundTo: string): Promise<EscrowLock> {
    if (escrow.refundTxHash) return escrow; // exactly-once
    if (escrow.releaseTxHash) throw new Error("ESCROW_ALREADY_RELEASED cannot refund");
    if (escrow.mode === "trustless" && this.trustless.version() === "v1") {
      return this.refundTrustlessV1(escrow, payerRefundTo);
    }
    if (escrow.mode === "trustless") {
      // Trustless v2 single-release refund = resolve dispute / withdraw path is
      // role-specific; native-demo intents never use trustless mode without keys.
      // Fail loud instead of pretending a refund happened.
      throw new Error("TRUSTLESS_REFUND_REQUIRES_DISPUTE_FLOW: use dispute/resolve endpoints with resolver keys (not configured in demo)");
    }
    const hash = await this.payments.payXlm({ fromSecret: this.escrowSecret, to: payerRefundTo, amount: escrow.amount, memo: escrow.memo });
    return { ...escrow, refundTxHash: hash, refundedAt: new Date().toISOString() };
  }

  // ---- Trustless v1 (dev API, testnet) ----

  private v1Unsigned(json: unknown): string {
    const j = json as Record<string, unknown>;
    const d = (j.data ?? j) as Record<string, unknown>;
    return String(d.unsignedTransaction ?? d.unsignedXdr ?? "");
  }

  private async v1BuildSignSend(pathLabel: string, build: Promise<{ status: number; json: unknown }>, secret: string): Promise<{ signedXdr: string; sentJson: Record<string, unknown> }> {
    const built = await build;
    if (built.status >= 300) throw new Error(`${pathLabel} build failed (${built.status}): ${JSON.stringify(built.json).slice(0, 300)}`);
    const unsigned = this.v1Unsigned(built.json);
    if (!unsigned) throw new Error(`${pathLabel}: no unsignedTransaction in response`);
    const signedXdr = signXdrExactly(unsigned, secret, this.passphrase);
    const sent = await this.trustless.sendTransactionV1(signedXdr);
    if (sent.status >= 300) throw new Error(`${pathLabel} send failed (${sent.status}): ${JSON.stringify(sent.json).slice(0, 300)}`);
    const sj = sent.json as unknown as Record<string, unknown>;
    return { signedXdr, sentJson: (sj.data ?? sj) as Record<string, unknown> };
  }

  /** Ensure the payer holds enough testnet USDC for the escrow amount (DEX swap XLM→USDC if short). */
  private async ensureUsdcFloat(amountHuman: string): Promise<void> {
    const server = new Horizon.Server("https://horizon-testnet.stellar.org");
    const funder = this.funderPublicKey();
    const usdc = new Asset("USDC", TESTNET_USDC_ISSUER);
    const acct = await server.loadAccount(funder);
    const bal = Number(acct.balances.find((b) => (b as { asset_code?: string }).asset_code === "USDC")?.balance ?? 0);
    const needed = Number(amountHuman);
    if (bal >= needed + 0.5) return;
    const src = await server.loadAccount(funder);
    const tx = new TransactionBuilder(src, { fee: "100", networkPassphrase: Networks.TESTNET })
      .addOperation(Operation.pathPaymentStrictReceive({
        sendAsset: Asset.native(), sendMax: "40", destination: funder, destAsset: usdc,
        destAmount: String(Math.ceil(needed + 1)), path: [],
      }))
      .setTimeout(180)
      .build();
    tx.sign(Keypair.fromSecret(this.funderSecret));
    await server.submitTransaction(tx);
  }

  private async lockTrustlessV1(intent: SettlementIntent, amountHuman: string, memo: string): Promise<EscrowLock> {
    await this.ensureDemoFunder();
    await this.ensureUsdcFloat(amountHuman);
    const funder = this.funderPublicKey();
    const operator = this.escrowPublic;
    const deploy = await this.v1BuildSignSend("trustless-v1 deploy", this.trustless.deployEscrowV1({
      signer: funder, engagementId: intent.id, title: `SettleGuard ${intent.id}`,
      description: "Guarded settlement collateral escrow (SettleGuard Kit)",
      roles: {
        approver: operator, serviceProvider: funder, platformAddress: funder,
        releaseSigner: operator, disputeResolver: operator, receiver: funder,
      },
      amount: Number(amountHuman), platformFee: 0,
      milestones: [{ description: "Gaian settlement completed", status: "pending", approved: false }],
      trustline: { address: TESTNET_USDC_ISSUER, symbol: "USDC" },
    }), this.funderSecret);
    const contractId = String(deploy.sentJson.contractId ?? "");
    if (!contractId) throw new Error("trustless-v1 deploy: contractId missing from send response");
    const fund = await this.v1BuildSignSend("trustless-v1 fund", this.trustless.fundEscrowV1({
      contractId, signer: funder, amount: Number(amountHuman),
    }), this.funderSecret);
    return {
      mode: "trustless", contractId, engagementId: intent.id,
      amount: amountHuman, assetCode: "USDC", memo,
      lockTxHash: txHashOf(fund.signedXdr, this.passphrase), lockedAt: new Date().toISOString(),
    };
  }

  private async releaseTrustlessV1(escrow: EscrowLock): Promise<EscrowLock> {
    const operatorSecret = this.escrowSignerSecret();
    await this.v1BuildSignSend("trustless-v1 approve", this.trustless.approveMilestoneV1({
      contractId: escrow.contractId!, milestoneIndex: "0", approver: this.escrowPublic,
    }), operatorSecret);
    const rel = await this.v1BuildSignSend("trustless-v1 release", this.trustless.releaseFundsV1({
      contractId: escrow.contractId!, releaseSigner: this.escrowPublic,
    }), operatorSecret);
    return { ...escrow, releaseTxHash: txHashOf(rel.signedXdr, this.passphrase), releasedAt: new Date().toISOString(), releaseTo: this.funderPublicKey() };
  }

  private async refundTrustlessV1(escrow: EscrowLock, payerRefundTo: string): Promise<EscrowLock> {
    const funderSecret = this.funderSecret;
    await this.v1BuildSignSend("trustless-v1 dispute", this.trustless.disputeEscrowV1({
      contractId: escrow.contractId!, signer: this.funderPublicKey(),
    }), funderSecret);
    const resolved = await this.v1BuildSignSend("trustless-v1 resolve", this.trustless.resolveDisputeV1({
      contractId: escrow.contractId!, disputeResolver: this.escrowPublic,
      distributions: [{ address: payerRefundTo, amount: Number(escrow.amount) }],
    }), this.escrowSignerSecret());
    return { ...escrow, refundTxHash: txHashOf(resolved.signedXdr, this.passphrase), refundedAt: new Date().toISOString() };
  }

  /** Expose generated demo funder for intent fromAddress wiring (T15). */
  generatedFunder(): { secret: string; publicKey: string } | null {
    return this.funderSecret ? { secret: this.funderSecret, publicKey: this.funderPublicKey() } : null;
  }
}
