import { Router } from 'express';
import { pool } from '../db/pool.js';

export const policyAreasRouter = Router();

policyAreasRouter.get('/', async (_request, response) => {
  const result = await pool.query(
    `SELECT
      p.code,
      p.name,
      COUNT(t.id)::int AS total,
      COUNT(*) FILTER (WHERE t.status = 'Done')::int AS done,
      COUNT(*) FILTER (WHERE t.status = 'In Progress')::int AS in_progress,
      COUNT(*) FILTER (WHERE t.status = 'Overdue')::int AS overdue,
      ROUND(
        CASE WHEN COUNT(t.id) = 0 THEN 0
        ELSE (COUNT(*) FILTER (WHERE t.status = 'Done')::numeric / COUNT(t.id)::numeric) * 100
        END, 1
      ) AS completion
     FROM policy_areas p
     LEFT JOIN tasks t ON t.policy_area_code = p.code
     GROUP BY p.code, p.name
     ORDER BY p.code`,
  );

  return response.json(result.rows);
});
