import Link from "next/link";
import { intentStore } from "@/intents/store";
import { IntentStrip, BankIntentForm } from "@/ui/strips";

export const dynamic = "force-dynamic";

export default async function IntentsPage() {
  await intentStore.hydrate();
  const all = intentStore.list();
  return (
    <main style={{ maxWidth: 900, margin: "0 auto", padding: "16px 20px 40px" }}>
      <p className="mono" style={{ fontSize: 12 }}><Link href="/">← ledger</Link></p>
      <h1 style={{ fontSize: 22 }}>All guarded intents</h1>
      {all.length === 0 ? (
        <p>No intents yet. <Link href="/">Create a guarded intent</Link> from the sandbox VietQR string.</p>
      ) : (
        all.map((s) => <IntentStrip key={s.intent.id} stored={s} />)
      )}
      <BankIntentForm />
    </main>
  );
}
