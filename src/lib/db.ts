import { neon, type NeonQueryFunction } from "@neondatabase/serverless";
import crypto from "node:crypto";

type SqlClient = NeonQueryFunction<false, false>;

let _sql: SqlClient | null = null;
let _initPromise: Promise<void> | null = null;

export function getDatabaseUrl(): string | null {
  return process.env.DATABASE_URL || process.env.POSTGRES_URL || null;
}

export function isDatabaseConfigured(): boolean {
  const url = getDatabaseUrl();
  return Boolean(url && url.trim().length > 0);
}

/**
 * Lazy-initialized Neon Serverless SQL client (safe for Next.js build time).
 */
export function getSql(): SqlClient {
  if (!_sql) {
    const url = getDatabaseUrl();
    if (!url) {
      throw new Error(
        "DATABASE_URL belum dikonfigurasi. Tambahkan connection string Neon Postgres di .env.local atau Environment Variables Vercel."
      );
    }
    _sql = neon(url);
  }
  return _sql;
}

function hashSeedPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${derived}`;
}

/**
 * Automatically creates tables, applies safe idempotent migrations, and seeds initial accounts.
 * Cached per serverless instance lifecycle.
 */
export async function ensureDatabaseInitialized(): Promise<void> {
  if (_initPromise) {
    return _initPromise;
  }

  _initPromise = (async () => {
    const sql = getSql();

    // Fast 1-query check: skip all 30+ DDL statements if schema is already up-to-date
    const schemaCheck = await sql`
      SELECT
        EXISTS (
          SELECT 1 FROM information_schema.columns
          WHERE table_schema = 'public'
            AND table_name = 'hr_requests'
            AND column_name = 'manager_status'
        )
        AND to_regclass('public.hr_consultations') IS NOT NULL
        AND to_regclass('public.notifications') IS NOT NULL
        AND EXISTS (
          SELECT 1 FROM information_schema.columns
          WHERE table_schema = 'public'
            AND table_name = 'company_documents'
            AND column_name = 'attachment_name'
        )
        AND to_regclass('public.hr_consultation_messages') IS NOT NULL
        AND to_regclass('public.public_holidays') IS NOT NULL
        AND EXISTS (
          SELECT 1 FROM information_schema.columns
          WHERE table_schema = 'public'
            AND table_name = 'announcements'
            AND column_name = 'priority'
        ) AS ready
    `;
    if ((schemaCheck[0] as { ready?: boolean })?.ready) {
      return;
    }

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

    // Safe idempotent salary & org hierarchy columns for existing users table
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
        approval_status VARCHAR(20) NOT NULL DEFAULT 'pending' CHECK (
          approval_status IN ('pending', 'approved', 'rejected')
        ),
        approved_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
        approved_at TIMESTAMPTZ,
        approval_note TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        UNIQUE (user_id, work_date)
      )
    `;

    // Safe idempotent 2-stage attendance approval columns (Manager -> HR)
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
        priority VARCHAR(20) NOT NULL DEFAULT 'normal' CHECK (
          priority IN ('critical', 'warning', 'normal')
        ),
        is_pinned BOOLEAN NOT NULL DEFAULT FALSE,
        created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `;

    await sql`
      ALTER TABLE announcements
      ADD COLUMN IF NOT EXISTS priority VARCHAR(20) NOT NULL DEFAULT 'normal'
    `;
    await sql`ALTER TABLE announcements DROP CONSTRAINT IF EXISTS announcements_priority_check`;
    await sql`
      ALTER TABLE announcements
      ADD CONSTRAINT announcements_priority_check CHECK (
        priority IN ('critical', 'warning', 'normal')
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

    await sql`
      CREATE TABLE IF NOT EXISTS hr_consultations (
        id SERIAL PRIMARY KEY,
        user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        entry_type VARCHAR(24) NOT NULL DEFAULT 'feedback' CHECK (
          entry_type IN ('appointment', 'feedback')
        ),
        mode VARCHAR(30) NOT NULL DEFAULT 'curhat' CHECK (
          mode IN ('curhat', 'administrative', 'workplace_issue', 'career', 'other')
        ),
        is_anonymous BOOLEAN NOT NULL DEFAULT FALSE,
        subject VARCHAR(160) NOT NULL,
        message TEXT NOT NULL,
        preferred_date DATE,
        preferred_time VARCHAR(10),
        meeting_channel VARCHAR(24) CHECK (
          meeting_channel IN ('in_person', 'online_call', 'online_chat') OR meeting_channel IS NULL
        ),
        status VARCHAR(24) NOT NULL DEFAULT 'open' CHECK (
          status IN ('open', 'scheduled', 'in_review', 'resolved', 'closed')
        ),
        hr_response TEXT,
        scheduled_date DATE,
        scheduled_time VARCHAR(10),
        meeting_link_or_room VARCHAR(255),
        handled_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
        handled_at TIMESTAMPTZ,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `;

    await sql`
      CREATE TABLE IF NOT EXISTS notifications (
        id SERIAL PRIMARY KEY,
        user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        category VARCHAR(30) NOT NULL DEFAULT 'general',
        title VARCHAR(180) NOT NULL,
        message TEXT NOT NULL,
        target_tab VARCHAR(30) NOT NULL DEFAULT 'dashboard',
        target_sub_tab VARCHAR(30),
        is_read BOOLEAN NOT NULL DEFAULT FALSE,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `;

    await sql`
      CREATE TABLE IF NOT EXISTS company_documents (
        id SERIAL PRIMARY KEY,
        doc_code VARCHAR(32) UNIQUE NOT NULL,
        doc_type VARCHAR(20) NOT NULL CHECK (doc_type IN ('SOP', 'PP')),
        department VARCHAR(80) NOT NULL DEFAULT 'All Departments',
        title VARCHAR(180) NOT NULL,
        summary TEXT NOT NULL,
        content TEXT NOT NULL,
        version VARCHAR(20) NOT NULL DEFAULT 'v1.0',
        effective_date DATE NOT NULL DEFAULT CURRENT_DATE,
        is_published BOOLEAN NOT NULL DEFAULT TRUE,
        created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `;

    await sql`ALTER TABLE company_documents ADD COLUMN IF NOT EXISTS attachment_name VARCHAR(255)`;
    await sql`ALTER TABLE company_documents ADD COLUMN IF NOT EXISTS attachment_data TEXT`;

    await sql`
      CREATE TABLE IF NOT EXISTS hr_consultation_messages (
        id SERIAL PRIMARY KEY,
        consultation_id INTEGER NOT NULL REFERENCES hr_consultations(id) ON DELETE CASCADE,
        sender_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
        sender_role VARCHAR(20) NOT NULL CHECK (sender_role IN ('employee', 'hrd')),
        message TEXT NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `;

    await sql`
      CREATE TABLE IF NOT EXISTS public_holidays (
        id SERIAL PRIMARY KEY,
        holiday_date DATE NOT NULL,
        year INTEGER NOT NULL,
        name VARCHAR(160) NOT NULL,
        religion VARCHAR(40) NOT NULL DEFAULT 'National',
        is_religious BOOLEAN NOT NULL DEFAULT TRUE,
        note TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        UNIQUE (holiday_date, name)
      )
    `;

    // Ensure default company settings row exists
    const defaultLat = Number(process.env.OFFICE_LAT || -6.175392);
    const defaultLng = Number(process.env.OFFICE_LNG || 106.827153);
    const defaultRadius = Number(process.env.OFFICE_RADIUS_METERS || 250);
    const defaultOfficeName = process.env.OFFICE_NAME || "Kantor Pusat Jakarta";

    await sql`
      INSERT INTO company_settings (
        id, company_name, office_name, office_lat, office_lng, office_radius_m
      )
      VALUES (
        1,
        ${defaultOfficeName},
        ${defaultOfficeName},
        ${defaultLat},
        ${defaultLng},
        ${defaultRadius}
      )
      ON CONFLICT (id) DO NOTHING
    `;

    // Seed initial accounts only if users table is empty
    const countRows = await sql`SELECT COUNT(*)::int AS total FROM users`;
    const totalUsers = (countRows[0] as { total: number })?.total ?? 0;

    let hrdUserId: number | null = null;

    if (totalUsers === 0) {
      const hrdPass = hashSeedPassword("hrd12345");
      const empPass = hashSeedPassword("karyawan123");

      const insertedUsers = await sql`
        INSERT INTO users (
          employee_code, name, email, password_hash, role, department, position,
          annual_leave_quota, annual_leave_used, base_salary, allowance, overtime_rate_per_hour, late_penalty_per_day
        )
        VALUES
          ('HRD-001', 'Siti Rahmawati', 'hrd@perusahaan.id', ${hrdPass}, 'hrd', 'Human Resources', 'HRD Manager', 12, 2, 9500000, 1500000, 55000, 25000),
          ('EMP-001', 'Budi Santoso', 'budi@perusahaan.id', ${empPass}, 'employee', 'Engineering', 'Software Engineer', 12, 3, 8000000, 1000000, 50000, 25000),
          ('EMP-002', 'Nadia Kusuma', 'nadia@perusahaan.id', ${empPass}, 'employee', 'Product & Design', 'UI/UX Designer', 12, 1, 7000000, 800000, 45000, 25000),
          ('EMP-003', 'Dimas Pratama', 'dimas@perusahaan.id', ${empPass}, 'employee', 'Finance', 'Finance Analyst', 12, 0, 6500000, 750000, 40000, 25000)
        RETURNING id, employee_code
      `;

      const hrd = insertedUsers.find((u) => u.employee_code === "HRD-001");
      hrdUserId = (hrd?.id as number) ?? null;
    }

    const annRows = await sql`SELECT COUNT(*)::int AS total FROM announcements`;
    const totalAnn = (annRows[0] as { total: number })?.total ?? 0;
    if (totalAnn === 0) {
      if (!hrdUserId) {
        const hrdFind = await sql`SELECT id FROM users WHERE role = 'hrd' ORDER BY id ASC LIMIT 1`;
        hrdUserId = (hrdFind[0]?.id as number) ?? null;
      }
      await sql`
        INSERT INTO announcements (title, content, category, is_pinned, created_by)
        VALUES (
          'Welcome to the Online HR Portal',
          'Daily attendance, leave requests, sick leave, permissions, overtime, attendance corrections, and monthly payslips are now available directly in this portal.',
          'penting',
          TRUE,
          ${hrdUserId}
        )
      `;
    }
  })().catch((err) => {
    _initPromise = null;
    throw err;
  });

  return _initPromise;
}
