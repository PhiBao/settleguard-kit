import { migrate } from "../src/db/migrate";
import { getPool } from "../src/db/client";

migrate()
  .then(async () => {
    console.log(JSON.stringify({ migrated: true }));
    await getPool()?.end();
  })
  .catch(async (e) => {
    console.error(JSON.stringify({ migrated: false, error: String(e) }));
    await getPool()?.end().catch(() => undefined);
    process.exit(1);
  });
