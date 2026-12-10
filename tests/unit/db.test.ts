import { describe, expect, it } from "vitest";
import * as fs from "node:fs";
import * as path from "node:path";
import { getPool } from "@/db/client";
import { migrate } from "@/db/migrate";
import { appendAudit, verifyChain } from "@/audit/log";
import * as schema from "@/db/schema";

describe("db schema (shape)", () => {
  it("exports expected tables", () => {
    for (const t of ["intents", "quotes", "escrows", "rates", "proofs", "webhooks", "auditEvents"]) {
      expect(schema).toHaveProperty(t);
    }
  });
  it("migration SQL enforces append-only audit", () => {
    const sql = fs.readFileSync(path.join(process.cwd(), "src/db/migrations/0001_init.sql"), "utf8");
    expect(sql).toContain("audit_events_append_only");
    expect(sql).toContain("BEFORE UPDATE OR DELETE");
    expect(sql).toContain("CREATE TABLE IF NOT EXISTS intents");
  });
});

const hasDb = Boolean(process.env.DATABASE_URL);
describe.skipIf(!hasDb)("db integration (DATABASE_URL set)", () => {
  it("migrates fresh, appends+verifies audit, rejects UPDATE on audit", async () => {
    const pool = getPool();
    expect(pool).not.toBeNull();
    await migrate();
    const a = await appendAudit(pool!, { actor: "test", action: "t09.smoke", detail: { n: 1 } });
    expect(a.hash).toMatch(/^[0-9a-f]{64}$/);
    const v = await verifyChain(pool!);
    expect(v.ok).toBe(true);
    await expect(pool!.query("update audit_events set actor='x' where hash=$1", [a.hash])).rejects.toThrow(/append-only/);
    await expect(pool!.query("delete from audit_events where hash=$1", [a.hash])).rejects.toThrow(/append-only/);
  });
});
