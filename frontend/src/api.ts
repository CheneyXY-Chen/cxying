const BASE = '/api';

export function getToken(): string | null {
  return localStorage.getItem('token');
}

export function setToken(token: string) {
  localStorage.setItem('token', token);
}

export function clearToken() {
  localStorage.removeItem('token');
}

export function isAuthenticated(): boolean {
  return !!getToken();
}

async function request(path: string, options: RequestInit = {}) {
  const token = getToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string> || {}),
  };
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }
  const res = await fetch(`${BASE}${path}`, { ...options, headers });
  if (res.status === 401) {
    clearToken();
    window.location.hash = '#login';
    throw new Error('Unauthorized');
  }
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.detail || `HTTP ${res.status}`);
  }
  return res.json();
}

export async function login(username: string, password: string) {
  return request('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ username, password }),
  });
}

export async function register(username: string, password: string, captcha_id: string, captcha_answer: string) {
  return request('/auth/register', {
    method: 'POST',
    body: JSON.stringify({ username, password, captcha_id, captcha_answer }),
  });
}

export async function getCaptcha() {
  return request('/captcha');
}

export async function getMe() {
  return request('/auth/me');
}

export async function fetchItems() {
  return request('/items');
}

export async function createItem(name: string, description: string) {
  return request('/items', {
    method: 'POST',
    body: JSON.stringify({ name, description }),
  });
}

export async function deleteItem(id: number) {
  return request(`/items/${id}`, { method: 'DELETE' });
}
