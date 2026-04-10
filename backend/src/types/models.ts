export const TASK_STATUSES = ['Not Started', 'In Progress', 'Done', 'Overdue'] as const;
export const TASK_FREQUENCIES = ['One-time', 'Periodic', 'Continuous', 'As Needed'] as const;
export const TASK_PHASES = [
  'Communicate',
  'Establish',
  'Design & Develop',
  'Implement',
  'Review & Improve',
] as const;
export const USER_ROLES = ['Admin', 'IS Officer', 'Team Member', 'Auditor'] as const;
export const AUDIT_ACTIONS = ['StatusChange', 'EvidenceUpload', 'CommentAdded', 'TaskEdited'] as const;
export const EVIDENCE_APPROVAL_STATUSES = ['Pending', 'Approved', 'Rejected'] as const;

export type TaskStatus = (typeof TASK_STATUSES)[number];
export type TaskFrequency = (typeof TASK_FREQUENCIES)[number];
export type TaskPhase = (typeof TASK_PHASES)[number];
export type UserRole = (typeof USER_ROLES)[number];
export type AuditAction = (typeof AUDIT_ACTIONS)[number];
export type EvidenceApprovalStatus = (typeof EVIDENCE_APPROVAL_STATUSES)[number];

export type AuthUser = {
  id: string;
  username: string;
  fullName: string;
  email: string;
  role: UserRole;
  mustChangePassword: boolean;
};
