import { NextResponse } from "next/server";
import { getSessionAuth } from "@/lib/auth";
import { getSql } from "@/lib/db";
import { notifyAllHrd, notifyUsers } from "@/lib/notifications";
import {
  CONSULTATION_STATUS_LABELS,
  type ConsultationStatus,
} from "@/lib/types";

export const dynamic = "force-dynamic";

const ALLOWED_STATUSES: ConsultationStatus[] = [
  "open",
  "scheduled",
  "in_review",
  "resolved",
  "closed",
];

export async function PATCH(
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
    const sql = getSql();

    const rows = await sql`
      SELECT id, user_id, entry_type, subject, status
      FROM hr_consultations
      WHERE id = ${consultationId}
      LIMIT 1
    `;
    if (rows.length === 0) {
      return NextResponse.json(
        { error: "Consultation record not found." },
        { status: 404 }
      );
    }
    const existing = rows[0] as {
      id: number;
      user_id: number;
      entry_type: string;
      subject: string;
      status: string;
    };

    // Employee or HR closing the conversation
    if (body.action === "close") {
      if (existing.user_id !== auth.id && auth.role !== "hrd") {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 });
      }
      await sql`
        UPDATE hr_consultations
        SET status = 'closed', updated_at = NOW()
        WHERE id = ${consultationId}
      `;
      if (auth.role === "hrd" && existing.user_id !== auth.id) {
        await notifyUsers([
          {
            userId: existing.user_id,
            category: "care",
            title: `Chat Closed: ${existing.subject}`,
            message: "HR Admin has closed this HR Care conversation.",
            targetTab: "care",
          },
        ]);
      } else {
        await notifyAllHrd(
          {
            category: "care",
            title: `Chat Closed: ${existing.subject}`,
            message: "The employee has closed this HR Care conversation.",
            targetTab: "hrd",
            targetSubTab: "consultations",
          },
          auth.id
        );
      }
      return NextResponse.json({
        message: "Chat conversation closed.",
      });
    }

    // Only HR Admin can respond, schedule, or change status
    if (auth.role !== "hrd") {
      return NextResponse.json(
        { error: "Only HR Admins can respond to consultations." },
        { status: 403 }
      );
    }

    const nextStatus = body.status as ConsultationStatus;
    if (!ALLOWED_STATUSES.includes(nextStatus)) {
      return NextResponse.json(
        { error: "Invalid consultation status." },
        { status: 400 }
      );
    }

    const hrResponse =
      typeof body.hr_response === "string"
        ? body.hr_response.trim().slice(0, 2000) || null
        : null;
    const scheduledDate =
      typeof body.scheduled_date === "string" &&
      /^\d{4}-\d{2}-\d{2}$/.test(body.scheduled_date.trim())
        ? body.scheduled_date.trim()
        : null;
    const scheduledTime =
      typeof body.scheduled_time === "string" && body.scheduled_time.trim()
        ? body.scheduled_time.trim().slice(0, 10)
        : null;
    const meetingLinkOrRoom =
      typeof body.meeting_link_or_room === "string" &&
      body.meeting_link_or_room.trim()
        ? body.meeting_link_or_room.trim().slice(0, 255)
        : null;

    await sql`
      UPDATE hr_consultations
      SET
        status = ${nextStatus},
        hr_response = ${hrResponse},
        scheduled_date = ${scheduledDate}::date,
        scheduled_time = ${scheduledTime},
        meeting_link_or_room = ${meetingLinkOrRoom},
        handled_by = ${auth.id},
        handled_at = NOW(),
        updated_at = NOW()
      WHERE id = ${consultationId}
    `;

    const statusLabel = CONSULTATION_STATUS_LABELS[nextStatus] || nextStatus;
    await notifyUsers([
      {
        userId: existing.user_id,
        category: "care",
        title:
          nextStatus === "scheduled"
            ? "HR Appointment Confirmed"
            : `HR Responded (${statusLabel})`,
        message:
          nextStatus === "scheduled" && scheduledDate
            ? `Your consultation "${existing.subject}" is scheduled for ${scheduledDate}${scheduledTime ? ` at ${scheduledTime} WITA` : ""}.`
            : `HR updated "${existing.subject}" to ${statusLabel}${hrResponse ? `: "${hrResponse.slice(0, 120)}"` : "."}`,
        targetTab: "care",
      },
    ]);

    return NextResponse.json({
      message:
        nextStatus === "scheduled"
          ? "HR consultation appointment confirmed & scheduled!"
          : "HR response saved successfully.",
    });
  } catch (err) {
    console.error("PATCH /api/consultations/[id] error:", err);
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Failed to update consultation.",
      },
      { status: 500 }
    );
  }
}
