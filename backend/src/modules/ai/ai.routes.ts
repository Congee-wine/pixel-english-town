import { Router } from 'express';
import { z } from 'zod';
import { asyncHandler } from '../../middleware/async-handler.js';
import { requireAuth } from '../../middleware/auth.js';
import { getPublicSettings, getStoredConfiguration, saveSettings, testConnection, validateConfiguration } from './ai.service.js';
import { takeAiRequestSlot } from './rate-limit.js';

const bodySchema = z.object({ configuration: z.unknown().optional() });
export const aiRouter = Router();
aiRouter.use(requireAuth);
aiRouter.get('/settings', asyncHandler(async (req, res) => res.json({ settings: await getPublicSettings(req.auth!.sub) })));
aiRouter.put('/settings', asyncHandler(async (req, res) => {
  const config = validateConfiguration(bodySchema.parse(req.body).configuration);
  if (!config) return res.status(400).json({ error: 'AI 配置无效。' });
  return res.json({ settings: await saveSettings(req.auth!.sub, config) });
}));
aiRouter.post('/test', asyncHandler(async (req, res) => {
  const rateLimit = takeAiRequestSlot(req.auth!.sub, 'test');
  if (!rateLimit.allowed) return res.status(429).json({ error: `测试过于频繁，请在 ${rateLimit.retryAfterSeconds} 秒后重试。` });
  const direct = validateConfiguration(bodySchema.parse(req.body).configuration);
  const config = direct || await getStoredConfiguration(req.auth!.sub);
  if (!config) return res.status(400).json({ error: '请先填写或保存有效的 AI 配置。' });
  await testConnection(config);
  return res.json({ ok: true });
}));
