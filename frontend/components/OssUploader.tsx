'use client';

import { useEffect, useRef, useState } from 'react';
import { Upload, X } from 'lucide-react';

import { API_BASE_URL, authenticatedApiFetch, getAuthToken } from '@/features/auth/auth.api';

interface OssUploaderProps {
  value: string;
  onChange: (url: string) => void;
  onDurationChange?: (duration: number) => void;
}

/** 管理员上传文章音频；数据库仅保存私有 OSS 对象标识。 */
export default function OssUploader({ value, onChange, onDurationChange }: OssUploaderProps) {
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [previewUrl, setPreviewUrl] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!value) {
      setPreviewUrl('');
      return;
    }
    if (!value.startsWith('oss://')) {
      setPreviewUrl(value);
      return;
    }
    void authenticatedApiFetch(`/admin/oss/signed-url?audioUrl=${encodeURIComponent(value)}`)
      .then(async (response) => response.ok ? response.json() as Promise<{ url: string }> : null)
      .then((payload) => setPreviewUrl(payload?.url || ''))
      .catch(() => setPreviewUrl(''));
  }, [value]);

  async function handleFileSelect(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;

    const extension = file.name.split('.').pop()?.toLowerCase();
    if (!extension || !['mp3', 'wav', 'ogg', 'aac', 'm4a'].includes(extension)) {
      alert('请选择 MP3、WAV、OGG、AAC 或 M4A 音频。');
      return;
    }
    if (file.size > 50 * 1024 * 1024) {
      alert('音频文件不能超过 50MB。');
      return;
    }

    try {
      const duration = await new Promise<number>((resolve, reject) => {
        const audio = document.createElement('audio');
        const localUrl = URL.createObjectURL(file);
        audio.onloadedmetadata = () => { URL.revokeObjectURL(localUrl); resolve(audio.duration); };
        audio.onerror = () => { URL.revokeObjectURL(localUrl); reject(new Error('无法读取音频时长')); };
        audio.src = localUrl;
      });
      onDurationChange?.(Math.round(duration));
    } catch {
      // 读取不到元数据不妨碍上传，保存文章时会用阅读时长兜底。
    }

    setUploading(true);
    setProgress(0);
    const xhr = new XMLHttpRequest();
    xhr.upload.onprogress = (progressEvent) => {
      if (progressEvent.lengthComputable) setProgress(Math.round((progressEvent.loaded / progressEvent.total) * 100));
    };
    xhr.onload = () => {
      setUploading(false);
      if (xhr.status >= 200 && xhr.status < 300) {
        const payload = JSON.parse(xhr.responseText) as { audioUrl: string; url: string };
        onChange(payload.audioUrl);
        setPreviewUrl(payload.url);
      } else {
        const response = JSON.parse(xhr.responseText || '{}') as { message?: string };
        alert(`上传失败：${response.message || '未知错误'}`);
      }
    };
    xhr.onerror = () => { setUploading(false); alert('上传失败，请检查网络连接。'); };
    xhr.open('POST', `${API_BASE_URL}/admin/oss/upload`);
    const token = getAuthToken();
    if (token) xhr.setRequestHeader('Authorization', `Bearer ${token}`);
    xhr.setRequestHeader('Content-Type', file.type || 'application/octet-stream');
    xhr.setRequestHeader('X-Filename', file.name);
    xhr.send(file);
  }

  return (
    <div>
      <div className="flex items-center gap-3">
        <input ref={fileInputRef} type="file" accept="audio/*" className="hidden" disabled={uploading} onChange={handleFileSelect} />
        <button type="button" disabled={uploading} onClick={() => fileInputRef.current?.click()} className="flex items-center px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed">
          <Upload className="w-4 h-4 mr-2" />{uploading ? '上传中…' : '上传音频'}
        </button>
        {value && <button type="button" onClick={() => { onChange(''); if (fileInputRef.current) fileInputRef.current.value = ''; }} className="flex items-center px-3 py-2 text-red-600 hover:bg-red-50 rounded-lg"><X className="w-4 h-4 mr-1" />清除</button>}
      </div>
      {uploading && <div className="flex-1 mt-3"><div className="w-full bg-gray-200 rounded-full h-2"><div className="bg-blue-600 h-2 rounded-full transition-all duration-300" style={{ width: `${progress}%` }} /></div><p className="text-sm text-gray-500 mt-1">{progress}%</p></div>}
      {value && <div className="mt-3"><p className="text-sm text-gray-600 mb-2">当前音频：</p>{previewUrl && <audio controls className="w-full max-w-md"><source src={previewUrl} />您的浏览器不支持音频播放</audio>}<p className="text-xs text-gray-400 mt-1 break-all">{value}</p></div>}
    </div>
  );
}
