import { Router } from 'express';
import { z } from 'zod';
import { pool } from '../db/pool.js';
import { createAccessToken, createRefreshToken, rotateRefreshToken, verifyPassword, hashPassword } from '../services/auth.js';
import { requireAuth } from '../middleware/auth.js';

export const authRouter = Router();

authRouter.post('/login', async (request, response) => {
  const schema = z.object({
    username: z.string().min(1),
    password: z.string().min(1),
  });

  const { username, password } = schema.parse(request.body);
  const result = await pool.query<{
    id: string;
    username: string;
    full_name: string;
    email: string;
    role: 'Admin' | 'IS Officer' | 'Team Member' | 'Auditor';
    password_hash: string;
    must_change_password: boolean;
  }>(
    `SELECT id, username, full_name, email, role, password_hash, must_change_password
     FROM users WHERE username = $1`,
    [username],
  );

  const user = result.rows[0];
  if (!user || !(await verifyPassword(password, user.password_hash))) {
    return response.status(401).json({ message: 'Invalid credentials.' });
  }

  const authUser = {
    id: user.id,
    username: user.username,
    fullName: user.full_name,
    email: user.email,
    role: user.role,
    mustChangePassword: user.must_change_password,
  };
  const accessToken = createAccessToken(authUser);
  const refreshToken = await createRefreshToken(user.id);

  return response.json({
    accessToken,
    refreshToken,
    user: authUser,
  });
});

authRouter.post('/refresh', async (request, response) => {
  const schema = z.object({ refreshToken: z.string().min(1) });
  const { refreshToken } = schema.parse(request.body);
  const userId = await rotateRefreshToken(refreshToken);

  if (!userId) {
    return response.status(401).json({ message: 'Invalid refresh token.' });
  }

  const result = await pool.query<{
    id: string;
    username: string;
    full_name: string;
    email: string;
    role: 'Admin' | 'IS Officer' | 'Team Member' | 'Auditor';
    must_change_password: boolean;
  }>(
    `SELECT id, username, full_name, email, role, must_change_password
     FROM users WHERE id = $1`,
    [userId],
  );

  const user = result.rows[0];
  if (!user) {
    return response.status(401).json({ message: 'User not found.' });
  }

  const authUser = {
    id: user.id,
    username: user.username,
    fullName: user.full_name,
    email: user.email,
    role: user.role,
    mustChangePassword: user.must_change_password,
  };

  return response.json({
    accessToken: createAccessToken(authUser),
    refreshToken: await createRefreshToken(user.id),
    user: authUser,
  });
});

authRouter.get('/me', requireAuth, async (request, response) => {
  return response.json({ user: request.user });
});

authRouter.post('/change-password', requireAuth, async (request, response) => {
  const schema = z.object({
    currentPassword: z.string().min(1),
    newPassword: z.string().min(12),
  });
  const { currentPassword, newPassword } = schema.parse(request.body);

  const result = await pool.query<{ password_hash: string }>('SELECT password_hash FROM users WHERE id = $1', [
    request.user!.id,
  ]);
  const user = result.rows[0];
  if (!user || !(await verifyPassword(currentPassword, user.password_hash))) {
    return response.status(400).json({ message: 'Current password is incorrect.' });
  }

  await pool.query('UPDATE users SET password_hash = $1, must_change_password = FALSE WHERE id = $2', [
    await hashPassword(newPassword),
    request.user!.id,
  ]);

  return response.json({ message: 'Password updated.' });
});
