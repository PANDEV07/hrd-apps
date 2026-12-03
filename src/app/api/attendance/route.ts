import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { ensureDatabaseInitialized, getSql } from "@/lib/db";
import {
  calculateDistanceMeters,
  getJakartaDateString,
  getJakartaTimeHHMM,
  timeToMinutes,
} from "@/lib/time";
import type { CompanySettings, WorkMode } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    await ensureDatabaseInitialized();
    const sql = getSql();
    const { searchParams } = new URL(request.url);
    const scope = searchParams.get("scope") || "mine";
    const month = searchParams.get("month") || getJakartaDateString().slice(0, 7);
    const dateFilter = searchParams.get("date");

    const isAll = scope === "all" && user.role === "hrd";

    let records;
    if (isAll) {
      if (dateFilter) {
        records = await sql`
          SELECT
            a.*,
            TO_CHAR(a.work_date, 'YYYY-MM-DD') AS work_date,
            u.name AS employee_name,
            u.employee_code,
            u.department,
            u.position
          FROM attendances a
          JOIN users u ON u.id = a.user_id
          WHERE a.work_date = ${dateFilter}::date
          ORDER BY a.clock_in_at DESC NULLS LAST, u.name ASC
        `;
      } else {
        records = await sql`
          SELECT
            a.*,
            TO_CHAR(a.work_date, 'YYYY-MM-DD') AS work_date,
            u.name AS employee_name,
            u.employee_code,
            u.department,
            u.position
          FROM attendances a
          JOIN users u ON u.id = a.user_id
          WHERE TO_CHAR(a.work_date, 'YYYY-MM') = ${month}
          ORDER BY a.work_date DESC, a.clock_in_at DESC NULLS LAST
          LIMIT 250
        `;
      }
    } else {
      records = await sql`
        SELECT
          a.*,
          TO_CHAR(a.work_date, 'YYYY-MM-DD') AS work_date,
          u.name AS employee_name,
          u.employee_code,
          u.department,
          u.position
        FROM attendances a
        JOIN users u ON u.id = a.user_id
        WHERE a.user_id = ${user.id}
          AND TO_CHAR(a.work_date, 'YYYY-MM') = ${month}
        ORDER BY a.work_date DESC
      `;
    }

    return NextResponse.json({ records, month });
  } catch (err) {
    console.error("GET /api/attendance error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Gagal memuat data absensi." },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await request.json();
    const action = body.action as "clock_in" | "clock_out";
    if (action !== "clock_in" && action !== "clock_out") {
      return NextResponse.json(
        { error: "Aksi absensi tidak valid." },
        { status: 400 }
      );
    }

    const lat = typeof body.lat === "number" ? body.lat : null;
    const lng = typeof body.lng === "number" ? body.lng : null;
    const address =
      typeof body.address === "string" && body.address.trim()
        ? body.address.trim().slice(0, 300)
        : lat !== null && lng !== null
          ? `${lat.toFixed(6)}, ${lng.toFixed(6)}`
          : "Lokasi tidak terdeteksi";
    const photo = typeof body.photo === "string" ? body.photo : null;
    const note =
      typeof body.note === "string" ? body.note.trim().slice(0, 500) : null;
    const rawWorkMode = String(body.work_mode || "WFO").toUpperCase();
    const workMode: WorkMode =
      rawWorkMode === "WFH"
        ? "WFH"
        : rawWorkMode === "DINAS"
          ? "Dinas"
          : "WFO";

    if (!photo || !photo.startsWith("data:image/")) {
      return NextResponse.json(
        { error: "Foto selfie kamera wajib diambil sebelum melakukan absensi." },
        { status: 400 }
      );
    }

    if (photo.length > 600_000) {
      return NextResponse.json(
        { error: "Ukuran foto terlalu besar. Silakan ambil ulang foto." },
        { status: 400 }
      );
    }

    await ensureDatabaseInitialized();
    const sql = getSql();

    const settingsRows = await sql`SELECT * FROM company_settings WHERE id = 1 LIMIT 1`;
    const settings = settingsRows[0] as unknown as CompanySettings | undefined;

    const today = getJakartaDateString();
    const nowHHMM = getJakartaTimeHHMM();
    const nowMinutes = timeToMinutes(nowHHMM);

    const distanceMeters =
      lat !== null && lng !== null && settings
        ? calculateDistanceMeters(
            lat,
            lng,
            Number(settings.office_lat),
            Number(settings.office_lng)
          )
        : null;

    const existingRows = await sql`
      SELECT * FROM attendances
      WHERE user_id = ${user.id} AND work_date = ${today}::date
      LIMIT 1
    `;
    const existing = existingRows[0] as
      | { id: number; clock_in_at: string | null; clock_out_at: string | null }
      | undefined;

    if (action === "clock_in") {
      if (existing?.clock_in_at) {
        return NextResponse.json(
          { error: "Anda sudah melakukan absen masuk hari ini." },
          { status: 409 }
        );
      }

      const startMinutes = timeToMinutes(settings?.work_start_time || "08:00");
      const tolerance = Number(settings?.late_tolerance_minutes ?? 15);
      const status = nowMinutes > startMinutes + tolerance ? "late" : "on_time";

      const inserted = await sql`
        INSERT INTO attendances (
          user_id,
          work_date,
          clock_in_at,
          clock_in_lat,
          clock_in_lng,
          clock_in_address,
          clock_in_distance_m,
          clock_in_photo,
          clock_in_status,
          clock_in_note,
          work_mode
        )
        VALUES (
          ${user.id},
          ${today}::date,
          NOW(),
          ${lat},
          ${lng},
          ${address},
          ${distanceMeters},
          ${photo},
          ${status},
          ${note},
          ${workMode}
        )
        RETURNING *, TO_CHAR(work_date, 'YYYY-MM-DD') AS work_date
      `;

      return NextResponse.json({
        message:
          status === "late"
            ? "Absen masuk tercatat (Terlambat)."
            : "Absen masuk berhasil dicatat (Tepat Waktu).",
        record: inserted[0],
      });
    } else {
      if (!existing?.clock_in_at) {
        return NextResponse.json(
          { error: "Anda belum melakukan absen masuk hari ini." },
          { status: 400 }
        );
      }
      if (existing.clock_out_at) {
        return NextResponse.json(
          { error: "Anda sudah melakukan absen pulang hari ini." },
          { status: 409 }
        );
      }

      const endMinutes = timeToMinutes(settings?.work_end_time || "17:00");
      const outStatus =
        nowMinutes < endMinutes - 5
          ? "early_leave"
          : nowMinutes > endMinutes + 60
            ? "overtime"
            : "normal";

      const updated = await sql`
        UPDATE attendances
        SET
          clock_out_at = NOW(),
          clock_out_lat = ${lat},
          clock_out_lng = ${lng},
          clock_out_address = ${address},
          clock_out_distance_m = ${distanceMeters},
          clock_out_photo = ${photo},
          clock_out_status = ${outStatus},
          clock_out_note = ${note}
        WHERE id = ${existing.id}
        RETURNING *, TO_CHAR(work_date, 'YYYY-MM-DD') AS work_date
      `;

      return NextResponse.json({
        message: "Absen pulang berhasil dicatat. Terima kasih atas kerja keras Anda hari ini!",
        record: updated[0],
      });
    }
  } catch (err) {
    console.error("POST /api/attendance error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Gagal menyimpan absensi." },
      { status: 500 }
    );
  }
}
