import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import type { AuthUser, UserRole } from '../types/models.js';

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}

type TokenPayload = AuthUser & {
  sub: string;
};

export function requireAuth(request: Request, response: Response, next: NextFunction) {
  const authHeader = request.header('authorization');
  if (!authHeader?.startsWith('Bearer ')) {
    return response.status(401).json({ message: 'Authentication required.' });
  }

  try {
    const token = authHeader.slice('Bearer '.length);
    const payload = jwt.verify(token, env.JWT_SECRET) as TokenPayload;
    request.user = {
      id: payload.sub,
      username: payload.username,
      fullName: payload.fullName,
      email: payload.email,
      role: payload.role,
      mustChangePassword: payload.mustChangePassword,
    };
    return next();
  } catch {
    return response.status(401).json({ message: 'Invalid or expired token.' });
  }
}

export function requireRole(...roles: UserRole[]) {
  return (request: Request, response: Response, next: NextFunction) => {
    if (!request.user) {
      return response.status(401).json({ message: 'Authentication required.' });
    }
    if (!roles.includes(request.user.role)) {
      return response.status(403).json({ message: 'Insufficient permissions.' });
    }
    return next();
  };
}
