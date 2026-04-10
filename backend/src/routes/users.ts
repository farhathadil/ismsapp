import { Router } from 'express';
import { pool } from '../db/pool.js';
import { requireRole } from '../middleware/auth.js';

export const usersRouter = Router();

usersRouter.get('/', requireRole('Admin', 'IS Officer'), async (_request, response) => {
  const result = await pool.query(
    `SELECT id, username, full_name AS "fullName", email, role, must_change_password AS "mustChangePassword"
     FROM users
     ORDER BY role, full_name`,
  );
  return response.json(result.rows);
});
