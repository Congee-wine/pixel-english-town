import 'dotenv/config';

function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`缺少环境变量：${name}`);
  return value;
}

export const env = {
  port: Number(process.env.API_PORT || 4000),
  databaseUrl: required('DATABASE_URL'),
  redisUrl: required('REDIS_URL'),
  jwtSecret: required('JWT_SECRET'),
  // Socket.IO 通过此密钥调用“进入广场”内部接口；本地开发未配置时临时复用 JWT_SECRET。
  plazaInternalSecret: process.env.PLAZA_INTERNAL_SECRET || required('JWT_SECRET'),
  corsOrigin: process.env.CORS_ORIGIN || 'http://localhost:3000',
};
