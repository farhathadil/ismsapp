import { differenceInCalendarDays, format } from 'date-fns';
import cron from 'node-cron';
import { env } from '../config/env.js';
import { pool } from '../db/pool.js';
import { writeAuditLog } from '../services/audit.js';
import { createNotification, sendEmail } from '../services/notifications.js';

async function markOverdueTasks() {
  const result = await pool.query<{
    id: string;
    status: string;
    responsible_user_id: string | null;
    email: string | null;
    full_name: string | null;
  }>(
    `UPDATE tasks t
     SET status = 'Overdue'
     FROM users u
     WHERE t.target_date IS NOT NULL
       AND t.target_date < CURRENT_DATE
       AND t.status <> 'Done'
       AND t.status <> 'Overdue'
       AND (u.id = t.responsible_user_id OR t.responsible_user_id IS NULL)
     RETURNING t.id, t.status, t.responsible_user_id, u.email, u.full_name`,
  );

  for (const row of result.rows) {
    await writeAuditLog({
      taskId: row.id,
      action: 'StatusChange',
      oldValue: { status: 'In Progress' },
      newValue: { status: 'Overdue' },
    });

    if (row.responsible_user_id) {
      await createNotification(
        row.responsible_user_id,
        'task-overdue',
        `Task ${row.id} is overdue`,
        `The task ${row.id} has been marked overdue by the nightly scheduler.`,
        { taskId: row.id },
      );
    }

    if (row.email) {
      await sendEmail(row.email, `Task ${row.id} is overdue`, `Task ${row.id} has been marked overdue.`);
    }
  }
}

async function notifyUpcomingTasks() {
  const result = await pool.query<{
    id: string;
    target_date: string;
    responsible_user_id: string | null;
    email: string | null;
  }>(
    `SELECT t.id, t.target_date, t.responsible_user_id, u.email
     FROM tasks t
     LEFT JOIN users u ON u.id = t.responsible_user_id
     WHERE t.target_date BETWEEN CURRENT_DATE AND CURRENT_DATE + INTERVAL '14 days'
       AND t.status <> 'Done'`,
  );

  for (const row of result.rows) {
    if (!row.responsible_user_id || !row.email) {
      continue;
    }
    await createNotification(
      row.responsible_user_id,
      'task-due-soon',
      `Task ${row.id} is due soon`,
      `Task ${row.id} is due on ${format(new Date(row.target_date), 'PPP')}.`,
      { taskId: row.id, targetDate: row.target_date },
    );
    await sendEmail(
      row.email,
      `Task ${row.id} due within 14 days`,
      `Task ${row.id} is due on ${format(new Date(row.target_date), 'PPP')}.`,
    );
  }
}

async function sendWeeklyDigests() {
  const users = await pool.query<{ id: string; email: string; full_name: string }>(
    `SELECT id, email, full_name
     FROM users
     WHERE role IN ('Admin', 'IS Officer', 'Team Member')`,
  );

  for (const user of users.rows) {
    const tasks = await pool.query<{ id: string; target_date: string | null; status: string }>(
      `SELECT id, target_date, status
       FROM tasks
       WHERE responsible_user_id = $1
         AND (status = 'Overdue' OR (target_date IS NOT NULL AND target_date <= CURRENT_DATE + INTERVAL '14 days'))
       ORDER BY target_date NULLS LAST, id`,
      [user.id],
    );

    if (tasks.rowCount === 0) {
      continue;
    }

    const lines = tasks.rows.map((task: { id: string; target_date: string | null; status: string }) => {
      if (!task.target_date) {
        return `- ${task.id}: ${task.status}`;
      }
      const days = differenceInCalendarDays(new Date(task.target_date), new Date());
      return `- ${task.id}: ${task.status}, due ${task.target_date} (${days} day(s))`;
    });

    await sendEmail(user.email, 'ISMS weekly digest', [`Hello ${user.full_name},`, '', ...lines].join('\n'));
  }
}

export function startCronJobs() {
  cron.schedule('0 0 * * *', async () => {
    await markOverdueTasks();
    await notifyUpcomingTasks();
  }, { timezone: env.TIMEZONE });

  cron.schedule('0 8 * * 1', async () => {
    await sendWeeklyDigests();
  }, { timezone: env.TIMEZONE });
}
