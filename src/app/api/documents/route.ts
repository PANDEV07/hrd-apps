import { NextResponse } from "next/server";
import { getSessionAuth } from "@/lib/auth";
import { ensureDatabaseInitialized, getSql } from "@/lib/db";
import { notifyAllActiveUsers } from "@/lib/notifications";
import type { CompanyDocType } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const auth = await getSessionAuth();
    if (!auth) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const sql = getSql();
    const { searchParams } = new URL(request.url);
    const scope = searchParams.get("scope") || "published";
    const includeDrafts = scope === "all" && auth.role === "hrd";

    const documents = includeDrafts
      ? await sql`
          SELECT
            d.id, d.doc_code, d.doc_type, d.department, d.title, d.summary, d.content,
            d.version, TO_CHAR(d.effective_date, 'YYYY-MM-DD') AS effective_date,
            d.is_published, d.created_by, u.name AS author_name,
            d.updated_at, d.created_at
          FROM company_documents d
          LEFT JOIN users u ON u.id = d.created_by
          ORDER BY d.doc_type ASC, d.department ASC, d.doc_code ASC
        `
      : await sql`
          SELECT
            d.id, d.doc_code, d.doc_type, d.department, d.title, d.summary, d.content,
            d.version, TO_CHAR(d.effective_date, 'YYYY-MM-DD') AS effective_date,
            d.is_published, d.created_by, u.name AS author_name,
            d.updated_at, d.created_at
          FROM company_documents d
          LEFT JOIN users u ON u.id = d.created_by
          WHERE d.is_published = TRUE
          ORDER BY d.doc_type ASC, d.department ASC, d.doc_code ASC
        `;

    return NextResponse.json({ documents });
  } catch (err) {
    console.error("GET /api/documents error:", err);
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Failed to load SOP & Company Regulations.",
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
    if (auth.role !== "hrd") {
      return NextResponse.json(
        { error: "Only HR Admins can create SOP or Company Regulation documents." },
        { status: 403 }
      );
    }

    const body = await request.json();
    const docCode = String(body.doc_code || "").trim().toUpperCase().slice(0, 32);
    const docType: CompanyDocType = body.doc_type === "PP" ? "PP" : "SOP";
    const department =
      String(body.department || "All Departments").trim().slice(0, 80) ||
      "All Departments";
    const title = String(body.title || "").trim().slice(0, 180);
    const summary = String(body.summary || "").trim();
    const content = String(body.content || "").trim();
    const version = String(body.version || "v1.0").trim().slice(0, 20) || "v1.0";
    const effectiveDate =
      typeof body.effective_date === "string" &&
      /^\d{4}-\d{2}-\d{2}$/.test(body.effective_date.trim())
        ? body.effective_date.trim()
        : new Date().toISOString().slice(0, 10);
    const isPublished = body.is_published !== false;

    if (!docCode || title.length < 3 || summary.length < 5 || content.length < 10) {
      return NextResponse.json(
        {
          error:
            "Document code, title, summary, and full content are required.",
        },
        { status: 400 }
      );
    }

    await ensureDatabaseInitialized();
    const sql = getSql();

    const inserted = await sql`
      INSERT INTO company_documents (
        doc_code, doc_type, department, title, summary, content,
        version, effective_date, is_published, created_by
      )
      VALUES (
        ${docCode}, ${docType}, ${department}, ${title}, ${summary}, ${content},
        ${version}, ${effectiveDate}::date, ${isPublished}, ${auth.id}
      )
      RETURNING *, TO_CHAR(effective_date, 'YYYY-MM-DD') AS effective_date
    `;

    if (isPublished) {
      await notifyAllActiveUsers(
        {
          category: "general",
          title: `New ${docType}: ${title}`,
          message: `${docCode} (${department}, ${version}) is now available to read in SOP & Regulations.`,
          targetTab: "policies",
        },
        auth.id
      );
    }

    return NextResponse.json(
      {
        message: `${docType} document "${title}" created successfully.`,
        document: inserted[0],
      },
      { status: 201 }
    );
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to create document.";
    if (message.includes("duplicate key") || message.includes("unique")) {
      return NextResponse.json(
        { error: "Document code already exists. Use a unique code." },
        { status: 409 }
      );
    }
    console.error("POST /api/documents error:", err);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
