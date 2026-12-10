import { NextResponse } from "next/server";
import { checkDb } from "@/db/client";

export const dynamic = "force-dynamic";

export async function GET() {
  const db = await checkDb();
  return NextResponse.json({
    ok: db === "READY" || db === "NOT_CONFIGURED",
    service: "settleguard-kit",
    db,
    time: new Date().toISOString(),
  });
}
