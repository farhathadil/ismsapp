import { pool } from '../db/pool.js';

export async function fetchTaskById(taskId: string) {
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
      t.evidence_expected AS "evidenceExpected",
      t.created_at AS "createdAt",
      t.updated_at AS "updatedAt",
      u.id AS "responsibleUserId",
      u.full_name AS "responsibleName",
      u.username AS "responsibleUsername"
    FROM tasks t
    LEFT JOIN users u ON u.id = t.responsible_user_id
    INNER JOIN policy_areas p ON p.code = t.policy_area_code
    WHERE t.id = $1`,
    [taskId],
  );

  return result.rows[0] ?? null;
}

export async function fetchTaskDetail(taskId: string) {
  const [task, comments, evidence, history] = await Promise.all([
    fetchTaskById(taskId),
    pool.query(
      `SELECT c.id, c.body, c.created_at AS "createdAt", u.full_name AS "authorName", u.username AS "authorUsername"
       FROM comments c
       INNER JOIN users u ON u.id = c.user_id
       WHERE c.task_id = $1
       ORDER BY c.created_at DESC`,
      [taskId],
    ),
    pool.query(
      `SELECT
          e.id,
          e.file_name AS "fileName",
          e.file_type AS "fileType",
          e.file_size AS "fileSize",
          e.description,
          e.expected_item AS "expectedItem",
          e.version,
          e.approval_status AS "approvalStatus",
          e.approval_comment AS "approvalComment",
          e.upload_date AS "uploadDate",
          e.file_path AS "filePath",
          uploader.full_name AS "uploadedByName",
          approver.full_name AS "approvedByName"
       FROM evidence e
       INNER JOIN users uploader ON uploader.id = e.uploaded_by
       LEFT JOIN users approver ON approver.id = e.approved_by
       WHERE e.task_id = $1
       ORDER BY e.upload_date DESC`,
      [taskId],
    ),
    pool.query(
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
      [taskId],
    ),
  ]);

  if (!task) {
    return null;
  }

  return {
    ...task,
    comments: comments.rows,
    evidence: evidence.rows,
    history: history.rows,
  };
}
