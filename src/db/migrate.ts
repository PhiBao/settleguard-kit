import * as fs from "node:fs";
import * as path from "node:path";
import { getPool } from "./client";

/** Apply 0001_init.sql (idempotent IF NOT EXISTS / OR REPLACE). */
export async function migrate(): Promise<void> {
  const pool = getPool();
  if (!pool) throw new Error("DATABASE_URL not configured");
  const sql = fs.readFileSync(path.join(process.cwd(), "src/db/migrations/0001_init.sql"), "utf8");
  await pool.query(sql);
}
