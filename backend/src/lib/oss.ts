import OSS from 'ali-oss';

function requiredOss(name: 'OSS_SECRET_ID' | 'OSS_SECRET_KEY' | 'OSS_BUCKET' | 'OSS_REGION'): string {
  const value = process.env[name];
  if (!value) throw new Error(`OSS 配置不完整：缺少 ${name}。`);
  return value;
}

export function getOssClient() {
  return new OSS({
    region: requiredOss('OSS_REGION'),
    accessKeyId: requiredOss('OSS_SECRET_ID'),
    accessKeySecret: requiredOss('OSS_SECRET_KEY'),
    authorizationV4: true,
    bucket: requiredOss('OSS_BUCKET'),
    secure: true,
  });
}

export function getOssPublicUrl(key: string): string {
  const baseUrl = process.env.OSS_PUBLIC_BASE_URL?.replace(/\/$/, '');
  if (baseUrl) return `${baseUrl}/${key}`;
  return `https://${requiredOss('OSS_BUCKET')}.${requiredOss('OSS_REGION')}.aliyuncs.com/${key}`;
}

/** 将本项目保存的私有 OSS 音频标识转换为 Object Key。 */
export function getOssAudioKey(audioUrl: string): string | null {
  const prefix = `oss://${requiredOss('OSS_BUCKET')}/`;
  if (!audioUrl.startsWith(prefix)) return null;
  const key = audioUrl.slice(prefix.length);
  return key.startsWith('audio/') && !key.includes('..') ? key : null;
}

/** 私有 Bucket 只向浏览器暴露短时签名链接，不保存或拼接公开地址。 */
export function getOssSignedUrl(key: string, expiresInSeconds = 15 * 60): string {
  return getOssClient().signatureUrl(key, { expires: expiresInSeconds, method: 'GET' });
}

export function getOssAudioStorageUrl(key: string): string {
  return `oss://${requiredOss('OSS_BUCKET')}/${key}`;
}
