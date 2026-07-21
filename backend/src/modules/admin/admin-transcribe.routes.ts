import { Prisma } from '@prisma/client';
import { Router } from 'express';

import { prisma } from '../../lib/prisma.js';
import { getOssAudioKey, getOssSignedUrl } from '../../lib/oss.js';
import { asyncHandler } from '../../middleware/async-handler.js';
import { requireAdmin } from '../../middleware/auth.js';

const mimeTypes: Record<string, string> = { mp3: 'audio/mpeg', wav: 'audio/wav', ogg: 'audio/ogg', m4a: 'audio/mp4', aac: 'audio/aac' };

export const adminTranscribeRouter = Router();
adminTranscribeRouter.post('/:articleId/transcribe', requireAdmin, asyncHandler(async (req, res) => {
  const articleId = Array.isArray(req.params.articleId) ? req.params.articleId[0] : req.params.articleId;
  if (!articleId) return res.status(400).json({ error: 'VALIDATION_ERROR', message: '文章编号无效。' });
  const article = await prisma.article.findUnique({ where: { id: articleId } });
  if (!article) return res.status(404).json({ error: 'NOT_FOUND', message: '文章不存在。' });
  if (!article.audioUrl) return res.status(400).json({ error: 'VALIDATION_ERROR', message: '该文章没有音频文件。' });
  const apiKey = process.env.DEEPGRAM_API_KEY;
  if (!apiKey) return res.status(500).json({ error: 'SERVER_CONFIGURATION_ERROR', message: '服务器未配置 DEEPGRAM_API_KEY。' });

  const ossKey = getOssAudioKey(article.audioUrl);
  const audioSourceUrl = ossKey ? getOssSignedUrl(ossKey) : article.audioUrl;
  const audioResponse = await fetch(audioSourceUrl, { signal: AbortSignal.timeout(60_000) });
  if (!audioResponse.ok) return res.status(502).json({ error: 'AUDIO_DOWNLOAD_FAILED', message: '下载音频文件失败。' });
  const extension = (ossKey || article.audioUrl).split('?')[0].split('.').pop()?.toLowerCase() || 'mp3';
  const audioBlob = new Blob([new Uint8Array(await audioResponse.arrayBuffer())], { type: mimeTypes[extension] || 'audio/mpeg' });
  const deepgramResponse = await fetch('https://api.deepgram.com/v1/listen?model=nova-3&language=en-US&smart_format=true', {
    method: 'POST',
    headers: { Authorization: `Token ${apiKey}`, 'Content-Type': audioBlob.type },
    body: audioBlob,
    signal: AbortSignal.timeout(60_000),
  });
  if (!deepgramResponse.ok) {
    const payload = await deepgramResponse.json().catch(() => null) as { err_msg?: string; message?: string } | null;
    return res.status(502).json({ error: 'TRANSCRIPTION_FAILED', message: payload?.err_msg || payload?.message || '转写服务暂时不可用。' });
  }
  const payload = await deepgramResponse.json() as { results?: { channels?: Array<{ alternatives?: Array<{ words?: unknown }> }> } };
  const candidateWords = payload.results?.channels?.[0]?.alternatives?.[0]?.words;
  const words = Array.isArray(candidateWords) ? candidateWords.filter((word): word is { word: string; start: number; end: number } => Boolean(word) && typeof word === 'object' && typeof (word as { word?: unknown }).word === 'string' && typeof (word as { start?: unknown }).start === 'number' && typeof (word as { end?: unknown }).end === 'number') : [];
  if (!words.length) return res.status(502).json({ error: 'TRANSCRIPTION_FAILED', message: '转写服务未返回逐词时间戳。' });
  await prisma.article.update({ where: { id: article.id }, data: { wordTimestamps: words as Prisma.InputJsonValue } });
  return res.json({ message: '时间戳生成成功', wordCount: words.length });
}));
