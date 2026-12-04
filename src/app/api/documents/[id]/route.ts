import { NextResponse } from "next/server";
import { getCurrentUser, getSessionAuth } from "@/lib/auth";
import { getSql } from "@/lib/db";
import type { CompanyDocType } from "@/lib/types";

export const dynamic = "force-dynamic";

function isHrdManager(role: string, position: string | null | undefined): boolean {
  return role === "hrd" && String(position || "").toLowerCase().includes("manager");
}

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
    const docId = Number(id);
    if (!Number.isInteger(docId) || docId <= 0) {
      return NextResponse.json({ error: "Invalid document ID." }, { status: 400 });
    }

    const sql = getSql();
    const rows = await sql`
      SELECT id, attachment_name, attachment_data, is_published
      FROM company_documents
      WHERE id = ${docId}
      LIMIT 1
    `;
    if (rows.length === 0) {
      return NextResponse.json({ error: "Document not found." }, { status: 404 });
    }
    const doc = rows[0] as {
      id: number;
      attachment_name: string | null;
      attachment_data: string | null;
      is_published: boolean;
    };
    if (!doc.is_published && auth.role !== "hrd") {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    return NextResponse.json({
      id: doc.id,
      attachment_name: doc.attachment_name,
      attachment_data: doc.attachment_data,
    });
  } catch (err) {
    console.error("GET /api/documents/[id] error:", err);
    return NextResponse.json(
      { error: "Failed to load document file." },
      { status: 500 }
    );
  }
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (!isHrdManager(user.role, user.position)) {
      return NextResponse.json(
        { error: "Only the HRD Manager can edit SOP or Company Regulation documents." },
        { status: 403 }
      );
    }

    const { id } = await context.params;
    const docId = Number(id);
    if (!Number.isInteger(docId) || docId <= 0) {
      return NextResponse.json({ error: "Invalid document ID." }, { status: 400 });
    }

    const body = await request.json();
    const sql = getSql();

    const rows = await sql`
      SELECT
        id, doc_code, doc_type, department, title, summary, content,
        attachment_name, attachment_data, version,
        TO_CHAR(effective_date, 'YYYY-MM-DD') AS effective_date,
        is_published
      FROM company_documents
      WHERE id = ${docId}
      LIMIT 1
    `;
    if (rows.length === 0) {
      return NextResponse.json({ error: "Document not found." }, { status: 404 });
    }
    const existing = rows[0] as {
      doc_code: string;
      doc_type: CompanyDocType;
      department: string;
      title: string;
      summary: string;
      content: string;
      attachment_name: string | null;
      attachment_data: string | null;
      version: string;
      effective_date: string;
      is_published: boolean;
    };

    const docCode =
      typeof body.doc_code === "string" && body.doc_code.trim()
        ? body.doc_code.trim().toUpperCase().slice(0, 32)
        : existing.doc_code;
    const docType: CompanyDocType =
      body.doc_type === "PP" || body.doc_type === "SOP"
        ? body.doc_type
        : existing.doc_type;
    const department =
      typeof body.department === "string" && body.department.trim()
        ? body.department.trim().slice(0, 80)
        : existing.department;
    const title =
      typeof body.title === "string" && body.title.trim()
        ? body.title.trim().slice(0, 180)
        : existing.title;
    const summary =
      typeof body.summary === "string" && body.summary.trim()
        ? body.summary.trim()
        : existing.summary;
    const content =
      typeof body.content === "string" && body.content.trim()
        ? body.content.trim()
        : existing.content;
    const version =
      typeof body.version === "string" && body.version.trim()
        ? body.version.trim().slice(0, 20)
        : existing.version;
    const effectiveDate =
      typeof body.effective_date === "string" &&
      /^\d{4}-\d{2}-\d{2}$/.test(body.effective_date.trim())
        ? body.effective_date.trim()
        : existing.effective_date;
    const isPublished =
      typeof body.is_published === "boolean"
        ? body.is_published
        : existing.is_published;

    // Handle optional file attachment update or explicit removal
    let attachmentName = existing.attachment_name;
    let attachmentData = existing.attachment_data;
    if (body.remove_attachment === true) {
      attachmentName = null;
      attachmentData = null;
    } else if (
      typeof body.attachment_data === "string" &&
      body.attachment_data.startsWith("data:")
    ) {
      if (body.attachment_data.length > 14_000_000) {
        return NextResponse.json(
          { error: "Attachment size must not exceed 10 MB." },
          { status: 400 }
        );
      }
      attachmentName =
        typeof body.attachment_name === "string" && body.attachment_name.trim()
          ? body.attachment_name.trim().slice(0, 200)
          : "document";
      attachmentData = body.attachment_data;
    }

    const updated = await sql`
      UPDATE company_documents
      SET
        doc_code = ${docCode},
        doc_type = ${docType},
        department = ${department},
        title = ${title},
        summary = ${summary},
        content = ${content},
        attachment_name = ${attachmentName},
        attachment_data = ${attachmentData},
        version = ${version},
        effective_date = ${effectiveDate}::date,
        is_published = ${isPublished},
        updated_at = NOW()
      WHERE id = ${docId}
      RETURNING
        id, doc_code, doc_type, department, title, summary, content,
        attachment_name, NULL::text AS attachment_data,
        (attachment_data IS NOT NULL) AS has_attachment,
        version, TO_CHAR(effective_date, 'YYYY-MM-DD') AS effective_date,
        is_published, created_by, updated_at, created_at
    `;

    return NextResponse.json({
      message: "SOP / Regulation updated successfully.",
      document: updated[0],
    });
  } catch (err) {
    console.error("PATCH /api/documents/[id] error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to update document." },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (!isHrdManager(user.role, user.position)) {
      return NextResponse.json(
        { error: "Only the HRD Manager can delete SOP or Company Regulation documents." },
        { status: 403 }
      );
    }

    const { id } = await context.params;
    const docId = Number(id);
    if (!Number.isInteger(docId) || docId <= 0) {
      return NextResponse.json({ error: "Invalid document ID." }, { status: 400 });
    }

    const sql = getSql();
    await sql`DELETE FROM company_documents WHERE id = ${docId}`;
    return NextResponse.json({ message: "Document deleted successfully." });
  } catch (err) {
    console.error("DELETE /api/documents/[id] error:", err);
    return NextResponse.json(
      { error: "Failed to delete document." },
      { status: 500 }
    );
  }
}
