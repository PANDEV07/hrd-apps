import { NextResponse } from "next/server";
import { getSessionAuth } from "@/lib/auth";
import { getSql } from "@/lib/db";
import { notifyAllHrd, notifyUsers } from "@/lib/notifications";

export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await getSessionAuth();
    if (!auth) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { id } = await context.params;
    const consultationId = Number(id);
    if (!Number.isInteger(consultationId) || consultationId <= 0) {
      return NextResponse.json(
        { error: "Invalid consultation ID." },
        { status: 400 }
      );
    }

    const sql = getSql();
    const parentRows = await sql`
      SELECT
        c.id, c.user_id, c.is_anonymous, c.subject, c.message, c.hr_response,
        c.status, c.handled_by, c.handled_at, c.created_at,
        u.name AS employee_name,
        h.name AS handler_name
      FROM hr_consultations c
      JOIN users u ON u.id = c.user_id
      LEFT JOIN users h ON h.id = c.handled_by
      WHERE c.id = ${consultationId}
      LIMIT 1
    `;
    if (parentRows.length === 0) {
      return NextResponse.json(
        { error: "Consultation not found." },
        { status: 404 }
      );
    }

    const parent = parentRows[0] as {
      id: number;
      user_id: number;
      is_anonymous: boolean;
      subject: string;
      message: string;
      hr_response: string | null;
      status: string;
      handled_by: number | null;
      handled_at: string | null;
      created_at: string;
      employee_name: string;
      handler_name: string | null;
    };

    const isOwner = parent.user_id === auth.id;
    const isHrdViewer = auth.role === "hrd" && !isOwner;
    if (!isOwner && auth.role !== "hrd") {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const dbMessages = await sql`
      SELECT
        m.id, m.consultation_id, m.sender_id, m.sender_role, m.message, m.created_at,
        u.name AS raw_sender_name
      FROM hr_consultation_messages m
      LEFT JOIN users u ON u.id = m.sender_id
      WHERE m.consultation_id = ${consultationId}
      ORDER BY m.created_at ASC, m.id ASC
    `;

    const formatted = dbMessages.map((m) => {
      const role = m.sender_role as "employee" | "hrd";
      const hideIdentity = parent.is_anonymous && role === "employee" && isHrdViewer;
      return {
        id: m.id as number,
        consultation_id: m.consultation_id as number,
        sender_id: hideIdentity ? null : (m.sender_id as number | null),
        sender_role: role,
        sender_name: hideIdentity
          ? "Anonymous Employee"
          : role === "employee" && isOwner
            ? parent.is_anonymous
              ? "You (Anonymous)"
              : "You"
            : (m.raw_sender_name as string) ||
              (role === "hrd" ? "HR Admin" : "Employee"),
        message: m.message as string,
        created_at: m.created_at as string,
      };
    });

    // Backward-compatibility for older consultations created before threaded messages
    if (formatted.length === 0) {
      formatted.push({
        id: -1,
        consultation_id: parent.id,
        sender_id: parent.is_anonymous && isHrdViewer ? null : parent.user_id,
        sender_role: "employee",
        sender_name:
          parent.is_anonymous && isHrdViewer
            ? "Anonymous Employee"
            : isOwner
              ? parent.is_anonymous
                ? "You (Anonymous)"
                : "You"
              : parent.employee_name,
        message: parent.message,
        created_at: parent.created_at,
      });

      if (parent.hr_response) {
        formatted.push({
          id: -2,
          consultation_id: parent.id,
          sender_id: parent.handled_by,
          sender_role: "hrd",
          sender_name: parent.handler_name || "HR Admin",
          message: parent.hr_response,
          created_at: parent.handled_at || parent.created_at,
        });
      }
    }

    return NextResponse.json({
      consultationId: parent.id,
      status: parent.status,
      is_anonymous: parent.is_anonymous,
      messages: formatted,
    });
  } catch (err) {
    console.error("GET /api/consultations/[id]/messages error:", err);
    return NextResponse.json(
      { error: "Failed to load chat messages." },
      { status: 500 }
    );
  }
}

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await getSessionAuth();
    if (!auth) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { id } = await context.params;
    const consultationId = Number(id);
    if (!Number.isInteger(consultationId) || consultationId <= 0) {
      return NextResponse.json(
        { error: "Invalid consultation ID." },
        { status: 400 }
      );
    }

    const body = await request.json();
    const message = String(body.message || "").trim();
    if (!message) {
      return NextResponse.json(
        { error: "Message cannot be empty." },
        { status: 400 }
      );
    }
    if (message.length > 3000) {
      return NextResponse.json(
        { error: "Message is too long (max 3,000 characters)." },
        { status: 400 }
      );
    }

    const sql = getSql();
    const parentRows = await sql`
      SELECT id, user_id, is_anonymous, subject, message AS opening_message, hr_response, status, handled_by, handled_at, created_at
      FROM hr_consultations
      WHERE id = ${consultationId}
      LIMIT 1
    `;
    if (parentRows.length === 0) {
      return NextResponse.json(
        { error: "Consultation not found." },
        { status: 404 }
      );
    }

    const parent = parentRows[0] as {
      id: number;
      user_id: number;
      is_anonymous: boolean;
      subject: string;
      opening_message: string;
      hr_response: string | null;
      status: string;
      handled_by: number | null;
      handled_at: string | null;
      created_at: string;
    };

    const isOwner = parent.user_id === auth.id;
    if (!isOwner && auth.role !== "hrd") {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    if (parent.status === "closed") {
      return NextResponse.json(
        { error: "This chat has been closed and can no longer receive replies." },
        { status: 409 }
      );
    }

    // Seed legacy opening message into messages table if this thread had 0 rows yet
    const [{ total }] = await sql`
      SELECT COUNT(*)::int AS total FROM hr_consultation_messages WHERE consultation_id = ${consultationId}
    `;
    if (total === 0) {
      await sql`
        INSERT INTO hr_consultation_messages (consultation_id, sender_id, sender_role, message, created_at)
        VALUES (${consultationId}, ${parent.user_id}, 'employee', ${parent.opening_message}, ${parent.created_at}::timestamptz)
      `;
      if (parent.hr_response) {
        await sql`
          INSERT INTO hr_consultation_messages (consultation_id, sender_id, sender_role, message, created_at)
          VALUES (${consultationId}, ${parent.handled_by}, 'hrd', ${parent.hr_response}, ${parent.handled_at || parent.created_at}::timestamptz)
        `;
      }
    }

    const senderRole: "employee" | "hrd" =
      auth.role === "hrd" && !isOwner ? "hrd" : "employee";

    const inserted = await sql`
      INSERT INTO hr_consultation_messages (consultation_id, sender_id, sender_role, message)
      VALUES (${consultationId}, ${auth.id}, ${senderRole}, ${message})
      RETURNING id, consultation_id, sender_id, sender_role, message, created_at
    `;

    const senderRows = await sql`SELECT name FROM users WHERE id = ${auth.id} LIMIT 1`;
    const senderRealName = (senderRows[0]?.name as string) || (senderRole === "hrd" ? "HR Admin" : "Employee");

    if (senderRole === "hrd") {
      await sql`
        UPDATE hr_consultations
        SET
          status = CASE WHEN status = 'open' THEN 'in_review' ELSE status END,
          hr_response = ${message},
          handled_by = ${auth.id},
          handled_at = NOW(),
          updated_at = NOW()
        WHERE id = ${consultationId}
      `;

      await notifyUsers([
        {
          userId: parent.user_id,
          category: "care",
          title: `New HR Reply: ${parent.subject}`,
          message: `${senderRealName}: "${message.slice(0, 140)}"`,
          targetTab: "care",
        },
      ]);
    } else {
      await sql`
        UPDATE hr_consultations
        SET updated_at = NOW()
        WHERE id = ${consultationId}
      `;

      const displaySender = parent.is_anonymous
        ? "Anonymous Employee"
        : senderRealName;
      await notifyAllHrd(
        {
          category: "care",
          title: `New Reply: ${parent.subject}`,
          message: `${displaySender}: "${message.slice(0, 140)}"`,
          targetTab: "hrd",
          targetSubTab: "consultations",
        },
        auth.id
      );
    }

    return NextResponse.json(
      {
        message: {
          ...inserted[0],
          sender_name:
            senderRole === "employee"
              ? parent.is_anonymous
                ? "You (Anonymous)"
                : "You"
              : senderRealName,
        },
      },
      { status: 201 }
    );
  } catch (err) {
    console.error("POST /api/consultations/[id]/messages error:", err);
    return NextResponse.json(
      { error: "Failed to send message." },
      { status: 500 }
    );
  }
}
