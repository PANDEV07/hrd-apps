import { NextResponse } from "next/server";
import { getSessionAuth } from "@/lib/auth";
import { ensureDatabaseInitialized, getSql } from "@/lib/db";
import { getJakartaDateString } from "@/lib/time";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const auth = await getSessionAuth();
    if (!auth) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    await ensureDatabaseInitialized();
    const sql = getSql();
    const { searchParams } = new URL(request.url);
    const defaultYear = Number(getJakartaDateString().slice(0, 4)) || 2026;
    const requestedYear = Number(searchParams.get("year") || defaultYear);
    const year =
      Number.isInteger(requestedYear) && requestedYear >= 2020 && requestedYear <= 2040
        ? requestedYear
        : defaultYear;

    const [holidays, yearRows] = await Promise.all([
      sql`
        SELECT
          id,
          TO_CHAR(holiday_date, 'YYYY-MM-DD') AS holiday_date,
          year,
          name,
          religion,
          is_religious,
          note
        FROM public_holidays
        WHERE year = ${year}
        ORDER BY holiday_date ASC, name ASC
      `,
      sql`
        SELECT DISTINCT year
        FROM public_holidays
        ORDER BY year ASC
      `,
    ]);

    const availableYears = yearRows.map((r) => r.year as number);
    if (!availableYears.includes(year)) {
      availableYears.push(year);
      availableYears.sort((a, b) => a - b);
    }

    return NextResponse.json({
      year,
      holidays,
      availableYears,
    });
  } catch (err) {
    console.error("GET /api/holidays error:", err);
    return NextResponse.json(
      { error: "Failed to load public holidays." },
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
        { error: "Only HR Admins can add public holidays." },
        { status: 403 }
      );
    }

    const body = await request.json();
    const holidayDate = String(body.holiday_date || "").trim();
    const name = String(body.name || "").trim().slice(0, 160);
    const religion =
      String(body.religion || "National").trim().slice(0, 40) || "National";
    const isReligious = body.is_religious !== false && religion !== "National";
    const note =
      typeof body.note === "string" && body.note.trim()
        ? body.note.trim().slice(0, 300)
        : null;

    if (!/^\d{4}-\d{2}-\d{2}$/.test(holidayDate) || name.length < 3) {
      return NextResponse.json(
        { error: "Valid date (YYYY-MM-DD) and holiday name are required." },
        { status: 400 }
      );
    }

    const year = Number(holidayDate.slice(0, 4));
    await ensureDatabaseInitialized();
    const sql = getSql();

    const inserted = await sql`
      INSERT INTO public_holidays (holiday_date, year, name, religion, is_religious, note)
      VALUES (${holidayDate}::date, ${year}, ${name}, ${religion}, ${isReligious}, ${note})
      ON CONFLICT (holiday_date, name) DO UPDATE SET
        religion = EXCLUDED.religion,
        is_religious = EXCLUDED.is_religious,
        note = EXCLUDED.note
      RETURNING id, TO_CHAR(holiday_date, 'YYYY-MM-DD') AS holiday_date, year, name, religion, is_religious, note
    `;

    return NextResponse.json(
      {
        message: `Public holiday "${name}" (${holidayDate}) saved.`,
        holiday: inserted[0],
      },
      { status: 201 }
    );
  } catch (err) {
    console.error("POST /api/holidays error:", err);
    return NextResponse.json(
      { error: "Failed to save public holiday." },
      { status: 500 }
    );
  }
}

export async function DELETE(request: Request) {
  try {
    const auth = await getSessionAuth();
    if (!auth) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (auth.role !== "hrd") {
      return NextResponse.json(
        { error: "Only HR Admins can delete public holidays." },
        { status: 403 }
      );
    }

    const { searchParams } = new URL(request.url);
    const id = Number(searchParams.get("id"));
    if (!Number.isInteger(id) || id <= 0) {
      return NextResponse.json({ error: "Invalid holiday ID." }, { status: 400 });
    }

    await ensureDatabaseInitialized();
    const sql = getSql();
    await sql`DELETE FROM public_holidays WHERE id = ${id}`;
    return NextResponse.json({ message: "Holiday removed." });
  } catch (err) {
    console.error("DELETE /api/holidays error:", err);
    return NextResponse.json(
      { error: "Failed to remove holiday." },
      { status: 500 }
    );
  }
}
