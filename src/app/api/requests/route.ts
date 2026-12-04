import { NextResponse } from "next/server";
import { getCurrentUser, getSessionAuth } from "@/lib/auth";
import { ensureDatabaseInitialized, getSql } from "@/lib/db";
import { calculateInclusiveDays, timeToMinutes } from "@/lib/time";
import {
  notifyAllHrd,
  notifySupervisors,
  notifyUsers,
} from "@/lib/notifications";
import { REQUEST_TYPE_LABELS, type RequestType } from "@/lib/types";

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
    const user = await getSessionAuth();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const sql = getSql();
    const { searchParams } = new URL(request.url);
    const scope = searchParams.get("scope") || "mine";
    const typeFilter = searchParams.get("type");
    const statusFilter = searchParams.get("status");

    const isAll = scope === "all" && user.role === "hrd";
    const isTeam = scope === "team";

    const rows = isAll
      ? await sql`
          SELECT
            r.id, r.user_id, r.request_type, r.sub_category,
            TO_CHAR(r.start_date, 'YYYY-MM-DD') AS start_date,
            TO_CHAR(r.end_date, 'YYYY-MM-DD') AS end_date,
            r.total_days, r.requested_time, r.end_time, r.duration_hours,
            r.reason, r.attachment_name,
            NULL::text AS attachment_data,
            (r.attachment_data IS NOT NULL) AS has_attachment,
            r.status, r.manager_status, r.manager_reviewed_by, r.manager_reviewed_at, r.manager_note,
            r.reviewed_by, r.reviewed_at, r.review_note, r.created_at,
            u.name AS employee_name,
            u.employee_code,
            u.department,
            u.position,
            u.manager_id,
            mgr.name AS manager_name,
            mrev.name AS manager_reviewer_name,
            rev.name AS reviewer_name
          FROM hr_requests r
          JOIN users u ON u.id = r.user_id
          LEFT JOIN users mgr ON mgr.id = u.manager_id
          LEFT JOIN users mrev ON mrev.id = r.manager_reviewed_by
          LEFT JOIN users rev ON rev.id = r.reviewed_by
          ORDER BY
            CASE
              WHEN r.status = 'pending_hr' THEN 0
              WHEN r.status IN ('pending_manager', 'pending') THEN 1
              ELSE 2
            END,
            r.created_at DESC
          LIMIT 250
        `
      : isTeam
        ? await sql`
            SELECT
              r.id, r.user_id, r.request_type, r.sub_category,
              TO_CHAR(r.start_date, 'YYYY-MM-DD') AS start_date,
              TO_CHAR(r.end_date, 'YYYY-MM-DD') AS end_date,
              r.total_days, r.requested_time, r.end_time, r.duration_hours,
              r.reason, r.attachment_name,
              NULL::text AS attachment_data,
              (r.attachment_data IS NOT NULL) AS has_attachment,
              r.status, r.manager_status, r.manager_reviewed_by, r.manager_reviewed_at, r.manager_note,
              r.reviewed_by, r.reviewed_at, r.review_note, r.created_at,
              u.name AS employee_name,
              u.employee_code,
              u.department,
              u.position,
              u.manager_id,
              mgr.name AS manager_name,
              mrev.name AS manager_reviewer_name,
              rev.name AS reviewer_name
            FROM hr_requests r
            JOIN users u ON u.id = r.user_id
            LEFT JOIN users mgr ON mgr.id = u.manager_id
            LEFT JOIN users mrev ON mrev.id = r.manager_reviewed_by
            LEFT JOIN users rev ON rev.id = r.reviewed_by
            WHERE u.manager_id = ${user.id} OR mgr.manager_id = ${user.id}
            ORDER BY
              CASE
                WHEN r.status IN ('pending_manager', 'pending') THEN 0
                WHEN r.status = 'pending_hr' THEN 1
                ELSE 2
              END,
              r.created_at DESC
            LIMIT 200
          `
        : await sql`
            SELECT
              r.id, r.user_id, r.request_type, r.sub_category,
              TO_CHAR(r.start_date, 'YYYY-MM-DD') AS start_date,
              TO_CHAR(r.end_date, 'YYYY-MM-DD') AS end_date,
              r.total_days, r.requested_time, r.end_time, r.duration_hours,
              r.reason, r.attachment_name,
              NULL::text AS attachment_data,
              (r.attachment_data IS NOT NULL) AS has_attachment,
              r.status, r.manager_status, r.manager_reviewed_by, r.manager_reviewed_at, r.manager_note,
              r.reviewed_by, r.reviewed_at, r.review_note, r.created_at,
              u.name AS employee_name,
              u.employee_code,
              u.department,
              u.position,
              u.manager_id,
              mgr.name AS manager_name,
              mrev.name AS manager_reviewer_name,
              rev.name AS reviewer_name
            FROM hr_requests r
            JOIN users u ON u.id = r.user_id
            LEFT JOIN users mgr ON mgr.id = u.manager_id
            LEFT JOIN users mrev ON mrev.id = r.manager_reviewed_by
            LEFT JOIN users rev ON rev.id = r.reviewed_by
            WHERE r.user_id = ${user.id}
            ORDER BY r.created_at DESC
            LIMIT 150
          `;

    const filtered = rows.filter((item) => {
      if (typeFilter && typeFilter !== "all" && item.request_type !== typeFilter) {
        return false;
      }
      if (statusFilter && statusFilter !== "all") {
        if (statusFilter === "pending_all") {
          return (
            item.status === "pending" ||
            item.status === "pending_manager" ||
            item.status === "pending_hr"
          );
        }
        if (item.status !== statusFilter) return false;
      }
      return true;
    });

    return NextResponse.json({ requests: filtered });
  } catch (err) {
    console.error("GET /api/requests error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load requests." },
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
        { error: "Invalid request type." },
        { status: 400 }
      );
    }

    if (!/^\d{4}-\d{2}-\d{2}$/.test(startDate)) {
      return NextResponse.json(
        { error: "Please provide a valid date." },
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
        { error: "End date must be on or after the start date." },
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
              ? "Planned early departure time is required."
              : "Estimated arrival time is required.",
        },
        { status: 400 }
      );
    }

    let durationHours: number | null = null;
    if (requestType === "lembur") {
      if (!requestedTime || !endTime) {
        return NextResponse.json(
          { error: "Overtime start time and end time are required." },
          { status: 400 }
        );
      }
      const startMin = timeToMinutes(requestedTime);
      let endMin = timeToMinutes(endTime);
      if (endMin <= startMin) {
        endMin += 24 * 60;
      }
      durationHours = Math.round(((endMin - startMin) / 60) * 100) / 100;
      if (durationHours <= 0 || durationHours > 16) {
        return NextResponse.json(
          { error: "Overtime duration must be between 0.5 and 16 hours." },
          { status: 400 }
        );
      }
    }

    if (requestType === "koreksi_absensi") {
      if (!requestedTime && !endTime) {
        return NextResponse.json(
          {
            error:
              "Please fill in at least one time: Clock-In or Clock-Out to correct.",
          },
          { status: 400 }
        );
      }
    }

    if (reason.length < 5) {
      return NextResponse.json(
        { error: "Reason must be at least 5 characters." },
        { status: 400 }
      );
    }

    if (attachmentData && attachmentData.length > 14_000_000) {
      return NextResponse.json(
        { error: "Attachment size must not exceed 10 MB." },
        { status: 400 }
      );
    }

    const totalDays = isSingleDayType
      ? 1
      : calculateInclusiveDays(startDate, endDate);

    const isAnnualLeave =
      subCategory === "Annual Leave" ||
      subCategory === "Cuti Tahunan" ||
      !subCategory;

    if (requestType === "cuti" && isAnnualLeave) {
      const remaining = user.annual_leave_quota - user.annual_leave_used;
      if (totalDays > remaining) {
        return NextResponse.json(
          {
            error: `Your remaining annual leave balance is only ${Math.max(0, remaining)} day(s), which is insufficient for a ${totalDays}-day request.`,
          },
          { status: 400 }
        );
      }
    }

    await ensureDatabaseInitialized();
    const sql = getSql();

    // Determine 2-stage workflow: Staff -> Direct Manager (Step 1) -> HR Admin (Step 2)
    let needsManagerStep = false;
    let managerName: string | null = null;
    if (user.manager_id) {
      const mgrRows = await sql`
        SELECT id, name, role, is_active FROM users WHERE id = ${user.manager_id} LIMIT 1
      `;
      const mgr = mgrRows[0] as
        | { id: number; name: string; role: string; is_active: boolean }
        | undefined;
      if (mgr && mgr.is_active && mgr.role !== "hrd") {
        needsManagerStep = true;
        managerName = mgr.name;
      }
    }

    const initialStatus = needsManagerStep ? "pending_manager" : "pending_hr";
    const initialManagerStatus = needsManagerStep ? "pending" : "skipped";

    const inserted = await sql`
      INSERT INTO hr_requests (
        user_id, request_type, sub_category, start_date, end_date,
        total_days, requested_time, end_time, duration_hours,
        reason, attachment_name, attachment_data, status, manager_status
      )
      VALUES (
        ${user.id}, ${requestType}, ${subCategory}, ${startDate}::date, ${endDate}::date,
        ${totalDays}, ${requestedTime}, ${endTime}, ${durationHours},
        ${reason}, ${attachmentName}, ${attachmentData}, ${initialStatus}, ${initialManagerStatus}
      )
      RETURNING
        *,
        TO_CHAR(start_date, 'YYYY-MM-DD') AS start_date,
        TO_CHAR(end_date, 'YYYY-MM-DD') AS end_date
    `;

    const typeLabel = REQUEST_TYPE_LABELS[requestType] || requestType;
    const dateRangeLabel =
      endDate !== startDate ? `${startDate} – ${endDate}` : startDate;

    await Promise.all([
      notifyUsers([
        {
          userId: user.id,
          category: "request",
          title: `${typeLabel} Submitted`,
          message: needsManagerStep
            ? `Your ${typeLabel} (${dateRangeLabel}) was sent and awaits Step 1 approval from ${managerName}.`
            : `Your ${typeLabel} (${dateRangeLabel}) was sent directly to HR Admin for final approval.`,
          targetTab: "leave",
        },
      ]),
      needsManagerStep
        ? notifySupervisors(user.id, {
            category: "request",
            title: `Step 1 Approval: ${user.name}`,
            message: `${user.name} submitted a ${typeLabel} (${dateRangeLabel}) awaiting your Step 1 approval.`,
            targetTab: "org",
            targetSubTab: "requests",
          })
        : notifyAllHrd(
            {
              category: "request",
              title: `HR Approval Needed: ${user.name}`,
              message: `${user.name} submitted a ${typeLabel} (${dateRangeLabel}) ready for HR final approval.`,
              targetTab: "hrd",
              targetSubTab: "approvals",
            },
            user.id
          ),
    ]);

    return NextResponse.json(
      {
        message: needsManagerStep
          ? `Request submitted! Step 1/2: Awaiting approval from ${managerName}, followed by HR final approval.`
          : "Request submitted! Awaiting HR Admin final approval.",
        request: inserted[0],
      },
      { status: 201 }
    );
  } catch (err) {
    console.error("POST /api/requests error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to submit request." },
      { status: 500 }
    );
  }
}
