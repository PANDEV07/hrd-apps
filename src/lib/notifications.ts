import { getSql } from "./db";
import type { NotificationCategory } from "./types";

export interface NotificationInput {
  userId: number;
  category: NotificationCategory;
  title: string;
  message: string;
  targetTab: string;
  targetSubTab?: string | null;
}

/**
 * Safely inserts one or more notifications without breaking the primary operation.
 */
export async function notifyUsers(entries: NotificationInput[]): Promise<void> {
  if (entries.length === 0) return;
  try {
    const sql = getSql();
    await Promise.all(
      entries.map((entry) =>
        sql`
          INSERT INTO notifications (
            user_id, category, title, message, target_tab, target_sub_tab
          )
          VALUES (
            ${entry.userId},
            ${entry.category},
            ${entry.title.slice(0, 180)},
            ${entry.message.slice(0, 600)},
            ${entry.targetTab},
            ${entry.targetSubTab ?? null}
          )
        `
      )
    );
  } catch (err) {
    console.error("notifyUsers error:", err);
  }
}

export async function notifyAllHrd(
  entry: Omit<NotificationInput, "userId">,
  excludeUserId?: number
): Promise<void> {
  try {
    const sql = getSql();
    const hrdUsers = await sql`
      SELECT id FROM users WHERE role = 'hrd' AND is_active = TRUE
    `;
    const targets = hrdUsers
      .map((u) => u.id as number)
      .filter((id) => id !== excludeUserId);
    if (targets.length === 0) return;
    await notifyUsers(targets.map((userId) => ({ ...entry, userId })));
  } catch (err) {
    console.error("notifyAllHrd error:", err);
  }
}

export async function notifySupervisors(
  requesterId: number,
  entry: Omit<NotificationInput, "userId">
): Promise<void> {
  try {
    const sql = getSql();
    const rows = await sql`
      SELECT
        u.manager_id,
        m.role AS manager_role,
        m.is_active AS manager_active,
        m.manager_id AS grand_manager_id,
        gm.role AS grand_manager_role,
        gm.is_active AS grand_manager_active
      FROM users u
      LEFT JOIN users m ON m.id = u.manager_id
      LEFT JOIN users gm ON gm.id = m.manager_id
      WHERE u.id = ${requesterId}
      LIMIT 1
    `;
    const row = rows[0] as
      | {
          manager_id: number | null;
          manager_role: string | null;
          manager_active: boolean | null;
          grand_manager_id: number | null;
          grand_manager_role: string | null;
          grand_manager_active: boolean | null;
        }
      | undefined;
    if (!row) return;

    const targetIds = new Set<number>();
    if (row.manager_id && row.manager_active && row.manager_role !== "hrd") {
      targetIds.add(row.manager_id);
    }
    if (
      row.grand_manager_id &&
      row.grand_manager_active &&
      row.grand_manager_role !== "hrd"
    ) {
      targetIds.add(row.grand_manager_id);
    }
    if (targetIds.size === 0) return;

    await notifyUsers(
      Array.from(targetIds).map((userId) => ({ ...entry, userId }))
    );
  } catch (err) {
    console.error("notifySupervisors error:", err);
  }
}

export async function notifyAllActiveUsers(
  entry: Omit<NotificationInput, "userId">,
  excludeUserId?: number
): Promise<void> {
  try {
    const sql = getSql();
    const activeUsers = await sql`
      SELECT id FROM users WHERE is_active = TRUE
    `;
    const targets = activeUsers
      .map((u) => u.id as number)
      .filter((id) => id !== excludeUserId);
    if (targets.length === 0) return;
    await notifyUsers(targets.map((userId) => ({ ...entry, userId })));
  } catch (err) {
    console.error("notifyAllActiveUsers error:", err);
  }
}
