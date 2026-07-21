import crypto from 'node:crypto';

import { prisma } from '../../lib/prisma.js';

type Provider = 'deepseek' | 'mimo';
type AiConfiguration = { provider: Provider; model: string; apiKey: string };
const models: Record<Provider, string[]> = { deepseek: ['deepseek-v4-flash', 'deepseek-v4-pro'], mimo: ['mimo-v2.5-pro', 'mimo-v2.5'] };
const urls: Record<Provider, string> = { deepseek: 'https://api.deepseek.com', mimo: 'https://api.xiaomimimo.com/v1' };

function encryptionKey(): Buffer {
  const value = process.env.AI_SETTINGS_ENCRYPTION_KEY;
  const key = value ? Buffer.from(value, 'base64') : null;
  if (!key || key.length !== 32) throw new Error('服务端未正确配置 AI_SETTINGS_ENCRYPTION_KEY。');
  return key;
}
function encrypt(value: string): string {
  const iv = crypto.randomBytes(12); const cipher = crypto.createCipheriv('aes-256-gcm', encryptionKey(), iv);
  const encrypted = Buffer.concat([cipher.update(value, 'utf8'), cipher.final()]);
  return ['v1', iv.toString('base64url'), cipher.getAuthTag().toString('base64url'), encrypted.toString('base64url')].join('.');
}
function decrypt(value: string): string {
  const [version, iv, tag, ciphertext] = value.split('.');
  if (version !== 'v1' || !iv || !tag || !ciphertext) throw new Error('已保存的 AI Key 格式无效。');
  const decipher = crypto.createDecipheriv('aes-256-gcm', encryptionKey(), Buffer.from(iv, 'base64url'));
  decipher.setAuthTag(Buffer.from(tag, 'base64url'));
  return Buffer.concat([decipher.update(Buffer.from(ciphertext, 'base64url')), decipher.final()]).toString('utf8');
}
export function validateConfiguration(value: unknown): AiConfiguration | null {
  if (!value || typeof value !== 'object') return null;
  const config = value as AiConfiguration;
  return (config.provider in models && models[config.provider as Provider].includes(config.model) && typeof config.apiKey === 'string' && config.apiKey.trim().length >= 8) ? { ...config, provider: config.provider as Provider, apiKey: config.apiKey.trim() } : null;
}
export async function getPublicSettings(userId: string) {
  const setting = await prisma.userAiSetting.findUnique({ where: { userId } });
  return setting ? { provider: setting.provider, model: setting.selectedModel, apiKeyLast4: setting.apiKeyLast4 } : null;
}
export async function saveSettings(userId: string, config: AiConfiguration) {
  await prisma.userAiSetting.upsert({ where: { userId }, create: { userId, provider: config.provider, selectedModel: config.model, encryptedApiKey: encrypt(config.apiKey), apiKeyLast4: config.apiKey.slice(-4) }, update: { provider: config.provider, selectedModel: config.model, encryptedApiKey: encrypt(config.apiKey), apiKeyLast4: config.apiKey.slice(-4) } });
  return getPublicSettings(userId);
}
export async function testConnection(config: AiConfiguration) {
  const response = await fetch(`${urls[config.provider]}/chat/completions`, { method: 'POST', headers: { Authorization: `Bearer ${config.apiKey}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ model: config.model, messages: [{ role: 'user', content: 'Reply OK.' }], max_tokens: 16, stream: false }), signal: AbortSignal.timeout(15_000) });
  if (!response.ok) throw new Error(`AI 服务请求失败（HTTP ${response.status}）。`);
}
export async function getStoredConfiguration(userId: string): Promise<AiConfiguration | null> {
  const setting = await prisma.userAiSetting.findUnique({ where: { userId } });
  return setting ? { provider: setting.provider as Provider, model: setting.selectedModel, apiKey: decrypt(setting.encryptedApiKey) } : null;
}
