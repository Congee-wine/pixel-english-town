import crypto from 'node:crypto';

import express, { Router } from 'express';

import { getOssAudioKey, getOssAudioStorageUrl, getOssClient, getOssSignedUrl } from '../../lib/oss.js';
import { asyncHandler } from '../../middleware/async-handler.js';
import { requireAdmin } from '../../middleware/auth.js';

const maxAudioBytes = 50 * 1024 * 1024;
const extensions = new Set(['mp3', 'wav', 'ogg', 'aac', 'm4a']);

export const adminOssRouter = Router();
adminOssRouter.get('/signed-url', requireAdmin, asyncHandler(async (req, res) => {
  const audioUrl = typeof req.query.audioUrl === 'string' ? req.query.audioUrl : '';
  const key = getOssAudioKey(audioUrl);
  if (!key) return res.status(400).json({ error: 'VALIDATION_ERROR', message: '无效的私有音频标识。' });
  return res.json({ url: getOssSignedUrl(key) });
}));

adminOssRouter.post('/upload', requireAdmin, express.raw({ type: 'audio/*', limit: maxAudioBytes }), asyncHandler(async (req, res) => {
  const filename = req.header('x-filename') || '';
  const extension = filename.split('.').pop()?.toLowerCase();
  if (!extension || !extensions.has(extension)) return res.status(400).json({ error: 'VALIDATION_ERROR', message: '仅支持 MP3、WAV、OGG、AAC、M4A 音频。' });
  if (!Buffer.isBuffer(req.body) || req.body.length === 0) return res.status(400).json({ error: 'VALIDATION_ERROR', message: '未找到上传文件。' });
  const key = `audio/${Date.now()}-${crypto.randomUUID()}.${extension}`;
  await getOssClient().put(key, req.body, { headers: { 'Content-Type': req.header('content-type') || 'application/octet-stream', 'x-oss-forbid-overwrite': 'true' } });
  return res.json({ key, audioUrl: getOssAudioStorageUrl(key), url: getOssSignedUrl(key) });
}));
