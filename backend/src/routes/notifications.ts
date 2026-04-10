import { Router } from 'express';
import { pool } from '../db/pool.js';

export const notificationsRouter = Router();

notificationsRouter.get('/', async (request, response) => {
  const result = await pool.query(
    `SELECT id, type, title, message, metadata, read_at AS "readAt", created_at AS "createdAt"
     FROM notifications
     WHERE user_id = $1
     ORDER BY created_at DESC
     LIMIT 100`,
    [request.user!.id],
  );

  return response.json(result.rows);
});
