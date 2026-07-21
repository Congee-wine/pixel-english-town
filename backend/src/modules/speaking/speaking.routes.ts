import express, { Router } from 'express';

import { asyncHandler } from '../../middleware/async-handler.js';
import { requireAuth } from '../../middleware/auth.js';

const maxAudioBytes = 25 * 1024 * 1024;
export const speakingRouter = Router();

speakingRouter.post('/eval', requireAuth, express.raw({ type: 'audio/*', limit: maxAudioBytes }), asyncHandler(async (req, res) => {
  const apiKey = process.env.GROQ_API_KEY;
  if (!apiKey) return res.status(500).json({ error: 'SERVER_CONFIGURATION_ERROR', message: '服务器未配置 GROQ_API_KEY。' });
  if (!Buffer.isBuffer(req.body) || req.body.length === 0) return res.status(400).json({ error: 'VALIDATION_ERROR', message: '缺少音频数据。' });

  const contentType = req.header('content-type') || 'audio/webm';
  const extension = contentType.includes('wav') ? 'wav' : contentType.includes('mpeg') ? 'mp3' : contentType.includes('ogg') ? 'ogg' : 'webm';
  const form = new FormData();
  form.append('file', new Blob([Uint8Array.from(req.body)], { type: contentType }), `recording.${extension}`);
  form.append('model', 'whisper-large-v3-turbo');
  form.append('response_format', 'text');
  form.append('language', 'en');

  const response = await fetch('https://api.groq.com/openai/v1/audio/transcriptions', {
    method: 'POST', headers: { Authorization: `Bearer ${apiKey}` }, body: form, signal: AbortSignal.timeout(60_000),
  });
  if (!response.ok) {
    const payload = await response.json().catch(() => null) as { error?: { message?: string } } | null;
    return res.status(502).json({ error: 'TRANSCRIPTION_FAILED', message: payload?.error?.message || '转录服务暂时不可用。' });
  }
  return res.json({ transcript: (await response.text()).trim() });
}));
