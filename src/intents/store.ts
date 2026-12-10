import type { Pool } from "pg";
import type { SettlementIntent, QuoteReceipt, EscrowLock, RatePin, WebhookEvent } from "./contracts";
import { getPool } from "@/db/client";

/**
 * Intent store with durable Postgres persistence (Neon in production).
 * - When DATABASE_URL is configured, the DB is authoritative: intents are
 *   persisted as full StoredIntent payloads on every mutation and hydrated
 *   on cold start, so judge-created intents survive serverless recycling.
 * - Without a DB, falls back to in-memory + disk proof bundles (dev/tests).
 * Mirror failures are logged loudly, never silently swallowed.
 */
export interface StoredIntent {
  intent: SettlementIntent;
  quote?: QuoteReceipt;
  escrow?: EscrowLock;
  ratePin?: RatePin;
  ratePinPost?: RatePin;
  fixtures?: string[];
}

export interface IntentStoreOpts {
  /** Explicit pool for tests; undefined = global pool from DATABASE_URL. */
  pool?: Pool | null;
}

export class IntentStore {
  private byId = new Map<string, StoredIntent>();
  private byIdempotency = new Map<string, string>();
  private byOrderId = new Map<string, string>();
  private webhookDeliveries = new Set<string>();
  private webhookEvents = new Map<string, WebhookEvent>();
  private hydratePromise: Promise<void> | null = null;
  private hydrated = false;

  constructor(private opts: IntentStoreOpts = {}) {}

  private pool(): Pool | null {
    return this.opts.pool !== undefined ? this.opts.pool : getPool();
  }

  /** Load durable state once per process (no-op without DB). Safe to call repeatedly. */
  async hydrate(): Promise<void> {
    if (this.hydrated) return;
    this.hydratePromise ??= this.doHydrate();
    await this.hydratePromise;
  }

  private async doHydrate(): Promise<void> {
    const pool = this.pool();
    if (!pool) { this.hydrated = true; return; }
    try {
      const { rows } = await pool.query<{ payload: unknown }>(
        "select payload from intents order by created_at desc",
      );
      for (const row of rows) {
        const stored = normalizeStored(row.payload);
        if (!stored?.intent?.id) continue;
        const existing = this.byId.get(stored.intent.id);
        if (!existing || stored.intent.updatedAt >= existing.intent.updatedAt) {
          this.install(stored);
        }
      }
      const wh = await pool.query<{ idempotency_key: string }>("select idempotency_key from webhooks");
      for (const r of wh.rows) this.webhookDeliveries.add(r.idempotency_key);
    } catch (e) {
      console.error(JSON.stringify({ store: "hydrate-failed", error: String(e) }));
    }
    this.hydrated = true;
  }

  private install(stored: StoredIntent) {
    this.byId.set(stored.intent.id, stored);
    this.byIdempotency.set(stored.intent.idempotencyKey, stored.intent.id);
    if (stored.quote?.orderId) this.byOrderId.set(stored.quote.orderId, stored.intent.id);
  }

  async create(intent: SettlementIntent): Promise<{ stored: StoredIntent; created: boolean }> {
    await this.hydrate();
    const existingId = this.byIdempotency.get(intent.idempotencyKey);
    if (existingId) {
      return { stored: this.byId.get(existingId)!, created: false }; // idempotent replay (incl. DB)
    }
    const stored: StoredIntent = { intent };
    this.install(stored);
    await this.persistStored(stored);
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
    this.byIdempotency.set(intent.idempotencyKey, intent.id);
    await this.persistStored(s);
    return s;
  }

  async setQuote(intentId: string, quote: QuoteReceipt): Promise<StoredIntent> {
    const s = this.mustGet(intentId);
    s.quote = quote;
    if (quote.orderId) this.byOrderId.set(quote.orderId, intentId);
    await this.persistStored(s);
    return s;
  }

  async setEscrow(intentId: string, escrow: EscrowLock): Promise<StoredIntent> {
    const s = this.mustGet(intentId);
    s.escrow = escrow;
    await this.persistStored(s);
    return s;
  }

  async setRatePin(intentId: string, ratePin: RatePin): Promise<StoredIntent> {
    const s = this.mustGet(intentId);
    s.ratePin = ratePin;
    await this.persistStored(s);
    return s;
  }

  async setRatePinPost(intentId: string, ratePinPost: RatePin): Promise<StoredIntent> {
    const s = this.mustGet(intentId);
    s.ratePinPost = ratePinPost;
    await this.persistStored(s);
    return s;
  }

  list(): StoredIntent[] {
    return [...this.byId.values()].sort((a, b) => b.intent.createdAt.localeCompare(a.intent.createdAt));
  }

  /** Claim a webhook delivery id exactly once (in-memory; see claimWebhookAsync for DB). */
  claimWebhook(deliveryId: string): boolean {
    if (this.webhookDeliveries.has(deliveryId)) return false;
    this.webhookDeliveries.add(deliveryId);
    return true;
  }

  /** DB-backed exactly-once claim: unique idempotency_key on webhooks table. */
  async claimWebhookAsync(deliveryId: string, provider: "gaian" | "trustless" = "gaian"): Promise<boolean> {
    if (this.webhookDeliveries.has(deliveryId)) return false;
    const pool = this.pool();
    if (pool) {
      try {
        const res = await pool.query(
          `insert into webhooks (id, provider, idempotency_key, applied, payload, received_at)
           values ($1,$2,$3,false,$4,now()) on conflict (idempotency_key) do nothing`,
          [deliveryId, provider, deliveryId, JSON.stringify({ delivery: deliveryId })],
        );
        if ((res.rowCount ?? 0) === 0) return false;
      } catch (e) {
        console.error(JSON.stringify({ store: "webhook-claim-failed", deliveryId, error: String(e) }));
        return false; // fail closed: do not ack an unrecorded delivery
      }
    }
    this.webhookDeliveries.add(deliveryId);
    return true;
  }

  async recordWebhook(ev: WebhookEvent): Promise<void> {
    this.webhookEvents.set(ev.id, ev);
    const pool = this.pool();
    if (!pool) return;
    try {
      await pool.query(
        "update webhooks set applied=$1, payload=$2 where idempotency_key=$3",
        [ev.applied, JSON.stringify(ev), ev.idempotencyKey],
      );
    } catch (e) {
      console.error(JSON.stringify({ store: "webhook-record-failed", id: ev.id, error: String(e) }));
    }
  }

  getWebhook(id: string): WebhookEvent | undefined {
    return this.webhookEvents.get(id);
  }

  /** Persist the full StoredIntent (authoritative payload) + leg rows. */
  async persistStored(stored: StoredIntent): Promise<void> {
    const pool = this.pool();
    if (!pool) return;
    const intent = stored.intent;
    try {
      await pool.query(
        `insert into intents (id, kind, state, idempotency_key, payload, created_at, updated_at)
         values ($1,$2,$3,$4,$5,$6,$7)
         on conflict (id) do update set state=excluded.state, payload=excluded.payload, updated_at=excluded.updated_at`,
        [intent.id, intent.kind, intent.state, intent.idempotencyKey, JSON.stringify(stored), intent.createdAt, intent.updatedAt],
      );
      if (stored.quote?.quoteId) {
        await pool.query(
          `insert into quotes (quote_id, intent_id, order_id, payload, created_at)
           values ($1,$2,$3,$4,$5)
           on conflict (quote_id) do update set order_id=excluded.order_id, payload=excluded.payload`,
          [stored.quote.quoteId, intent.id, stored.quote.orderId ?? null, JSON.stringify(stored.quote), intent.createdAt],
        );
      }
      if (stored.escrow) {
        await pool.query(
          `insert into escrows (id, intent_id, mode, payload, created_at)
           values ($1,$2,$3,$4,$5)
           on conflict (id) do update set mode=excluded.mode, payload=excluded.payload`,
          [intent.id, intent.id, stored.escrow.mode, JSON.stringify(stored.escrow), intent.createdAt],
        );
      }
      if (stored.ratePin) {
        await pool.query(
          `insert into rates (id, intent_id, payload, created_at)
           values ($1,$2,$3,$4)
           on conflict (id) do update set payload=excluded.payload`,
          [`${intent.id}-${stored.ratePin.feedTimestamp}`, intent.id, JSON.stringify(stored.ratePin), intent.createdAt],
        );
      }
    } catch (e) {
      console.error(JSON.stringify({ store: "pg-persist-failed", intentId: intent.id, error: String(e) }));
      throw e; // callers must not report success on a failed durable write
    }
  }

  private mustGet(id: string): StoredIntent {
    const s = this.byId.get(id);
    if (!s) throw new Error(`intent not found: ${id}`);
    return s;
  }
}

/** Accept new StoredIntent payloads and legacy bare-intent payloads. */
export function normalizeStored(payload: unknown): StoredIntent | null {
  if (!payload || typeof payload !== "object") return null;
  const p = payload as Record<string, unknown>;
  if (p.intent && typeof p.intent === "object") return p as unknown as StoredIntent;
  if (typeof p.id === "string" && typeof p.state === "string") {
    return { intent: p as unknown as SettlementIntent };
  }
  return null;
}

export const intentStore = new IntentStore();
