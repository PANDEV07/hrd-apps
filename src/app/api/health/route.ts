import { NextResponse } from "next/server";
import { ensureDatabaseInitialized, getSql, isDatabaseConfigured } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET() {
  if (!isDatabaseConfigured()) {
    return NextResponse.json(
      {
        ok: false,
        configured: false,
        message:
          "DATABASE_URL is not configured. Add your Neon Postgres connection string in .env.local or Vercel Environment Variables.",
      },
      { status: 503 }
    );
  }

  try {
    await ensureDatabaseInitialized();
    const sql = getSql();
    const rows = await sql`SELECT NOW() AS server_time`;
    return NextResponse.json({
      ok: true,
      configured: true,
      serverTime: rows[0]?.server_time ?? null,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Database error";
    return NextResponse.json(
      { ok: false, configured: true, message },
      { status: 500 }
    );
  }
}
