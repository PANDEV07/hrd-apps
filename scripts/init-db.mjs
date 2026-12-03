import { neon } from "@neondatabase/serverless";
import crypto from "node:crypto";

const databaseUrl = process.env.DATABASE_URL || process.env.POSTGRES_URL;

if (!databaseUrl) {
  console.error(
    "ERROR: DATABASE_URL tidak ditemukan. Pastikan file .env.local sudah diisi dengan connection string Neon Postgres."
  );
  process.exit(1);
}

const sql = neon(databaseUrl);

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${derived}`;
}

async function main() {
  console.log("Menghubungkan ke Neon Postgres dan menginisialisasi skema HRD...");

  await sql`
    CREATE TABLE IF NOT EXISTS company_settings (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      company_name VARCHAR(120) NOT NULL DEFAULT 'PT Nusantara Digital Sejahtera',
      office_name VARCHAR(120) NOT NULL DEFAULT 'Kantor Pusat Jakarta',
      office_lat DOUBLE PRECISION NOT NULL DEFAULT -6.175392,
      office_lng DOUBLE PRECISION NOT NULL DEFAULT 106.827153,
      office_radius_m INTEGER NOT NULL DEFAULT 250,
      work_start_time VARCHAR(5) NOT NULL DEFAULT '08:00',
      late_tolerance_minutes INTEGER NOT NULL DEFAULT 15,
      work_end_time VARCHAR(5) NOT NULL DEFAULT '17:00',
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `;

  await sql`
    CREATE TABLE IF NOT EXISTS users (
      id SERIAL PRIMARY KEY,
      employee_code VARCHAR(32) UNIQUE NOT NULL,
      name VARCHAR(120) NOT NULL,
      email VARCHAR(160) UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      role VARCHAR(20) NOT NULL CHECK (role IN ('employee', 'hrd')),
      department VARCHAR(80) NOT NULL,
      position VARCHAR(80) NOT NULL,
      annual_leave_quota INTEGER NOT NULL DEFAULT 12,
      annual_leave_used INTEGER NOT NULL DEFAULT 0,
      base_salary INTEGER NOT NULL DEFAULT 5000000,
      allowance INTEGER NOT NULL DEFAULT 500000,
      overtime_rate_per_hour INTEGER NOT NULL DEFAULT 35000,
      late_penalty_per_day INTEGER NOT NULL DEFAULT 25000,
      is_active BOOLEAN NOT NULL DEFAULT TRUE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `;

  await sql`ALTER TABLE users ADD COLUMN IF NOT EXISTS base_salary INTEGER NOT NULL DEFAULT 5000000`;
  await sql`ALTER TABLE users ADD COLUMN IF NOT EXISTS allowance INTEGER NOT NULL DEFAULT 500000`;
  await sql`ALTER TABLE users ADD COLUMN IF NOT EXISTS overtime_rate_per_hour INTEGER NOT NULL DEFAULT 35000`;
  await sql`ALTER TABLE users ADD COLUMN IF NOT EXISTS late_penalty_per_day INTEGER NOT NULL DEFAULT 25000`;
  await sql`ALTER TABLE users ADD COLUMN IF NOT EXISTS manager_id INTEGER REFERENCES users(id) ON DELETE SET NULL`;

  await sql`
    CREATE TABLE IF NOT EXISTS attendances (
      id SERIAL PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      work_date DATE NOT NULL,
      clock_in_at TIMESTAMPTZ,
      clock_in_lat DOUBLE PRECISION,
      clock_in_lng DOUBLE PRECISION,
      clock_in_address TEXT,
      clock_in_distance_m INTEGER,
      clock_in_photo TEXT,
      clock_in_status VARCHAR(20),
      clock_in_note TEXT,
      clock_out_at TIMESTAMPTZ,
      clock_out_lat DOUBLE PRECISION,
      clock_out_lng DOUBLE PRECISION,
      clock_out_address TEXT,
      clock_out_distance_m INTEGER,
      clock_out_photo TEXT,
      clock_out_status VARCHAR(20),
      clock_out_note TEXT,
      work_mode VARCHAR(20) NOT NULL DEFAULT 'WFO',
      approval_status VARCHAR(20) NOT NULL DEFAULT 'pending',
      approved_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
      approved_at TIMESTAMPTZ,
      approval_note TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      UNIQUE (user_id, work_date)
    )
  `;

  await sql`ALTER TABLE attendances ADD COLUMN IF NOT EXISTS approval_status VARCHAR(20) NOT NULL DEFAULT 'pending_manager'`;
  await sql`ALTER TABLE attendances ADD COLUMN IF NOT EXISTS manager_approval_status VARCHAR(20) NOT NULL DEFAULT 'pending'`;
  await sql`ALTER TABLE attendances ADD COLUMN IF NOT EXISTS manager_approved_by INTEGER REFERENCES users(id) ON DELETE SET NULL`;
  await sql`ALTER TABLE attendances ADD COLUMN IF NOT EXISTS manager_approved_at TIMESTAMPTZ`;
  await sql`ALTER TABLE attendances ADD COLUMN IF NOT EXISTS manager_approval_note TEXT`;
  await sql`ALTER TABLE attendances ADD COLUMN IF NOT EXISTS approved_by INTEGER REFERENCES users(id) ON DELETE SET NULL`;
  await sql`ALTER TABLE attendances ADD COLUMN IF NOT EXISTS approved_at TIMESTAMPTZ`;
  await sql`ALTER TABLE attendances ADD COLUMN IF NOT EXISTS approval_note TEXT`;
  await sql`ALTER TABLE attendances DROP CONSTRAINT IF EXISTS attendances_approval_status_check`;
  await sql`
    ALTER TABLE attendances
    ADD CONSTRAINT attendances_approval_status_check CHECK (
      approval_status IN ('pending', 'pending_manager', 'pending_hr', 'approved', 'rejected')
    )
  `;

  await sql`
    CREATE TABLE IF NOT EXISTS hr_requests (
      id SERIAL PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      request_type VARCHAR(30) NOT NULL,
      sub_category VARCHAR(60),
      start_date DATE NOT NULL,
      end_date DATE NOT NULL,
      total_days INTEGER NOT NULL DEFAULT 1,
      requested_time VARCHAR(10),
      end_time VARCHAR(10),
      duration_hours DOUBLE PRECISION,
      reason TEXT NOT NULL,
      attachment_name VARCHAR(255),
      attachment_data TEXT,
      status VARCHAR(20) NOT NULL DEFAULT 'pending' CHECK (
        status IN ('pending', 'approved', 'rejected', 'cancelled')
      ),
      reviewed_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
      reviewed_at TIMESTAMPTZ,
      review_note TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `;

  await sql`ALTER TABLE hr_requests ADD COLUMN IF NOT EXISTS end_time VARCHAR(10)`;
  await sql`ALTER TABLE hr_requests ADD COLUMN IF NOT EXISTS duration_hours DOUBLE PRECISION`;
  await sql`ALTER TABLE hr_requests ADD COLUMN IF NOT EXISTS manager_status VARCHAR(20) NOT NULL DEFAULT 'pending'`;
  await sql`ALTER TABLE hr_requests ADD COLUMN IF NOT EXISTS manager_reviewed_by INTEGER REFERENCES users(id) ON DELETE SET NULL`;
  await sql`ALTER TABLE hr_requests ADD COLUMN IF NOT EXISTS manager_reviewed_at TIMESTAMPTZ`;
  await sql`ALTER TABLE hr_requests ADD COLUMN IF NOT EXISTS manager_note TEXT`;
  await sql`ALTER TABLE hr_requests DROP CONSTRAINT IF EXISTS hr_requests_status_check`;
  await sql`
    ALTER TABLE hr_requests
    ADD CONSTRAINT hr_requests_status_check CHECK (
      status IN ('pending', 'pending_manager', 'pending_hr', 'approved', 'rejected', 'cancelled')
    )
  `;
  await sql`ALTER TABLE hr_requests DROP CONSTRAINT IF EXISTS hr_requests_request_type_check`;
  await sql`
    ALTER TABLE hr_requests
    ADD CONSTRAINT hr_requests_request_type_check CHECK (
      request_type IN (
        'cuti',
        'sakit',
        'izin_pulang_cepat',
        'izin_datang_terlambat',
        'lembur',
        'koreksi_absensi'
      )
    )
  `;

  await sql`
    CREATE TABLE IF NOT EXISTS announcements (
      id SERIAL PRIMARY KEY,
      title VARCHAR(180) NOT NULL,
      content TEXT NOT NULL,
      category VARCHAR(20) NOT NULL DEFAULT 'info' CHECK (
        category IN ('info', 'penting', 'acara')
      ),
      is_pinned BOOLEAN NOT NULL DEFAULT FALSE,
      created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `;

  await sql`
    CREATE TABLE IF NOT EXISTS payrolls (
      id SERIAL PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      period_month VARCHAR(7) NOT NULL,
      base_salary INTEGER NOT NULL DEFAULT 0,
      allowance INTEGER NOT NULL DEFAULT 0,
      overtime_hours DOUBLE PRECISION NOT NULL DEFAULT 0,
      overtime_pay INTEGER NOT NULL DEFAULT 0,
      bonus INTEGER NOT NULL DEFAULT 0,
      late_count INTEGER NOT NULL DEFAULT 0,
      late_deduction INTEGER NOT NULL DEFAULT 0,
      bpjs_deduction INTEGER NOT NULL DEFAULT 0,
      other_deduction INTEGER NOT NULL DEFAULT 0,
      net_salary INTEGER NOT NULL DEFAULT 0,
      present_days INTEGER NOT NULL DEFAULT 0,
      status VARCHAR(20) NOT NULL DEFAULT 'draft' CHECK (
        status IN ('draft', 'published', 'paid')
      ),
      note TEXT,
      generated_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
      published_at TIMESTAMPTZ,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      UNIQUE (user_id, period_month)
    )
  `;

  const officeName = process.env.OFFICE_NAME || "Kantor Pusat Jakarta";
  const officeLat = Number(process.env.OFFICE_LAT || -6.175392);
  const officeLng = Number(process.env.OFFICE_LNG || 106.827153);
  const officeRadius = Number(process.env.OFFICE_RADIUS_METERS || 250);

  await sql`
    INSERT INTO company_settings (
      id, company_name, office_name, office_lat, office_lng, office_radius_m
    )
    VALUES (
      1, ${officeName}, ${officeName}, ${officeLat}, ${officeLng}, ${officeRadius}
    )
    ON CONFLICT (id) DO UPDATE SET
      company_name = EXCLUDED.company_name,
      office_name = EXCLUDED.office_name,
      office_lat = EXCLUDED.office_lat,
      office_lng = EXCLUDED.office_lng,
      office_radius_m = EXCLUDED.office_radius_m,
      updated_at = NOW()
  `;

  const [{ total }] = await sql`SELECT COUNT(*)::int AS total FROM users`;
  if (total === 0) {
    const hrdPass = hashPassword("hrd12345");
    const empPass = hashPassword("karyawan123");
    await sql`
      INSERT INTO users (
        employee_code, name, email, password_hash, role, department, position,
        annual_leave_quota, annual_leave_used, base_salary, allowance, overtime_rate_per_hour, late_penalty_per_day
      )
      VALUES
        ('HRD-001', 'Siti Rahmawati', 'hrd@perusahaan.id', ${hrdPass}, 'hrd', 'Human Resources', 'HRD Manager', 12, 2, 9500000, 1500000, 55000, 25000),
        ('EMP-001', 'Budi Santoso', 'budi@perusahaan.id', ${empPass}, 'employee', 'Engineering', 'Software Engineer', 12, 3, 8000000, 1000000, 50000, 25000),
        ('EMP-002', 'Nadia Kusuma', 'nadia@perusahaan.id', ${empPass}, 'employee', 'Product & Design', 'UI/UX Designer', 12, 1, 7000000, 800000, 45000, 25000),
        ('EMP-003', 'Dimas Pratama', 'dimas@perusahaan.id', ${empPass}, 'employee', 'Finance', 'Finance Analyst', 12, 0, 6500000, 750000, 40000, 25000)
    `;
  }

  await sql`
    UPDATE announcements
    SET
      title = 'Welcome to the Online HR Portal',
      content = 'Daily attendance, leave requests, sick leave, permissions, overtime, attendance corrections, and monthly payslips are now available directly in this portal.'
    WHERE title = 'Selamat Datang di Portal HRD Online'
  `;

  // Assign default org reporting line for demo users if no manager is assigned yet
  const [{ assignedCount }] = await sql`
    SELECT COUNT(*)::int AS "assignedCount" FROM users WHERE manager_id IS NOT NULL
  `;
  if (assignedCount === 0) {
    const hrdRows = await sql`SELECT id FROM users WHERE employee_code = 'HRD-001' LIMIT 1`;
    const emp1Rows = await sql`SELECT id FROM users WHERE employee_code = 'EMP-001' LIMIT 1`;
    const hrdId = hrdRows[0]?.id;
    const emp1Id = emp1Rows[0]?.id;
    if (hrdId && emp1Id) {
      // HRD-001 (Siti) -> EMP-001 (Budi, Engineering Lead) -> EMP-002 (Nadia) & EMP-003 (Dimas)
      await sql`UPDATE users SET manager_id = ${hrdId} WHERE id = ${emp1Id}`;
      await sql`
        UPDATE users SET manager_id = ${emp1Id}
        WHERE employee_code IN ('EMP-002', 'EMP-003') AND manager_id IS NULL
      `;
    } else if (hrdId) {
      await sql`UPDATE users SET manager_id = ${hrdId} WHERE id <> ${hrdId} AND manager_id IS NULL`;
    }
  }

  // Seed demo payrolls (Published & Paid) if payrolls table is empty so PDF download can be tested right away
  const [{ total: payrollTotal }] = await sql`
    SELECT COUNT(*)::int AS total FROM payrolls
  `;
  if (payrollTotal === 0) {
    const allUsers = await sql`
      SELECT id, employee_code, base_salary, allowance, overtime_rate_per_hour, late_penalty_per_day
      FROM users
      WHERE is_active = TRUE
    `;
    const hrd = allUsers.find((u) => u.employee_code === "HRD-001") ?? allUsers[0];
    const generatedBy = hrd?.id ?? null;

    const demoPeriods = [
      {
        month: "2026-11",
        status: "paid",
        presentDays: 21,
        otHours: 4,
        bonus: 500000,
        lateCount: 0,
        note: "Transferred via BCA payroll batch (November 2026)",
      },
      {
        month: "2026-12",
        status: "published",
        presentDays: 22,
        otHours: 3.5,
        bonus: 750000,
        lateCount: 1,
        note: "Year-end performance bonus included",
      },
    ];

    for (const u of allUsers) {
      for (const p of demoPeriods) {
        const base = Number(u.base_salary || 5000000);
        const allow = Number(u.allowance || 500000);
        const otPay = Math.round(p.otHours * Number(u.overtime_rate_per_hour || 35000));
        const lateDed = p.lateCount * Number(u.late_penalty_per_day || 25000);
        const bpjsDed = Math.round(base * 0.03);
        const net = Math.max(0, base + allow + otPay + p.bonus - lateDed - bpjsDed);

        await sql`
          INSERT INTO payrolls (
            user_id, period_month, base_salary, allowance, overtime_hours, overtime_pay,
            bonus, late_count, late_deduction, bpjs_deduction, other_deduction,
            net_salary, present_days, status, note, generated_by, published_at
          )
          VALUES (
            ${u.id}, ${p.month}, ${base}, ${allow}, ${p.otHours}, ${otPay},
            ${p.bonus}, ${p.lateCount}, ${lateDed}, ${bpjsDed}, 0,
            ${net}, ${p.presentDays}, ${p.status}, ${p.note}, ${generatedBy}, NOW()
          )
          ON CONFLICT (user_id, period_month) DO NOTHING
        `;
      }
    }
    console.log("Demo payroll & slip gaji berhasil dibuat untuk semua karyawan (2026-11 Paid & 2026-12 Published).");
  }

  // Migrate any legacy 'pending' records to the appropriate 2-stage status
  await sql`
    UPDATE hr_requests r
    SET
      status = CASE
        WHEN u.manager_id IS NOT NULL AND m.role <> 'hrd' THEN 'pending_manager'
        ELSE 'pending_hr'
      END,
      manager_status = CASE
        WHEN u.manager_id IS NOT NULL AND m.role <> 'hrd' THEN 'pending'
        ELSE 'skipped'
      END
    FROM users u
    LEFT JOIN users m ON m.id = u.manager_id
    WHERE r.user_id = u.id AND r.status = 'pending'
  `;

  await sql`
    UPDATE attendances a
    SET
      approval_status = CASE
        WHEN u.manager_id IS NOT NULL AND m.role <> 'hrd' THEN 'pending_manager'
        ELSE 'pending_hr'
      END,
      manager_approval_status = CASE
        WHEN u.manager_id IS NOT NULL AND m.role <> 'hrd' THEN 'pending'
        ELSE 'skipped'
      END
    FROM users u
    LEFT JOIN users m ON m.id = u.manager_id
    WHERE a.user_id = u.id AND a.approval_status = 'pending'
  `;

  console.log("Inisialisasi & migrasi payroll Neon Postgres selesai!");
}

main().catch((err) => {
  console.error("Gagal menginisialisasi database:", err);
  process.exit(1);
});
