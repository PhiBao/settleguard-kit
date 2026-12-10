import * as fs from "node:fs";
import * as path from "node:path";

/** Persist a non-secret env value to gitignored .env.local (no printing). */
export function persistEnvLocal(values: Record<string, string>): void {
  const p = path.join(process.cwd(), ".env.local");
  let existing = fs.existsSync(p) ? fs.readFileSync(p, "utf8") : "";
  for (const [k, v] of Object.entries(values)) {
    const re = new RegExp(`^${k}=.*$`, "m");
    existing = re.test(existing) ? existing.replace(re, `${k}=${v}`) : `${existing}\n${k}=${v}\n`;
  }
  fs.writeFileSync(p, existing, { mode: 0o600 });
}
