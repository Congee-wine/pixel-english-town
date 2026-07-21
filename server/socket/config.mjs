import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

function loadEnvFile() {
  const envPath = join(process.cwd(), '.env');
  if (!existsSync(envPath)) return;
  for (const line of readFileSync(envPath, 'utf8').split('\n')) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const separator = trimmed.indexOf('=');
    if (separator < 1) continue;
    const key = trimmed.slice(0, separator).trim();
    let value = trimmed.slice(separator + 1).trim();
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) value = value.slice(1, -1);
    if (!process.env[key]) process.env[key] = value;
  }
}

loadEnvFile();

function required(name) {
  const value = process.env[name];
  if (!value) throw new Error(`[socket] 缺少环境变量 ${name}`);
  return value;
}

export const config = {
  port: Number(process.env.SOCKET_IO_PORT || 3001),
  redisUrl: process.env.REDIS_URL || 'redis://127.0.0.1:6379',
  jwtSecret: required('JWT_SECRET'),
  plazaInternalSecret: process.env.PLAZA_INTERNAL_SECRET || required('JWT_SECRET'),
  expressApiUrl: process.env.EXPRESS_API_URL || 'http://localhost:4000/api/v1',
  allowedOrigins: (process.env.SOCKET_CORS_ORIGINS || 'http://localhost:3000').split(',').map((value) => value.trim()).filter(Boolean),
};
