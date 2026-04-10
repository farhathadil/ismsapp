import { Router } from 'express';
import ExcelJS from 'exceljs';
import PDFDocument from 'pdfkit';
import { z } from 'zod';
import { pool } from '../db/pool.js';

export const reportsRouter = Router();

reportsRouter.get('/progress', async (_request, response) => {
  const [policyAreas, phases] = await Promise.all([
    pool.query(
      `SELECT
         policy_area_code AS "policyArea",
         COUNT(*)::int AS total,
         COUNT(*) FILTER (WHERE status = 'Done')::int AS done,
         COUNT(*) FILTER (WHERE status = 'In Progress')::int AS inProgress,
         COUNT(*) FILTER (WHERE status = 'Overdue')::int AS overdue
       FROM tasks
       GROUP BY policy_area_code
       ORDER BY policy_area_code`,
    ),
    pool.query(
      `SELECT
         phase,
         COUNT(*)::int AS total,
         COUNT(*) FILTER (WHERE status = 'Done')::int AS done
       FROM tasks
       GROUP BY phase
       ORDER BY MIN(created_at)`,
    ),
  ]);

  return response.json({
    policyAreas: policyAreas.rows,
    phases: phases.rows,
  });
});

reportsRouter.post('/export', async (request, response) => {
  const schema = z.object({
    format: z.enum(['xlsx', 'pdf']),
    reportType: z.enum(['task-list', 'overdue', 'policy-audit', 'progress']),
    policyArea: z.string().optional(),
  });
  const { format, reportType, policyArea } = schema.parse(request.body);

  const tasks = await pool.query(
    `SELECT
        t.id,
        t.policy_area_code AS "policyArea",
        t.phase,
        t.activity,
        t.status,
        t.frequency,
        t.target_date AS "targetDate",
        u.full_name AS "responsible",
        t.remarks
     FROM tasks t
     LEFT JOIN users u ON u.id = t.responsible_user_id
     WHERE ($1::text IS NULL OR t.policy_area_code = $1)
     ORDER BY t.id`,
    [policyArea ?? null],
  );

  if (format === 'xlsx') {
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet('Tasks');
    sheet.addRow(['Task ID', 'Policy Area', 'Phase', 'Activity', 'Status', 'Frequency', 'Target Date', 'Responsible', 'Remarks']);
    tasks.rows.forEach((row: Record<string, string | null>) => {
      sheet.addRow([
        row.id,
        row.policyArea,
        row.phase,
        row.activity,
        row.status,
        row.frequency,
        row.targetDate,
        row.responsible,
        row.remarks,
      ]);
    });
    response.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    response.setHeader('Content-Disposition', `attachment; filename="${reportType}.xlsx"`);
    await workbook.xlsx.write(response);
    return response.end();
  }

  const doc = new PDFDocument({ margin: 36 });
  response.setHeader('Content-Type', 'application/pdf');
  response.setHeader('Content-Disposition', `attachment; filename="${reportType}.pdf"`);
  doc.pipe(response);
  doc.fontSize(18).text(`ISMS ${reportType} report`, { underline: true });
  doc.moveDown();
  tasks.rows.forEach((row: Record<string, string | null>) => {
    doc.fontSize(11).text(`${row.id ?? ''} | ${row.policyArea ?? ''} | ${row.status ?? ''} | ${row.responsible ?? 'Unassigned'}`);
    doc.fontSize(10).text(row.activity ?? '');
    doc.moveDown(0.5);
  });
  doc.end();
});
