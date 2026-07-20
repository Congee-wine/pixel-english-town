import type { ErrorRequestHandler } from 'express';
import { ZodError } from 'zod';

export const errorHandler: ErrorRequestHandler = (error, _req, res, _next) => {
  if (error instanceof ZodError) {
    res.status(400).json({ error: 'VALIDATION_ERROR', message: '请求参数不正确。', details: error.flatten() });
    return;
  }

  console.error(error);
  res.status(500).json({ error: 'INTERNAL_ERROR', message: '服务器暂时无法处理请求。' });
};
