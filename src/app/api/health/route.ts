import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

/** Deployment health check. Reveals no secrets — only which data mode is active. */
export function GET() {
  return NextResponse.json({
    status: "ok",
    app: "regisync",
    dataMode: process.env.NEXT_PUBLIC_SUPABASE_URL ? "supabase-configured" : "persistent-demo",
    sessionSecretConfigured: Boolean(process.env.SESSION_SECRET),
    time: new Date().toISOString(),
  });
}
