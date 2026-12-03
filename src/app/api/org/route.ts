import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { ensureDatabaseInitialized, getSql } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    await ensureDatabaseInitialized();
    const sql = getSql();

    const members = await sql`
      SELECT
        u.id,
        u.employee_code,
        u.name,
        u.email,
        u.role,
        u.department,
        u.position,
        u.manager_id,
        m.name AS manager_name,
        u.is_active
      FROM users u
      LEFT JOIN users m ON m.id = u.manager_id
      WHERE u.is_active = TRUE
      ORDER BY u.manager_id NULLS FIRST, u.department ASC, u.name ASC
    `;

    return NextResponse.json({ members });
  } catch (err) {
    console.error("GET /api/org error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load organization structure." },
      { status: 500 }
    );
  }
}

export async function PATCH(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (user.role !== "hrd") {
      return NextResponse.json(
        { error: "Only HR Admins can modify the organization structure." },
        { status: 403 }
      );
    }

    const body = await request.json();
    const employeeId = Number(body.employee_id);
    const managerId =
      body.manager_id === null || body.manager_id === "" || body.manager_id === undefined
        ? null
        : Number(body.manager_id);

    if (!Number.isInteger(employeeId) || employeeId <= 0) {
      return NextResponse.json({ error: "Invalid employee ID." }, { status: 400 });
    }
    if (managerId !== null && (!Number.isInteger(managerId) || managerId <= 0)) {
      return NextResponse.json({ error: "Invalid manager ID." }, { status: 400 });
    }
    if (managerId === employeeId) {
      return NextResponse.json(
        { error: "An employee cannot be their own direct manager." },
        { status: 400 }
      );
    }

    await ensureDatabaseInitialized();
    const sql = getSql();

    // Prevent circular reporting chain (e.g. A -> B -> A)
    if (managerId !== null) {
      const allUsers = await sql`SELECT id, manager_id FROM users`;
      const parentMap = new Map<number, number | null>();
      for (const u of allUsers) {
        parentMap.set(u.id as number, (u.manager_id as number | null) ?? null);
      }
      let cursor: number | null = managerId;
      const visited = new Set<number>([employeeId]);
      while (cursor !== null) {
        if (visited.has(cursor)) {
          return NextResponse.json(
            {
              error:
                "Circular reporting structure detected. Choose a manager who does not report to this employee.",
            },
            { status: 400 }
          );
        }
        visited.add(cursor);
        cursor = parentMap.get(cursor) ?? null;
      }
    }

    await sql`
      UPDATE users
      SET manager_id = ${managerId}
      WHERE id = ${employeeId}
    `;

    return NextResponse.json({
      message: "Reporting line updated successfully.",
    });
  } catch (err) {
    console.error("PATCH /api/org error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to update reporting line." },
      { status: 500 }
    );
  }
}
