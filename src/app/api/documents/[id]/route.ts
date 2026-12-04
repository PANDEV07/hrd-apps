import { NextResponse } from "next/server";
import { getSessionAuth } from "@/lib/auth";
import { getSql } from "@/lib/db";
import type { CompanyDocType } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await getSessionAuth();
    if (!auth) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (auth.role !== "hrd") {
      return NextResponse.json(
        { error: "Only HR Admins can edit SOP or Company Regulation documents." },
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
      SELECT * FROM company_documents WHERE id = ${docId} LIMIT 1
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

    const updated = await sql`
      UPDATE company_documents
      SET
        doc_code = ${docCode},
        doc_type = ${docType},
        department = ${department},
        title = ${title},
        summary = ${summary},
        content = ${content},
        version = ${version},
        effective_date = ${effectiveDate}::date,
        is_published = ${isPublished},
        updated_at = NOW()
      WHERE id = ${docId}
      RETURNING *, TO_CHAR(effective_date, 'YYYY-MM-DD') AS effective_date
    `;

    return NextResponse.json({
      message: "Document updated successfully.",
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
    const auth = await getSessionAuth();
    if (!auth) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (auth.role !== "hrd") {
      return NextResponse.json(
        { error: "Only HR Admins can delete documents." },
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
