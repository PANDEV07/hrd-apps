import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { ensureDatabaseInitialized, getSql } from "@/lib/db";
import { calculateInclusiveDays, timeToMinutes } from "@/lib/time";
import type { RequestType } from "@/lib/types";

export const dynamic = "force-dynamic";

const ALLOWED_TYPES: RequestType[] = [
  "cuti",
  "sakit",
  "izin_pulang_cepat",
  "izin_datang_terlambat",
  "lembur",
  "koreksi_absensi",
];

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
    const typeFilter = searchParams.get("type");
    const statusFilter = searchParams.get("status");

    const isAll = scope === "all" && user.role === "hrd";

    const rows = isAll
      ? await sql`
          SELECT
            r.*,
            TO_CHAR(r.start_date, 'YYYY-MM-DD') AS start_date,
            TO_CHAR(r.end_date, 'YYYY-MM-DD') AS end_date,
            u.name AS employee_name,
            u.employee_code,
            u.department,
            u.position,
            rev.name AS reviewer_name
          FROM hr_requests r
          JOIN users u ON u.id = r.user_id
          LEFT JOIN users rev ON rev.id = r.reviewed_by
          ORDER BY
            CASE WHEN r.status = 'pending' THEN 0 ELSE 1 END,
            r.created_at DESC
          LIMIT 250
        `
      : await sql`
          SELECT
            r.*,
            TO_CHAR(r.start_date, 'YYYY-MM-DD') AS start_date,
            TO_CHAR(r.end_date, 'YYYY-MM-DD') AS end_date,
            u.name AS employee_name,
            u.employee_code,
            u.department,
            u.position,
            rev.name AS reviewer_name
          FROM hr_requests r
          JOIN users u ON u.id = r.user_id
          LEFT JOIN users rev ON rev.id = r.reviewed_by
          WHERE r.user_id = ${user.id}
          ORDER BY r.created_at DESC
          LIMIT 150
        `;

    const filtered = rows.filter((item) => {
      if (typeFilter && typeFilter !== "all" && item.request_type !== typeFilter) {
        return false;
      }
      if (statusFilter && statusFilter !== "all" && item.status !== statusFilter) {
        return false;
      }
      return true;
    });

    return NextResponse.json({ requests: filtered });
  } catch (err) {
    console.error("GET /api/requests error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Gagal memuat pengajuan." },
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
    const requestType = body.request_type as RequestType;
    const subCategory =
      typeof body.sub_category === "string" && body.sub_category.trim()
        ? body.sub_category.trim().slice(0, 60)
        : null;
    const startDate = String(body.start_date || "").trim();
    const endDateRaw = String(body.end_date || startDate).trim();
    const requestedTime =
      typeof body.requested_time === "string" && body.requested_time.trim()
        ? body.requested_time.trim().slice(0, 10)
        : null;
    const endTime =
      typeof body.end_time === "string" && body.end_time.trim()
        ? body.end_time.trim().slice(0, 10)
        : null;
    const reason = String(body.reason || "").trim();
    const attachmentName =
      typeof body.attachment_name === "string" && body.attachment_name.trim()
        ? body.attachment_name.trim().slice(0, 200)
        : null;
    const attachmentData =
      typeof body.attachment_data === "string" && body.attachment_data.startsWith("data:")
        ? body.attachment_data
        : null;

    if (!ALLOWED_TYPES.includes(requestType)) {
      return NextResponse.json(
        { error: "Jenis pengajuan tidak valid." },
        { status: 400 }
      );
    }

    if (!/^\d{4}-\d{2}-\d{2}$/.test(startDate)) {
      return NextResponse.json(
        { error: "Tanggal wajib diisi dengan format valid." },
        { status: 400 }
      );
    }

    const isSingleDayType =
      requestType === "izin_pulang_cepat" ||
      requestType === "izin_datang_terlambat" ||
      requestType === "lembur" ||
      requestType === "koreksi_absensi";

    const endDate = isSingleDayType ? startDate : endDateRaw;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(endDate) || endDate < startDate) {
      return NextResponse.json(
        { error: "Tanggal selesai harus sama atau setelah tanggal mulai." },
        { status: 400 }
      );
    }

    if (
      (requestType === "izin_pulang_cepat" ||
        requestType === "izin_datang_terlambat") &&
      !requestedTime
    ) {
      return NextResponse.json(
        {
          error:
            requestType === "izin_pulang_cepat"
              ? "Jam rencana pulang cepat wajib diisi."
              : "Perkiraan jam kedatangan wajib diisi.",
        },
        { status: 400 }
      );
    }

    let durationHours: number | null = null;
    if (requestType === "lembur") {
      if (!requestedTime || !endTime) {
        return NextResponse.json(
          { error: "Jam mulai dan jam selesai lembur wajib diisi." },
          { status: 400 }
        );
      }
      const startMin = timeToMinutes(requestedTime);
      let endMin = timeToMinutes(endTime);
      if (endMin <= startMin) {
        // Support crossing midnight overtime
        endMin += 24 * 60;
      }
      durationHours = Math.round(((endMin - startMin) / 60) * 100) / 100;
      if (durationHours <= 0 || durationHours > 16) {
        return NextResponse.json(
          { error: "Durasi lembur harus antara 0,5 hingga 16 jam." },
          { status: 400 }
        );
      }
    }

    if (requestType === "koreksi_absensi") {
      if (!requestedTime && !endTime) {
        return NextResponse.json(
          {
            error:
              "Isi minimal salah satu: Jam Masuk atau Jam Pulang yang ingin dikoreksi.",
          },
          { status: 400 }
        );
      }
    }

    if (reason.length < 5) {
      return NextResponse.json(
        { error: "Alasan pengajuan minimal 5 karakter." },
        { status: 400 }
      );
    }

    if (attachmentData && attachmentData.length > 2_800_000) {
      return NextResponse.json(
        { error: "Ukuran lampiran maksimal 2 MB." },
        { status: 400 }
      );
    }

    const totalDays = isSingleDayType
      ? 1
      : calculateInclusiveDays(startDate, endDate);

    // Validate annual leave quota if requesting Cuti Tahunan
    if (requestType === "cuti" && (subCategory === "Cuti Tahunan" || !subCategory)) {
      const remaining = user.annual_leave_quota - user.annual_leave_used;
      if (totalDays > remaining) {
        return NextResponse.json(
          {
            error: `Sisa kuota cuti tahunan Anda hanya ${Math.max(0, remaining)} hari, tidak cukup untuk pengajuan ${totalDays} hari.`,
          },
          { status: 400 }
        );
      }
    }

    await ensureDatabaseInitialized();
    const sql = getSql();

    const inserted = await sql`
      INSERT INTO hr_requests (
        user_id,
        request_type,
        sub_category,
        start_date,
        end_date,
        total_days,
        requested_time,
        end_time,
        duration_hours,
        reason,
        attachment_name,
        attachment_data
      )
      VALUES (
        ${user.id},
        ${requestType},
        ${subCategory},
        ${startDate}::date,
        ${endDate}::date,
        ${totalDays},
        ${requestedTime},
        ${endTime},
        ${durationHours},
        ${reason},
        ${attachmentName},
        ${attachmentData}
      )
      RETURNING
        *,
        TO_CHAR(start_date, 'YYYY-MM-DD') AS start_date,
        TO_CHAR(end_date, 'YYYY-MM-DD') AS end_date
    `;

    return NextResponse.json(
      {
        message: "Pengajuan berhasil dikirim dan menunggu persetujuan HRD.",
        request: inserted[0],
      },
      { status: 201 }
    );
  } catch (err) {
    console.error("POST /api/requests error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Gagal menyimpan pengajuan." },
      { status: 500 }
    );
  }
}
