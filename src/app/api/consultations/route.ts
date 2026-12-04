import { NextResponse } from "next/server";
import { getSessionAuth } from "@/lib/auth";
import { ensureDatabaseInitialized, getSql } from "@/lib/db";
import { notifyAllHrd, notifyUsers } from "@/lib/notifications";
import {
  CONSULTATION_MODE_LABELS,
  type ConsultationEntryType,
  type ConsultationMode,
  type MeetingChannel,
} from "@/lib/types";

export const dynamic = "force-dynamic";

const ALLOWED_ENTRY_TYPES: ConsultationEntryType[] = ["appointment", "feedback"];
const ALLOWED_MODES: ConsultationMode[] = [
  "curhat",
  "administrative",
  "workplace_issue",
  "career",
  "other",
];
const ALLOWED_CHANNELS: MeetingChannel[] = [
  "in_person",
  "online_call",
  "online_chat",
];

export async function GET(request: Request) {
  try {
    const auth = await getSessionAuth();
    if (!auth) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const sql = getSql();
    const { searchParams } = new URL(request.url);
    const scope = searchParams.get("scope") || "mine";
    const entryTypeFilter = searchParams.get("entry_type");
    const statusFilter = searchParams.get("status");

    const isAll = scope === "all" && auth.role === "hrd";

    const rawRows = isAll
      ? await sql`
          SELECT
            c.id,
            CASE WHEN c.is_anonymous THEN NULL ELSE c.user_id END AS user_id,
            CASE WHEN c.is_anonymous THEN 'Anonymous Employee' ELSE u.name END AS employee_name,
            CASE WHEN c.is_anonymous THEN 'ANON' ELSE u.employee_code END AS employee_code,
            CASE WHEN c.is_anonymous THEN 'Confidential' ELSE u.department END AS department,
            CASE WHEN c.is_anonymous THEN 'Identity Hidden' ELSE u.position END AS position,
            c.entry_type,
            c.mode,
            c.is_anonymous,
            c.subject,
            c.message,
            TO_CHAR(c.preferred_date, 'YYYY-MM-DD') AS preferred_date,
            c.preferred_time,
            c.meeting_channel,
            c.status,
            c.hr_response,
            TO_CHAR(c.scheduled_date, 'YYYY-MM-DD') AS scheduled_date,
            c.scheduled_time,
            c.meeting_link_or_room,
            c.handled_by,
            h.name AS handler_name,
            c.handled_at,
            GREATEST(1, (SELECT COUNT(*)::int FROM hr_consultation_messages m WHERE m.consultation_id = c.id)) AS message_count,
            c.created_at,
            c.updated_at
          FROM hr_consultations c
          JOIN users u ON u.id = c.user_id
          LEFT JOIN users h ON h.id = c.handled_by
          ORDER BY
            CASE
              WHEN c.status = 'open' THEN 0
              WHEN c.status = 'in_review' THEN 1
              WHEN c.status = 'scheduled' THEN 2
              ELSE 3
            END,
            c.updated_at DESC
          LIMIT 200
        `
      : await sql`
          SELECT
            c.id,
            c.user_id,
            u.name AS employee_name,
            u.employee_code,
            u.department,
            u.position,
            c.entry_type,
            c.mode,
            c.is_anonymous,
            c.subject,
            c.message,
            TO_CHAR(c.preferred_date, 'YYYY-MM-DD') AS preferred_date,
            c.preferred_time,
            c.meeting_channel,
            c.status,
            c.hr_response,
            TO_CHAR(c.scheduled_date, 'YYYY-MM-DD') AS scheduled_date,
            c.scheduled_time,
            c.meeting_link_or_room,
            c.handled_by,
            h.name AS handler_name,
            c.handled_at,
            GREATEST(1, (SELECT COUNT(*)::int FROM hr_consultation_messages m WHERE m.consultation_id = c.id)) AS message_count,
            c.created_at,
            c.updated_at
          FROM hr_consultations c
          JOIN users u ON u.id = c.user_id
          LEFT JOIN users h ON h.id = c.handled_by
          WHERE c.user_id = ${auth.id}
          ORDER BY c.updated_at DESC
          LIMIT 100
        `;

    const consultations = rawRows.filter((row) => {
      if (
        entryTypeFilter &&
        entryTypeFilter !== "all" &&
        row.entry_type !== entryTypeFilter
      ) {
        return false;
      }
      if (statusFilter && statusFilter !== "all" && row.status !== statusFilter) {
        return false;
      }
      return true;
    });

    return NextResponse.json({ consultations });
  } catch (err) {
    console.error("GET /api/consultations error:", err);
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Failed to load HR consultations.",
      },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const auth = await getSessionAuth();
    if (!auth) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await request.json();
    const entryType = body.entry_type as ConsultationEntryType;
    const mode = body.mode as ConsultationMode;
    const isAnonymous = Boolean(body.is_anonymous);
    const subject = String(body.subject || "").trim().slice(0, 160);
    const message = String(body.message || "").trim();

    const preferredDate =
      entryType === "appointment" &&
      typeof body.preferred_date === "string" &&
      /^\d{4}-\d{2}-\d{2}$/.test(body.preferred_date.trim())
        ? body.preferred_date.trim()
        : null;
    const preferredTime =
      entryType === "appointment" &&
      typeof body.preferred_time === "string" &&
      body.preferred_time.trim()
        ? body.preferred_time.trim().slice(0, 10)
        : null;
    const rawChannel =
      entryType === "appointment"
        ? (String(body.meeting_channel || "in_person") as MeetingChannel)
        : null;
    const meetingChannel: MeetingChannel | null =
      rawChannel && ALLOWED_CHANNELS.includes(rawChannel)
        ? rawChannel
        : entryType === "appointment"
          ? "in_person"
          : null;

    if (!ALLOWED_ENTRY_TYPES.includes(entryType)) {
      return NextResponse.json(
        { error: "Invalid consultation type." },
        { status: 400 }
      );
    }

    if (!ALLOWED_MODES.includes(mode)) {
      return NextResponse.json(
        { error: "Please select a valid topic mode." },
        { status: 400 }
      );
    }

    if (subject.length < 3) {
      return NextResponse.json(
        { error: "Subject must be at least 3 characters." },
        { status: 400 }
      );
    }

    if (message.length < 8) {
      return NextResponse.json(
        { error: "Please write at least 8 characters in your message." },
        { status: 400 }
      );
    }

    if (entryType === "appointment" && (!preferredDate || !preferredTime)) {
      return NextResponse.json(
        { error: "Preferred date and time are required to book an HR consultation." },
        { status: 400 }
      );
    }

    await ensureDatabaseInitialized();
    const sql = getSql();

    const inserted = await sql`
      INSERT INTO hr_consultations (
        user_id, entry_type, mode, is_anonymous, subject, message,
        preferred_date, preferred_time, meeting_channel, status
      )
      VALUES (
        ${auth.id}, ${entryType}, ${mode}, ${isAnonymous}, ${subject}, ${message},
        ${preferredDate}::date, ${preferredTime}, ${meetingChannel}, 'open'
      )
      RETURNING
        *,
        TO_CHAR(preferred_date, 'YYYY-MM-DD') AS preferred_date,
        TO_CHAR(scheduled_date, 'YYYY-MM-DD') AS scheduled_date
    `;

    const createdId = (inserted[0] as { id: number }).id;
    await sql`
      INSERT INTO hr_consultation_messages (consultation_id, sender_id, sender_role, message)
      VALUES (${createdId}, ${auth.id}, 'employee', ${message})
    `;

    let senderDisplay = "Anonymous Employee";
    if (!isAnonymous) {
      const senderRows = await sql`SELECT name FROM users WHERE id = ${auth.id} LIMIT 1`;
      senderDisplay = (senderRows[0]?.name as string) || "Employee";
    }
    const modeLabel = CONSULTATION_MODE_LABELS[mode] || mode;
    const typeLabel =
      entryType === "appointment" ? "HR Consultation Appointment" : "Safe Talk & Feedback";

    await Promise.all([
      notifyUsers([
        {
          userId: auth.id,
          category: "care",
          title: `${typeLabel} Sent`,
          message: `"${subject}" (${modeLabel}) was delivered to HR${isAnonymous ? " anonymously" : ""}.`,
          targetTab: "care",
        },
      ]),
      notifyAllHrd(
        {
          category: "care",
          title: `New ${typeLabel}`,
          message: `${senderDisplay} submitted "${subject}" (${modeLabel}).`,
          targetTab: "hrd",
          targetSubTab: "consultations",
        },
        auth.id
      ),
    ]);

    return NextResponse.json(
      {
        message:
          entryType === "appointment"
            ? isAnonymous
              ? "Anonymous HR consultation appointment requested! HR will confirm your private session here."
              : "HR consultation appointment requested! HR will confirm your schedule shortly."
            : isAnonymous
              ? "Your anonymous message has been delivered safely to HR. Your identity is completely hidden."
              : "Your feedback / message has been sent to HR. Thank you for sharing openly.",
        consultation: inserted[0],
      },
      { status: 201 }
    );
  } catch (err) {
    console.error("POST /api/consultations error:", err);
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Failed to submit HR consultation.",
      },
      { status: 500 }
    );
  }
}
