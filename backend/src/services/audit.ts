import { pool } from '../db/pool.js';
import type { AuditAction } from '../types/models.js';

export async function writeAuditLog(input: {
  taskId: string;
  userId?: string | null;
  action: AuditAction;
  oldValue?: unknown;
  newValue?: unknown;
  ipAddress?: string | null;
}) {
  await pool.query(
    `INSERT INTO audit_logs (task_id, user_id, action, old_value, new_value, ip_address)
     VALUES ($1, $2, $3, $4, $5, $6)`,
    [
      input.taskId,
      input.userId ?? null,
      input.action,
      input.oldValue ? JSON.stringify(input.oldValue) : null,
      input.newValue ? JSON.stringify(input.newValue) : null,
      input.ipAddress ?? null,
    ],
  );
}
