import type { SettlementIntent, QuoteReceipt, EscrowLock, RatePin, WebhookEvent } from "./contracts";
import { getPool } from "@/db/client";

/**
 * Intent store: in-memory authoritative for the process; Postgres mirror
 * (intents table, payload jsonb) when DATABASE_URL is configured.
 * Mirror failures are logged, never swallowed silently into proof.
 */
export interface StoredIntent {
  intent: SettlementIntent;
  quote?: QuoteReceipt;
  escrow?: EscrowLock;
  ratePin?: RatePin;
  fixtures?: string[];
}

export class IntentStore {
  private byId = new Map<string, StoredIntent>();
  private byIdempotency = new Map<string, string>();
  private byOrderId = new Map<string, string>();
  private webhookDeliveries = new Set<string>();
  private webhookEvents = new Map<string, WebhookEvent>();

  async create(intent: SettlementIntent): Promise<{ stored: StoredIntent; created: boolean }> {
    const existingId = this.byIdempotency.get(intent.idempotencyKey);
    if (existingId) {
      return { stored: this.byId.get(existingId)!, created: false }; // idempotent replay
    }
    const stored: StoredIntent = { intent };
    this.byId.set(intent.id, stored);
    this.byIdempotency.set(intent.idempotencyKey, intent.id);
    await this.mirrorIntent(intent);
    return { stored, created: true };
  }

  get(id: string): StoredIntent | undefined {
    return this.byId.get(id);
  }

  findByOrderId(orderId: string): StoredIntent | undefined {
    const id = this.byOrderId.get(orderId);
    return id ? this.byId.get(id) : undefined;
  }

  async updateIntent(intent: SettlementIntent): Promise<StoredIntent> {
    const s = this.byId.get(intent.id);
    if (!s) throw new Error(`intent not found: ${intent.id}`);
    s.intent = intent;
    await this.mirrorIntent(intent);
    return s;
  }

  setQuote(intentId: string, quote: QuoteReceipt) {
    const s = this.mustGet(intentId);
    s.quote = quote;
    if (quote.orderId) this.byOrderId.set(quote.orderId, intentId);
    return s;
  }

  setEscrow(intentId: string, escrow: EscrowLock) {
    const s = this.mustGet(intentId);
    s.escrow = escrow;
    return s;
  }

  setRatePin(intentId: string, ratePin: RatePin) {
    const s = this.mustGet(intentId);
    s.ratePin = ratePin;
    return s;
  }

  list(): StoredIntent[] {
    return [...this.byId.values()].sort((a, b) => b.intent.createdAt.localeCompare(a.intent.createdAt));
  }

  /** Claim a webhook delivery id exactly once. Returns true if first sight. */
  claimWebhook(deliveryId: string): boolean {
    if (this.webhookDeliveries.has(deliveryId)) return false;
    this.webhookDeliveries.add(deliveryId);
    return true;
  }

  recordWebhook(ev: WebhookEvent) {
    this.webhookEvents.set(ev.id, ev);
  }

  getWebhook(id: string): WebhookEvent | undefined {
    return this.webhookEvents.get(id);
  }

  private mustGet(id: string): StoredIntent {
    const s = this.byId.get(id);
    if (!s) throw new Error(`intent not found: ${id}`);
    return s;
  }

  private async mirrorIntent(intent: SettlementIntent): Promise<void> {
    const pool = getPool();
    if (!pool) return;
    try {
      await pool.query(
        `insert into intents (id, kind, state, idempotency_key, payload, created_at, updated_at)
         values ($1,$2,$3,$4,$5,$6,$7)
         on conflict (id) do update set state=excluded.state, payload=excluded.payload, updated_at=excluded.updated_at`,
        [intent.id, intent.kind, intent.state, intent.idempotencyKey, JSON.stringify(intent), intent.createdAt, intent.updatedAt],
      );
    } catch (e) {
      console.error(JSON.stringify({ store: "pg-mirror-failed", intentId: intent.id, error: String(e) }));
    }
  }
}

export const intentStore = new IntentStore();
