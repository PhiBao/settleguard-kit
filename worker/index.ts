interface Env {
  APP_URL: string;
  CRON_SECRET: string;
}

/** Cloudflare cron → call Vercel expiry worker every 5 minutes.
 * Secrets are Worker secrets (never in config). The Vercel route verifies
 * the same CRON_SECRET with a constant-time compare. */
export default {
  async scheduled(_controller: ScheduledController, env: Env, ctx: ExecutionContext): Promise<void> {
    const url = `${env.APP_URL.replace(/\/$/, "")}/api/cron/expire`;
    ctx.waitUntil(
      fetch(url, {
        method: "GET",
        headers: { Authorization: `Bearer ${env.CRON_SECRET}` },
      }).then(async (res) => {
        console.log(JSON.stringify({ cron: "settleguard-expiry", status: res.status, body: (await res.text()).slice(0, 400), at: new Date().toISOString() }));
      }).catch((e) => {
        console.error(JSON.stringify({ cron: "settleguard-expiry", error: String(e) }));
      }),
    );
  },
};
