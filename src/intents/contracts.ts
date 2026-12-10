import { z } from "zod";

/**
 * Core domain contracts (provider-agnostic). Concrete types written in T07
 * after spikes T03-T06. Provider DTOs (Gaian/Trustless/Fystack raw shapes)
 * stay in their gateway modules; core imports ONLY zod.
 */

export const IntentState = z.enum([
  "QUOTED", "LOCKED", "VERIFYING", "SETTLING", "SETTLED", "REFUNDED", "HELD",
]);
export type IntentState = z.infer<typeof IntentState>;

export const IntentKind = z.enum(["qr", "bank"]);
export type IntentKind = z.infer<typeof IntentKind>;

export const ProviderMode = z.enum(["gaian-sandbox", "gaian-not-configured", "trustless-escrow", "native-hold"]);
export type ProviderMode = z.infer<typeof ProviderMode>;

export const RateVerdict = z.enum(["FRESH", "STALE", "FUTURE"]);
export type RateVerdict = z.infer<typeof RateVerdict>;

export const SettlementIntentSchema = z.object({
  id: z.string().min(1),
  kind: IntentKind,
  qrString: z.string().optional(),
  bankAccount: z.string().optional(),
  bankName: z.string().optional(),
  amountFiat: z.number().positive(),
  fiatCurrency: z.string().min(2).max(8),
  settlementCurrency: z.string().default("USDC"),
  chainId: z.number().int().default(148), // 148 = Stellar (Gaian)
  fromAddress: z.string().optional(), // G... payer on Stellar
  beneficiaryName: z.string().optional(),
  state: IntentState,
  providerMode: ProviderMode,
  idempotencyKey: z.string().min(1),
  quoteExpiresAt: z.string().optional(), // ISO; Gaian quotes live 120s
  intentExpiresAt: z.string(), // ISO; escrow TTL (demo-shortened, labeled)
  createdAt: z.string(),
  updatedAt: z.string(),
  holdReason: z.string().optional(), // e.g. GAIAN_NOT_CONFIGURED, STALE_RATE
});
export type SettlementIntent = z.infer<typeof SettlementIntentSchema>;

export const QuoteReceiptSchema = z.object({
  quoteId: z.string().min(1),
  orderId: z.string().optional(),
  fiatAmount: z.number().nonnegative(),
  fiatCurrency: z.string().min(2),
  settlementAmount: z.string(),
  settlementCurrency: z.string(),
  exchangeRate: z.string().optional(),
  protocolFeeUsd: z.string().optional(),
  minimumFeeUsd: z.string().optional(),
  expiresAt: z.string(),
  requestId: z.string().optional(),
  httpStatus: z.number().int(),
  depositAddress: z.string().optional(),
  memo: z.string().optional(),
  sendMax: z.string().optional(), // Stellar XLM orders: max source spend (Gaian live quote + 1%)
  orderStatusLabel: z.string().optional(),
  transactionHash: z.string().optional(),
});
export type QuoteReceipt = z.infer<typeof QuoteReceiptSchema>;

export const EscrowLockSchema = z.object({
  mode: z.enum(["trustless", "native-hold"]),
  contractId: z.string().optional(), // Trustless C... when applicable
  escrowAccount: z.string().optional(), // native-hold G... account
  engagementId: z.string().optional(),
  amount: z.string(), // human units of asset
  assetCode: z.string(), // e.g. USDC or XLM
  assetIssuer: z.string().optional(),
  memo: z.string().optional(),
  lockTxHash: z.string().optional(),
  releaseTxHash: z.string().optional(),
  refundTxHash: z.string().optional(),
  releaseTo: z.string().optional(), // Gaian deposit address when release IS the payout tx
  guardContractId: z.string().optional(),
  guardRegisterTx: z.string().optional(),
  guardTerminalTx: z.string().optional(),
  guardError: z.string().optional(),
  lockedAt: z.string().optional(),
  releasedAt: z.string().optional(),
  refundedAt: z.string().optional(),
});
export type EscrowLock = z.infer<typeof EscrowLockSchema>;

export const RatePinSchema = z.object({
  contractId: z.string().min(1),
  network: z.enum(["testnet", "mainnet-read"]),
  rpcUrl: z.string(),
  assetLabel: z.string(),
  priceRaw: z.string(),
  decimals: z.number().int().nonnegative(),
  price: z.number(),
  feedTimestamp: z.number().int(),
  fetchedAt: z.string(),
  verdict: RateVerdict,
  maxAgeSec: z.number().int().positive(),
});
export type RatePin = z.infer<typeof RatePinSchema>;

export const ProofBundleSchema = z.object({
  intentId: z.string().min(1),
  bundleHash: z.string().min(1), // sha256 hex over canonical bundle w/o hash
  createdAt: z.string(),
  intent: SettlementIntentSchema,
  quote: QuoteReceiptSchema.optional(),
  escrow: EscrowLockSchema.optional(),
  ratePin: RatePinSchema.optional(),
  ratePinPost: RatePinSchema.optional(),
  fixtures: z.array(z.string()).default([]), // disclosed demo fixtures ONLY
  staleLegs: z.array(z.string()).default([]),
});
export type ProofBundle = z.infer<typeof ProofBundleSchema>;

export const WebhookEventSchema = z.object({
  id: z.string().min(1),
  provider: z.enum(["gaian", "trustless"]),
  signatureValid: z.boolean(),
  timestampSec: z.number().int(),
  idempotencyKey: z.string().min(1),
  eventType: z.string(),
  applied: z.boolean(),
  receivedAt: z.string(),
  detail: z.string().optional(),
});
export type WebhookEvent = z.infer<typeof WebhookEventSchema>;

/** Legal state transitions (enforced in T12 machine). */
export const LEGAL_TRANSITIONS: Record<IntentState, IntentState[]> = {
  QUOTED: ["LOCKED", "HELD", "REFUNDED"],
  LOCKED: ["VERIFYING", "SETTLING", "REFUNDED", "HELD"],
  VERIFYING: ["SETTLING", "HELD", "REFUNDED"],
  SETTLING: ["SETTLED", "HELD", "REFUNDED"],
  SETTLED: [],
  REFUNDED: [],
  HELD: ["LOCKED", "VERIFYING", "SETTLING", "REFUNDED"],
};
