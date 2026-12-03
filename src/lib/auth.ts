import crypto from "node:crypto";
import { cookies } from "next/headers";
import { getSql, ensureDatabaseInitialized } from "./db";
import type { UserProfile, UserRole } from "./types";

const SESSION_COOKIE_NAME = "hrd_session";
const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 7; // 7 days

function getSessionSecret(): string {
  return (
    process.env.SESSION_SECRET ||
    "hrd-portal-default-dev-secret-change-in-production-vercel"
  );
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(":");
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  const keyBuf = Buffer.from(keyHex, "hex");
  const derivedBuf = crypto.scryptSync(password, salt, 64);
  if (keyBuf.length !== derivedBuf.length) return false;
  return crypto.timingSafeEqual(keyBuf, derivedBuf);
}

interface SessionPayload {
  uid: number;
  role: string;
  exp: number;
}

export function createSessionToken(userId: number, role: string): string {
  const payload: SessionPayload = {
    uid: userId,
    role,
    exp: Math.floor(Date.now() / 1000) + SESSION_MAX_AGE_SECONDS,
  };
  const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString(
    "base64url"
  );
  const sig = crypto
    .createHmac("sha256", getSessionSecret())
    .update(encoded)
    .digest("base64url");
  return `${encoded}.${sig}`;
}

export function verifySessionToken(token: string): SessionPayload | null {
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  const expectedSig = crypto
    .createHmac("sha256", getSessionSecret())
    .update(encoded)
    .digest("base64url");

  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (
    sigBuf.length !== expectedBuf.length ||
    !crypto.timingSafeEqual(sigBuf, expectedBuf)
  ) {
    return null;
  }

  try {
    const parsed = JSON.parse(
      Buffer.from(encoded, "base64url").toString("utf8")
    ) as SessionPayload;
    if (!parsed.uid || !parsed.exp || parsed.exp < Math.floor(Date.now() / 1000)) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export async function setSessionCookie(userId: number, role: string) {
  const token = createSessionToken(userId, role);
  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_MAX_AGE_SECONDS,
  });
}

export async function clearSessionCookie() {
  const cookieStore = await cookies();
  cookieStore.delete(SESSION_COOKIE_NAME);
}

/**
 * Fast, zero-DB-query session check using HMAC-signed HTTP-only cookie.
 * Use on read-only API routes to avoid an extra DB round-trip on every menu switch.
 */
export async function getSessionAuth(): Promise<{
  id: number;
  role: UserRole;
} | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!token) return null;
  const payload = verifySessionToken(token);
  if (!payload) return null;
  return {
    id: payload.uid,
    role: payload.role === "hrd" ? "hrd" : "employee",
  };
}

export async function getCurrentUser(): Promise<UserProfile | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!token) return null;

  const payload = verifySessionToken(token);
  if (!payload) return null;

  try {
    await ensureDatabaseInitialized();
    const sql = getSql();
    const rows = await sql`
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
        u.annual_leave_quota,
        u.annual_leave_used,
        u.base_salary,
        u.allowance,
        u.overtime_rate_per_hour,
        u.late_penalty_per_day,
        u.is_active,
        u.created_at
      FROM users u
      LEFT JOIN users m ON m.id = u.manager_id
      WHERE u.id = ${payload.uid} AND u.is_active = TRUE
      LIMIT 1
    `;
    if (rows.length === 0) return null;
    return rows[0] as unknown as UserProfile;
  } catch {
    return null;
  }
}
