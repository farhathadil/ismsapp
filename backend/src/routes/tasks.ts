import { promises as fs } from 'node:fs';
import path from 'node:path';
import { Router } from 'express';
import multer from 'multer';
import { z } from 'zod';
import { env } from '../config/env.js';
import { pool } from '../db/pool.js';
import { requireRole } from '../middleware/auth.js';
import { writeAuditLog } from '../services/audit.js';
import { createNotification } from '../services/notifications.js';
import { canModifyTaskStatus, canUploadEvidence, isElevatedUser } from '../services/permissions.js';
import { fetchTaskById, fetchTaskDetail } from '../services/taskQueries.js';
import { TASK_FREQUENCIES, TASK_PHASES, TASK_STATUSES } from '../types/models.js';

const upload = multer({
  dest: path.join(process.cwd(), 'uploads-temp'),
  limits: {
    fileSize: 25 * 1024 * 1024,
  },
});

export const tasksRouter = Router();

function taskIdFromParam(id: string | string[] | undefined) {
  return Array.isArray(id) ? id[0] : (id ?? '');
}

function evidenceIdFromParam(id: string | string[] | undefined) {
  return Array.isArray(id) ? id[0] : (id ?? '');
}

tasksRouter.get('/', async (request, response) => {
  const querySchema = z.object({
    status: z.string().optional(),
    policyArea: z.string().optional(),
    phase: z.string().optional(),
    assignee: z.string().optional(),
    frequency: z.string().optional(),
    search: z.string().optional(),
    page: z.coerce.number().min(1).default(1),
    pageSize: z.coerce.number().min(1).max(100).default(25),
  });
  const query = querySchema.parse(request.query);
  const values = [
    query.status ?? null,
    query.policyArea ?? null,
    query.phase ?? null,
    query.assignee ?? null,
    query.frequency ?? null,
    query.search ? `%${query.search}%` : null,
    query.pageSize,
    (query.page - 1) * query.pageSize,
  ];

  const result = await pool.query(
    `SELECT
        t.id,
        t.policy_area_code AS "policyArea",
        p.name AS "policyAreaName",
        t.phase,
        t.activity,
        t.status,
        t.frequency,
        t.target_date AS "targetDate",
        t.remarks,
        t.created_at AS "createdAt",
        t.updated_at AS "updatedAt",
        u.id AS "responsibleUserId",
        u.full_name AS "responsibleName",
        COALESCE(ev.evidence_count, 0) AS "evidenceCount"
     FROM tasks t
     INNER JOIN policy_areas p ON p.code = t.policy_area_code
     LEFT JOIN users u ON u.id = t.responsible_user_id
     LEFT JOIN (
        SELECT task_id, COUNT(*)::int AS evidence_count
        FROM evidence
        GROUP BY task_id
     ) ev ON ev.task_id = t.id
     WHERE ($1::text IS NULL OR t.status = $1)
       AND ($2::text IS NULL OR t.policy_area_code = $2)
       AND ($3::text IS NULL OR t.phase = $3)
       AND ($4::uuid IS NULL OR t.responsible_user_id = $4)
       AND ($5::text IS NULL OR t.frequency = $5)
       AND ($6::text IS NULL OR t.id ILIKE $6 OR t.activity ILIKE $6)
     ORDER BY t.id
     LIMIT $7 OFFSET $8`,
    values,
  );

  const total = await pool.query(
    `SELECT COUNT(*)::int AS count
     FROM tasks t
     WHERE ($1::text IS NULL OR t.status = $1)
       AND ($2::text IS NULL OR t.policy_area_code = $2)
       AND ($3::text IS NULL OR t.phase = $3)
       AND ($4::uuid IS NULL OR t.responsible_user_id = $4)
       AND ($5::text IS NULL OR t.frequency = $5)
       AND ($6::text IS NULL OR t.id ILIKE $6 OR t.activity ILIKE $6)`,
    values.slice(0, 6),
  );

  return response.json({
    items: result.rows,
    total: total.rows[0].count,
    page: query.page,
    pageSize: query.pageSize,
  });
});

tasksRouter.get('/:id', async (request, response) => {
  const taskId = taskIdFromParam(request.params.id);
  const detail = await fetchTaskDetail(taskId);
  if (!detail) {
    return response.status(404).json({ message: 'Task not found.' });
  }
  return response.json(detail);
});

tasksRouter.post('/', requireRole('Admin', 'IS Officer'), async (request, response) => {
  const schema = z.object({
    id: z.string().min(1),
    policyArea: z.string().min(1),
    phase: z.enum(TASK_PHASES),
    activity: z.string().min(1),
    status: z.enum(TASK_STATUSES),
    frequency: z.enum(TASK_FREQUENCIES),
    targetDate: z.string().nullable().optional(),
    responsibleUserId: z.string().uuid().nullable().optional(),
    remarks: z.string().default(''),
    evidenceExpected: z.array(z.string()).default([]),
  });
  const body = schema.parse(request.body);
  await pool.query(
    `INSERT INTO tasks (id, policy_area_code, phase, activity, status, frequency, target_date, responsible_user_id, remarks, evidence_expected)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10::jsonb)`,
    [
      body.id,
      body.policyArea,
      body.phase,
      body.activity,
      body.status,
      body.frequency,
      body.targetDate ?? null,
      body.responsibleUserId ?? null,
      body.remarks,
      JSON.stringify(body.evidenceExpected),
    ],
  );
  return response.status(201).json(await fetchTaskDetail(body.id));
});

tasksRouter.patch('/:id', requireRole('Admin', 'IS Officer'), async (request, response) => {
  const schema = z.object({
    phase: z.enum(TASK_PHASES).optional(),
    activity: z.string().min(1).optional(),
    status: z.enum(TASK_STATUSES).optional(),
    frequency: z.enum(TASK_FREQUENCIES).optional(),
    targetDate: z.string().nullable().optional(),
    responsibleUserId: z.string().uuid().nullable().optional(),
    remarks: z.string().optional(),
    evidenceExpected: z.array(z.string()).optional(),
  });
  const body = schema.parse(request.body);
  const taskId = taskIdFromParam(request.params.id);
  const existing = await fetchTaskById(taskId);
  if (!existing) {
    return response.status(404).json({ message: 'Task not found.' });
  }

  await pool.query(
    `UPDATE tasks
     SET phase = COALESCE($2, phase),
         activity = COALESCE($3, activity),
         status = COALESCE($4, status),
         frequency = COALESCE($5, frequency),
         target_date = $6,
         responsible_user_id = $7,
         remarks = COALESCE($8, remarks),
         evidence_expected = COALESCE($9::jsonb, evidence_expected)
     WHERE id = $1`,
    [
      taskId,
      body.phase ?? null,
      body.activity ?? null,
      body.status ?? null,
      body.frequency ?? null,
      body.targetDate ?? existing.targetDate ?? null,
      body.responsibleUserId ?? existing.responsibleUserId ?? null,
      body.remarks ?? null,
      body.evidenceExpected ? JSON.stringify(body.evidenceExpected) : null,
    ],
  );
  await writeAuditLog({
    taskId,
    userId: request.user!.id,
    action: 'TaskEdited',
    oldValue: existing,
    newValue: body,
    ipAddress: request.ip,
  });
  return response.json(await fetchTaskDetail(taskId));
});

tasksRouter.delete('/:id', requireRole('Admin'), async (request, response) => {
  await pool.query('DELETE FROM tasks WHERE id = $1', [taskIdFromParam(request.params.id)]);
  return response.status(204).send();
});

tasksRouter.patch('/:id/status', async (request, response) => {
  const schema = z.object({ status: z.enum(TASK_STATUSES) });
  const { status } = schema.parse(request.body);
  const taskId = taskIdFromParam(request.params.id);
  const existing = await fetchTaskById(taskId);
  if (!existing) {
    return response.status(404).json({ message: 'Task not found.' });
  }
  if (!canModifyTaskStatus(request.user!, existing.responsibleUserId ?? null)) {
    return response.status(403).json({ message: 'You cannot change this task status.' });
  }

  await pool.query('UPDATE tasks SET status = $2 WHERE id = $1', [taskId, status]);
  await writeAuditLog({
    taskId,
    userId: request.user!.id,
    action: 'StatusChange',
    oldValue: { status: existing.status },
    newValue: { status },
    ipAddress: request.ip,
  });

  return response.json(await fetchTaskDetail(taskId));
});

tasksRouter.post('/:id/comments', async (request, response) => {
  const schema = z.object({ body: z.string().min(1) });
  const body = schema.parse(request.body);
  const taskId = taskIdFromParam(request.params.id);
  const existing = await fetchTaskById(taskId);
  if (!existing) {
    return response.status(404).json({ message: 'Task not found.' });
  }

  await pool.query('INSERT INTO comments (task_id, user_id, body) VALUES ($1, $2, $3)', [
    taskId,
    request.user!.id,
    body.body,
  ]);
  await writeAuditLog({
    taskId,
    userId: request.user!.id,
    action: 'CommentAdded',
    newValue: { body: body.body },
    ipAddress: request.ip,
  });
  return response.status(201).json(await fetchTaskDetail(taskId));
});

tasksRouter.post('/:id/evidence', upload.single('file'), async (request, response) => {
  const taskId = taskIdFromParam(request.params.id);
  const task = await fetchTaskById(taskId);
  if (!task) {
    return response.status(404).json({ message: 'Task not found.' });
  }
  if (!canUploadEvidence(request.user!, task.responsibleUserId ?? null)) {
    return response.status(403).json({ message: 'You cannot upload evidence for this task.' });
  }
  if (!request.file) {
    return response.status(400).json({ message: 'File is required.' });
  }

  const versionResult = await pool.query<{ next_version: number }>(
    'SELECT COALESCE(MAX(version), 0) + 1 AS next_version FROM evidence WHERE task_id = $1',
    [taskId],
  );
  const version = versionResult.rows[0].next_version;
  const destinationDir = path.join(env.UPLOAD_ROOT, taskId, String(version));
  await fs.mkdir(destinationDir, { recursive: true });
  const finalPath = path.join(destinationDir, request.file.originalname.replace(/[^\w.\- ]/g, '_'));
  await fs.rename(request.file.path, finalPath);

  const expectedItem = typeof request.body.expectedItem === 'string' ? request.body.expectedItem : '';
  const description = typeof request.body.description === 'string' ? request.body.description : '';

  await pool.query(
    `INSERT INTO evidence (
        task_id, file_name, file_path, file_type, file_size, uploaded_by,
        description, expected_item, version
     ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
    [
      taskId,
      request.file.originalname,
      finalPath,
      request.file.mimetype,
      request.file.size,
      request.user!.id,
      description,
      expectedItem,
      version,
    ],
  );
  await writeAuditLog({
    taskId,
    userId: request.user!.id,
    action: 'EvidenceUpload',
    newValue: { fileName: request.file.originalname, version, expectedItem },
    ipAddress: request.ip,
  });

  return response.status(201).json(await fetchTaskDetail(taskId));
});

tasksRouter.patch('/:id/evidence/:eid/approve', requireRole('Admin', 'IS Officer'), async (request, response) => {
  const schema = z.object({
    approvalStatus: z.enum(['Approved', 'Rejected']),
    approvalComment: z.string().default(''),
  });
  const body = schema.parse(request.body);
  const taskId = taskIdFromParam(request.params.id);
  const evidenceId = evidenceIdFromParam(request.params.eid);
  const task = await fetchTaskById(taskId);
  if (!task) {
    return response.status(404).json({ message: 'Task not found.' });
  }

  const evidenceResult = await pool.query<{ uploaded_by: string }>(
    `UPDATE evidence
     SET approval_status = $3,
         approval_comment = $4,
         approved_by = $5,
         approved_at = NOW()
     WHERE id = $1 AND task_id = $2
     RETURNING uploaded_by`,
    [evidenceId, taskId, body.approvalStatus, body.approvalComment, request.user!.id],
  );
  if (!evidenceResult.rows[0]) {
    return response.status(404).json({ message: 'Evidence not found.' });
  }

  await createNotification(
    evidenceResult.rows[0].uploaded_by,
    'evidence-review',
    `Evidence ${body.approvalStatus.toLowerCase()}`,
    `Evidence for task ${taskId} was ${body.approvalStatus.toLowerCase()}.`,
    { taskId, evidenceId },
  );

  return response.json(await fetchTaskDetail(taskId));
});

tasksRouter.get('/:id/history', async (request, response) => {
  const result = await pool.query(
    `SELECT
        a.id,
        a.action,
        a.old_value AS "oldValue",
        a.new_value AS "newValue",
        a.timestamp,
        a.ip_address AS "ipAddress",
        u.full_name AS "userName"
     FROM audit_logs a
     LEFT JOIN users u ON u.id = a.user_id
     WHERE a.task_id = $1
     ORDER BY a.timestamp DESC`,
    [taskIdFromParam(request.params.id)],
  );
  return response.json(result.rows);
});

tasksRouter.get('/../evidence', async (_request, response) => {
  return response.status(404).json({ message: 'Not found.' });
});

export const evidenceRouter = Router();

evidenceRouter.get('/', async (request, response) => {
  const schema = z.object({
    policyArea: z.string().optional(),
    taskId: z.string().optional(),
    approvalStatus: z.string().optional(),
  });
  const query = schema.parse(request.query);
  const result = await pool.query(
    `SELECT
        e.id,
        e.task_id AS "taskId",
        t.policy_area_code AS "policyArea",
        e.file_name AS "fileName",
        e.file_type AS "fileType",
        e.file_size AS "fileSize",
        e.version,
        e.approval_status AS "approvalStatus",
        e.upload_date AS "uploadDate",
        u.full_name AS "uploadedByName"
     FROM evidence e
     INNER JOIN tasks t ON t.id = e.task_id
     INNER JOIN users u ON u.id = e.uploaded_by
     WHERE ($1::text IS NULL OR t.policy_area_code = $1)
       AND ($2::text IS NULL OR e.task_id = $2)
       AND ($3::text IS NULL OR e.approval_status = $3)
     ORDER BY e.upload_date DESC`,
    [query.policyArea ?? null, query.taskId ?? null, query.approvalStatus ?? null],
  );
  return response.json(result.rows);
});

evidenceRouter.get('/files/:evidenceId', async (request, response) => {
  const result = await pool.query<{ file_path: string; file_name: string }>(
    'SELECT file_path, file_name FROM evidence WHERE id = $1',
    [request.params.evidenceId],
  );
  const file = result.rows[0];
  if (!file) {
    return response.status(404).json({ message: 'File not found.' });
  }
  return response.download(file.file_path, file.file_name);
});
