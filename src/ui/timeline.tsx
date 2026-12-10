import type { StoredIntent } from "@/intents/store";

function Leg({ n, title, status, detail }: { n: number; title: string; status: "done" | "active" | "pending" | "held"; detail: string }) {
  const color = status === "done" ? "var(--settled)" : status === "held" ? "var(--refunded)" : status === "active" ? "var(--locked)" : "var(--ink-soft)";
  const glyph = status === "done" ? "✓" : status === "held" ? "✕" : status === "active" ? "●" : "○";
  return (
    <div style={{ display: "flex", gap: 12, padding: "10px 0", borderBottom: "1px solid var(--rule)" }}>
      <div className="mono" style={{ width: 28, height: 28, border: `2px solid ${color}`, borderRadius: "50%", color, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0, fontSize: 12 }}>{glyph}</div>
      <div>
        <div style={{ fontWeight: 600 }}>{n}. {title}</div>
        <div className="mono" style={{ fontSize: 12, color: "var(--ink-soft)", wordBreak: "break-all" }}>{detail}</div>
      </div>
    </div>
  );
}

export function LegTimeline({ stored }: { stored: StoredIntent }) {
  const { intent, quote, escrow, ratePin, ratePinPost } = stored;
  const stateOrder = ["QUOTED", "LOCKED", "VERIFYING", "SETTLING", "SETTLED"];
  const idx = stateOrder.indexOf(intent.state);
  const legStatus = (i: number, has: boolean): "done" | "active" | "pending" | "held" => {
    if (intent.state === "HELD") return has ? "done" : "held";
    if (idx > i || has) return idx === i && intent.state !== "SETTLED" ? "active" : "done";
    if (idx === i) return "active";
    return "pending";
  };
  return (
    <div>
      <Leg n={1} title="Quote (Gaian)" status={quote ? legStatus(0, true) : intent.holdReason ? "held" : "pending"}
        detail={quote ? `quoteId=${quote.quoteId} expires=${quote.expiresAt} settlement=${quote.settlementAmount} ${quote.settlementCurrency}` : "no Gaian quote yet"} />
      <Leg n={2} title="Escrow lock" status={legStatus(1, !!escrow?.lockTxHash)}
        detail={escrow?.lockTxHash ? `${escrow.mode} tx=${escrow.lockTxHash} amount=${escrow.amount} ${escrow.assetCode}` : "not locked"} />
      <Leg n={3} title="On-chain verify + fiat" status={legStatus(2, !!quote?.orderId)}
        detail={quote?.orderId ? `orderId=${quote.orderId} status=${quote.orderStatusLabel ?? "-"} tx=${quote.transactionHash ?? "-"}` : "no order placed"} />
      <Leg n={4} title="Rate pin (Reflector)" status={ratePin ? (ratePin.verdict === "FRESH" ? "done" : "held") : "pending"}
        detail={ratePin ? `${ratePin.network} ${ratePin.assetLabel} = ${ratePin.price} verdict=${ratePin.verdict} feedTs=${ratePin.feedTimestamp}${ratePinPost ? ` · post-quote ${ratePinPost.price} (${ratePinPost.verdict})` : ""}` : "no pin"} />
      <Leg n={5} title="Settlement / refund" status={intent.state === "SETTLED" || intent.state === "REFUNDED" ? "done" : intent.state === "HELD" ? "held" : "pending"}
        detail={
          intent.state === "SETTLED" ? `settled releaseTx=${escrow?.releaseTxHash ?? "-"}`
          : intent.state === "REFUNDED" ? `refunded refundTx=${escrow?.refundTxHash ?? "-"}`
          : `state=${intent.state} expires=${intent.intentExpiresAt}${intent.holdReason ? ` hold=${intent.holdReason}` : ""}`
        } />
    </div>
  );
}
