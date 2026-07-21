import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';

import { env } from '../config/env.js';

export function requireAuth(req: Request, res: Response, next: NextFunction): void {
  const token = req.header('authorization')?.replace(/^Bearer\s+/i, '');
  if (!token) {
    res.status(401).json({ error: 'UNAUTHORIZED', message: '请先登录。' });
    return;
  }

  try {
    const payload = jwt.verify(token, env.jwtSecret);
    if (typeof payload === 'string' || !payload.sub || typeof payload.role !== 'string' || typeof payload.email !== 'string') {
      throw new Error('Invalid token payload');
    }
    req.auth = { ...payload, sub: payload.sub, role: payload.role, email: payload.email };
    next();
  } catch {
    res.status(401).json({ error: 'UNAUTHORIZED', message: '登录状态无效或已过期。' });
  }
}

export function requireAdmin(req: Request, res: Response, next: NextFunction): void {
  requireAuth(req, res, () => {
    if (req.auth?.role !== 'admin') {
      res.status(403).json({ error: 'FORBIDDEN', message: '需要管理员权限。' });
      return;
    }
    next();
  });
}
