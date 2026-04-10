import type { AuthUser } from '../types/models.js';

export function isElevatedUser(user: AuthUser) {
  return user.role === 'Admin' || user.role === 'IS Officer';
}

export function canModifyTaskStatus(user: AuthUser, responsibleUserId: string | null) {
  return isElevatedUser(user) || responsibleUserId === user.id;
}

export function canUploadEvidence(user: AuthUser, responsibleUserId: string | null) {
  return isElevatedUser(user) || responsibleUserId === user.id;
}
