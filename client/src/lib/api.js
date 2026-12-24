const API_BASE = import.meta.env.VITE_API_BASE_URL || '/api';

export function getAdminToken() {
  return localStorage.getItem('vc_admin_token') || '';
}

export function setAdminToken(token) {
  if (token) localStorage.setItem('vc_admin_token', token);
  else localStorage.removeItem('vc_admin_token');
}

export async function apiRequest(path, { method = 'GET', body, auth = false, isFormData = false } = {}) {
  const headers = {};
  if (body && !isFormData) {
    headers['Content-Type'] = 'application/json';
  }
  if (auth) {
    const token = getAdminToken();
    if (token) headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(`${API_BASE}${path}`, {
    method,
    headers,
    body: body ? (isFormData ? body : JSON.stringify(body)) : undefined
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error || `Request failed (${res.status})`);
    err.status = res.status;
    err.data = data;
    throw err;
  }
  return data;
}
