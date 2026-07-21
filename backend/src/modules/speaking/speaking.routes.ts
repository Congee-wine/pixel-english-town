import express, { Router } from 'express';

import { asyncHandler } from '../../middleware/async-handler.js';
import { requireAuth } from '../../middleware/auth.js';

const maxAudioBytes = 25 * 1024 * 1024;
export const speakingRouter = Router();

speakingRouter.post('/eval', requireAuth, express.raw({ type: 'audio/*', limit: maxAudioBytes }), asyncHandler(async (req, res) => {
  const apiKey = process.env.DEEPGRAM_API_KEY;
  if (!apiKey) return res.status(500).json({ error: 'SERVER_CONFIGURATION_ERROR', message: '服务器未配置 DEEPGRAM_API_KEY。' });
  if (!Buffer.isBuffer(req.body) || req.body.length === 0) return res.status(400).json({ error: 'VALIDATION_ERROR', message: '缺少音频数据。' });

  const contentType = req.header('content-type') || 'audio/webm';
  const audioBlob = new Blob([Uint8Array.from(req.body)], { type: contentType });
  const response = await fetch('https://api.deepgram.com/v1/listen?model=nova-3&language=en-US&smart_format=true', {
    method: 'POST',
    headers: { Authorization: `Token ${apiKey}`, 'Content-Type': audioBlob.type },
    body: audioBlob,
    signal: AbortSignal.timeout(60_000),
  });
  if (!response.ok) {
    const payload = await response.json().catch(() => null) as { err_msg?: string; message?: string } | null;
    return res.status(502).json({ error: 'TRANSCRIPTION_FAILED', message: payload?.err_msg || payload?.message || '转录服务暂时不可用。' });
  }
  const payload = await response.json() as { results?: { channels?: Array<{ alternatives?: Array<{ transcript?: unknown }> }> } };
  const transcript = payload.results?.channels?.[0]?.alternatives?.[0]?.transcript;
  if (typeof transcript !== 'string') return res.status(502).json({ error: 'TRANSCRIPTION_FAILED', message: '转录服务未返回文本。' });
  return res.json({ transcript: transcript.trim() });
}));
