import { pgTable, text, integer, boolean, jsonb, timestamp, index } from "drizzle-orm/pg-core";

/** Relational mirror of core contracts (see src/intents/contracts.ts).
 *  Payload jsonb holds the validated contract object; columns mirror hot fields for queries. */

export const intents = pgTable("intents", {
  id: text("id").primaryKey(),
  kind: text("kind").notNull(),
  state: text("state").notNull(),
  idempotencyKey: text("idempotency_key").notNull().unique(),
  payload: jsonb("payload").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull(),
}, (t) => [
  index("intents_state_idx").on(t.state),
  index("intents_created_idx").on(t.createdAt),
]);

export const quotes = pgTable("quotes", {
  quoteId: text("quote_id").primaryKey(),
  intentId: text("intent_id").notNull(),
  orderId: text("order_id"),
  payload: jsonb("payload").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
});

export const escrows = pgTable("escrows", {
  id: text("id").primaryKey(),
  intentId: text("intent_id").notNull(),
  mode: text("mode").notNull(),
  payload: jsonb("payload").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
});

export const rates = pgTable("rates", {
  id: text("id").primaryKey(),
  intentId: text("intent_id").notNull(),
  payload: jsonb("payload").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
});

export const proofs = pgTable("proofs", {
  intentId: text("intent_id").primaryKey(),
  bundleHash: text("bundle_hash").notNull(),
  payload: jsonb("payload").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
});

export const webhooks = pgTable("webhooks", {
  id: text("id").primaryKey(),
  provider: text("provider").notNull(),
  idempotencyKey: text("idempotency_key").notNull().unique(),
  applied: boolean("applied").notNull().default(false),
  payload: jsonb("payload").notNull(),
  receivedAt: timestamp("received_at", { withTimezone: true }).notNull(),
});

export const auditEvents = pgTable("audit_events", {
  seq: integer("seq").generatedAlwaysAsIdentity().primaryKey(),
  // NOTE: generated column ordering; app inserts assign via identity.
  actor: text("actor").notNull(),
  action: text("action").notNull(),
  intentId: text("intent_id"),
  detail: jsonb("detail").notNull(),
  prevHash: text("prev_hash").notNull(),
  hash: text("hash").notNull().unique(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
});
