import crypto from "node:crypto";
import type { Pool } from "pg";

/** Append-only, hash-chained audit log. DB trigger also rejects UPDATE/DELETE. */

export function canonicalEvent(e: { actor: string; action: string; intentId?: string | null; detail: unknown; prevHash: string; createdAt: string }): string {
  return JSON.stringify({
    actor: e.actor, action: e.action, intentId: e.intentId ?? null,
    detail: e.detail, prevHash: e.prevHash, createdAt: e.createdAt,
  });
}

export function hashEvent(canonical: string): string {
  return crypto.createHash("sha256").update(canonical).digest("hex");
}

export async function appendAudit(pool: Pool, e: {
  actor: string; action: string; intentId?: string | null; detail: unknown;
}): Promise<{ hash: string; prevHash: string }> {
  const { rows } = await pool.query<{ hash: string }>("select hash from audit_events order by seq desc limit 1");
  const prevHash = rows[0]?.hash ?? "GENESIS";
  const createdAt = new Date().toISOString();
  const hash = hashEvent(canonicalEvent({ ...e, prevHash, createdAt }));
  await pool.query(
    "insert into audit_events (actor, action, intent_id, detail, prev_hash, hash, created_at) values ($1,$2,$3,$4,$5,$6,$7)",
    [e.actor, e.action, e.intentId ?? null, JSON.stringify(e.detail), prevHash, hash, createdAt],
  );
  return { hash, prevHash };
}

export async function verifyChain(pool: Pool): Promise<{ ok: boolean; count: number; brokenAt?: number }> {
  const { rows } = await pool.query("select seq, actor, action, intent_id, detail, prev_hash, hash, created_at from audit_events order by seq asc");
  let prev = "GENESIS";
  for (const r of rows as Array<Record<string, unknown>>) {
    const createdAt = new Date(r.created_at as string).toISOString();
    const expected = hashEvent(canonicalEvent({
      actor: String(r.actor), action: String(r.action),
      intentId: (r.intent_id as string | null) ?? null,
      detail: r.detail, prevHash: String(r.prev_hash), createdAt,
    }));
    if (r.prev_hash !== prev || expected !== r.hash) return { ok: false, count: rows.length, brokenAt: Number(r.seq) };
    prev = String(r.hash);
  }
  return { ok: true, count: rows.length };
}
