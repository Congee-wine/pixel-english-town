import type { AuthResponse } from './auth.types';

const TOKEN_KEY = 'pixel-english-town-token';
export const API_BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL || 'http://localhost:4000/api/v1';

async function request<T>(path: string, options: RequestInit): Promise<T> {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    headers: { 'Content-Type': 'application/json', ...options.headers },
  });
  const data = (await response.json().catch(() => null)) as { message?: string } | null;
  if (!response.ok) throw new Error(data?.message || '请求失败，请稍后重试。');
  return data as T;
}

export function getAuthToken(): string | null {
  return typeof window === 'undefined' ? null : window.localStorage.getItem(TOKEN_KEY);
}

export function saveAuthToken(token: string): void {
  window.localStorage.setItem(TOKEN_KEY, token);
}

export function clearAuthToken(): void {
  window.localStorage.removeItem(TOKEN_KEY);
}

/** 供已登录功能调用 Express 接口，自动附带当前 JWT。 */
export function authenticatedApiFetch(path: string, options: RequestInit = {}): Promise<Response> {
  const token = getAuthToken();
  return fetch(`${API_BASE_URL}${path}`, {
    ...options,
    headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...options.headers },
  });
}

export async function login(input: { email: string; password: string }): Promise<AuthResponse> {
  return request<AuthResponse>('/auth/login', { method: 'POST', body: JSON.stringify(input) });
}

export async function register(input: { email: string; password: string; name?: string }): Promise<AuthResponse> {
  return request<AuthResponse>('/auth/register', { method: 'POST', body: JSON.stringify(input) });
}

export async function getCurrentUser() {
  const token = getAuthToken();
  if (!token) return null;
  const data = await request<{ user: AuthResponse['user'] }>('/auth/me', {
    method: 'GET',
    headers: { Authorization: `Bearer ${token}` },
  });
  return data.user;
}
