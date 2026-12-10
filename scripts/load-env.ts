/** Load .env.local into process.env without printing values (shared by scripts). */
import * as fs from "node:fs";
import * as path from "node:path";

export function loadEnvLocal(): void {
  const p = path.join(process.cwd(), ".env.local");
  if (!fs.existsSync(p)) return;
  for (const line of fs.readFileSync(p, "utf8").split("\n")) {
    const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
    if (m && !process.env[m[1]]) {
      let value = m[2].trim();
      if (value.length >= 2 && ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'")))) {
        value = value.slice(1, -1); // dashboard keys may be quoted to preserve trailing '=' padding
      }
      process.env[m[1]] = value;
    }
  }
}
