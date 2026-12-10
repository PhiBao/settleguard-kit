import { Pool } from "pg";

/** Lazy singleton. Returns null when DATABASE_URL is unset (honest NOT_CONFIGURED). */
let pool: Pool | null = null;

export function getPool(): Pool | null {
  const url = process.env.DATABASE_URL;
  if (!url) return null;
  pool ??= new Pool({ connectionString: url, max: 5, connectionTimeoutMillis: 3000 });
  return pool;
}

export async function checkDb(): Promise<"READY" | "NOT_CONFIGURED" | "UNREACHABLE"> {
  const p = getPool();
  if (!p) return "NOT_CONFIGURED";
  try {
    await p.query("select 1");
    return "READY";
  } catch {
    return "UNREACHABLE";
  }
}
