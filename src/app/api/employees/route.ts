import { NextResponse } from "next/server";
import { getCurrentUser, hashPassword } from "@/lib/auth";
import { ensureDatabaseInitialized, getSql } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (user.role !== "hrd") {
      return NextResponse.json(
        { error: "HR Admin access required." },
        { status: 403 }
      );
    }

    await ensureDatabaseInitialized();
    const sql = getSql();
    const employees = await sql`
      SELECT
        u.id, u.employee_code, u.name, u.email, u.role, u.department, u.position,
        u.manager_id, m.name AS manager_name,
        u.annual_leave_quota, u.annual_leave_used, u.base_salary, u.allowance,
        u.overtime_rate_per_hour, u.late_penalty_per_day, u.is_active, u.created_at
      FROM users u
      LEFT JOIN users m ON m.id = u.manager_id
      ORDER BY u.is_active DESC, u.role DESC, u.name ASC
    `;

    return NextResponse.json({ employees });
  } catch (err) {
    console.error("GET /api/employees error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load employees." },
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
    if (user.role !== "hrd") {
      return NextResponse.json(
        { error: "Only HR Admins can add employees." },
        { status: 403 }
      );
    }

    const body = await request.json();
    const employeeCode = String(body.employee_code || "").trim().toUpperCase();
    const name = String(body.name || "").trim();
    const email = String(body.email || "").trim().toLowerCase();
    const password = String(body.password || "").trim();
    const role = body.role === "hrd" ? "hrd" : "employee";
    const department = String(body.department || "").trim();
    const position = String(body.position || "").trim();
    const annualLeaveQuota = Math.max(
      0,
      Math.min(60, Number(body.annual_leave_quota ?? 12) || 12)
    );
    const baseSalary = Math.max(0, Math.round(Number(body.base_salary ?? 5000000) || 0));
    const allowance = Math.max(0, Math.round(Number(body.allowance ?? 500000) || 0));
    const overtimeRate = Math.max(
      0,
      Math.round(Number(body.overtime_rate_per_hour ?? 35000) || 0)
    );
    const latePenalty = Math.max(
      0,
      Math.round(Number(body.late_penalty_per_day ?? 25000) || 0)
    );
    const managerId =
      body.manager_id === null || body.manager_id === "" || body.manager_id === undefined
        ? null
        : Number(body.manager_id) || null;

    if (!employeeCode || !name || !email || password.length < 6 || !department || !position) {
      return NextResponse.json(
        { error: "All required fields must be filled and password must be at least 6 characters." },
        { status: 400 }
      );
    }

    await ensureDatabaseInitialized();
    const sql = getSql();

    const passwordHash = hashPassword(password);
    const inserted = await sql`
      INSERT INTO users (
        employee_code, name, email, password_hash, role, department, position, manager_id,
        annual_leave_quota, base_salary, allowance, overtime_rate_per_hour, late_penalty_per_day
      )
      VALUES (
        ${employeeCode}, ${name}, ${email}, ${passwordHash}, ${role}, ${department}, ${position}, ${managerId},
        ${annualLeaveQuota}, ${baseSalary}, ${allowance}, ${overtimeRate}, ${latePenalty}
      )
      RETURNING
        id, employee_code, name, email, role, department, position, manager_id,
        annual_leave_quota, annual_leave_used, base_salary, allowance,
        overtime_rate_per_hour, late_penalty_per_day, is_active, created_at
    `;

    return NextResponse.json(
      {
        message: `Employee account for ${name} created successfully.`,
        employee: inserted[0],
      },
      { status: 201 }
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to add employee.";
    if (message.includes("duplicate key") || message.includes("unique")) {
      return NextResponse.json(
        { error: "Employee ID or email is already registered." },
        { status: 409 }
      );
    }
    console.error("POST /api/employees error:", err);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
