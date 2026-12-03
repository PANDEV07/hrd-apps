import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { ensureDatabaseInitialized, getSql } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    await ensureDatabaseInitialized();
    const sql = getSql();
    const rows = await sql`SELECT * FROM company_settings WHERE id = 1 LIMIT 1`;
    return NextResponse.json({ settings: rows[0] ?? null });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Gagal memuat pengaturan." },
      { status: 500 }
    );
  }
}

export async function PATCH(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (user.role !== "hrd") {
      return NextResponse.json(
        { error: "Hanya Admin HRD yang dapat mengubah pengaturan kantor." },
        { status: 403 }
      );
    }

    const body = await request.json();
    const companyName = String(body.company_name || "PT Nusantara Digital Sejahtera").trim();
    const officeName = String(body.office_name || "Kantor Pusat Jakarta").trim();
    const officeLat = Number(body.office_lat);
    const officeLng = Number(body.office_lng);
    const officeRadiusM = Math.max(50, Math.min(50000, Number(body.office_radius_m) || 250));
    const workStartTime = String(body.work_start_time || "08:00").trim();
    const workEndTime = String(body.work_end_time || "17:00").trim();
    const lateTolerance = Math.max(0, Math.min(120, Number(body.late_tolerance_minutes) || 15));

    if (!Number.isFinite(officeLat) || !Number.isFinite(officeLng)) {
      return NextResponse.json(
        { error: "Koordinat latitude dan longitude kantor tidak valid." },
        { status: 400 }
      );
    }

    await ensureDatabaseInitialized();
    const sql = getSql();

    const updated = await sql`
      UPDATE company_settings
      SET
        company_name = ${companyName},
        office_name = ${officeName},
        office_lat = ${officeLat},
        office_lng = ${officeLng},
        office_radius_m = ${officeRadiusM},
        work_start_time = ${workStartTime},
        work_end_time = ${workEndTime},
        late_tolerance_minutes = ${lateTolerance},
        updated_at = NOW()
      WHERE id = 1
      RETURNING *
    `;

    return NextResponse.json({
      message: "Pengaturan kantor dan jam kerja berhasil diperbarui.",
      settings: updated[0],
    });
  } catch (err) {
    console.error("PATCH /api/settings error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Gagal menyimpan pengaturan." },
      { status: 500 }
    );
  }
}
