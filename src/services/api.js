import AsyncStorage from '@react-native-async-storage/async-storage';

const STORAGE_KEYS = {
  BASE_URL: 'personalTrackerApiUrl',
  AUTH: 'personalTrackerAuth',
};

let baseUrl = (
  process.env.EXPO_PUBLIC_API_BASE_URL || 'http://localhost:3000'
).replace(/\/+$/, '');

let authState = {
  accessToken: null,
  sessionId: null,
  expireOn: null,
};

export async function hasSavedApiBaseUrl() {
  try {
    const savedUrl = await AsyncStorage.getItem(STORAGE_KEYS.BASE_URL);
    return Boolean(savedUrl && savedUrl.trim());
  } catch (_) {
    return false;
  }
}

export async function initApiConfig() {
  let hasSavedBaseUrl = false;
  try {
    const savedUrl = await AsyncStorage.getItem(STORAGE_KEYS.BASE_URL);
    if (savedUrl && savedUrl.trim()) {
      baseUrl = savedUrl.trim().replace(/\/+$/, '');
      hasSavedBaseUrl = true;
    }
    const savedAuth = await AsyncStorage.getItem(STORAGE_KEYS.AUTH);
    if (savedAuth) authState = JSON.parse(savedAuth);
  } catch (_) {}
  return { baseUrl, authState, hasSavedBaseUrl };
}

export function getApiBaseUrl() {
  return baseUrl;
}

export async function setApiBaseUrl(nextUrl) {
  const normalized = String(nextUrl || '').trim().replace(/\/+$/, '');
  if (!/^https?:\/\//i.test(normalized)) {
    throw new Error('API Base URL must start with http:// or https://');
  }
  baseUrl = normalized;
  await AsyncStorage.setItem(STORAGE_KEYS.BASE_URL, baseUrl);
  return baseUrl;
}

export async function saveAuthSession(nextAuth) {
  authState = {
    accessToken: nextAuth?.access_token || nextAuth?.accessToken|| null,
    sessionId: nextAuth?.sessionId || null,
    expireOn: nextAuth?._expire_on || nextAuth?.expireOn|| null,
  };
  try {
    await AsyncStorage.setItem(STORAGE_KEYS.AUTH, JSON.stringify(authState));
  } catch (_) {}
}

export async function clearAuthSession() {
  authState = { accessToken: null, sessionId: null, expireOn: null };
  try {
    await AsyncStorage.removeItem(STORAGE_KEYS.AUTH);
  } catch (_) {}
}

async function tryRefreshToken() {
  if (!authState.accessToken || !authState.sessionId) return false;
  try {
    const res = await fetch(`${baseUrl}/auth/v1/refresh_token`, {
      method: 'GET',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${authState.accessToken}`,
        sessionId: authState.sessionId,
      },
     });
    if (!res.ok) return false;
    const data = await res.json();
    const payload = data?.data || data;
    const nextToken = payload?.access_token || payload?.accessToken || payload?.token;
    if (nextToken) {
      await saveAuthSession({
        access_token: nextToken,
        sessionId: payload.sessionId || authState.sessionId,
        _expire_on: payload._expire_on || authState.expireOn,
      });
      return true;
    }
    return false;
  } catch (_) {
    return false;
  }
}

async function request(path, options = {}, retried = false) {
  const headers = {
    'Content-Type': 'application/json',
    ...(authState.accessToken ? { Authorization: `Bearer ${authState.accessToken}` } : {}),
    ...(authState.sessionId ? { sessionId: authState.sessionId } : {}),
    ...(options.headers || {}),
  };

  const res = await fetch(`${baseUrl}${path}`, {
    ...options,
    headers,
  });

  if (res.status === 401 && !retried && !path.startsWith('/auth/')) {
    const refreshed = await tryRefreshToken();
    if (refreshed) {
      return request(path, options, true);
    }
  }

  let body = null;
  const text = await res.text();
  if (text) {
    try {
      body = JSON.parse(text);
    } catch (_) {
      body = { message: text };
    }
  }

  if (!res.ok) {
    const detail = body?.message || null;
    const errors = Array.isArray(body?.error) ? body.error?.filter(err => err?.message).map((e, i) => (i+1) + '. ' + e.message).join('\n') : body?.error || null;
    const msg = errors ? (detail ? `${detail}\n${errors}` : errors) : detail || `Request failed (${res.status})`;
    const err = new Error(msg);
    err.status = res.status;
    throw err;
  }

  return body;
}

function toQuery(params = {}) {
  const entries = Object.entries(params).filter(
    ([, v]) => v !== undefined && v !== null && v !== ''
  );
  if (!entries.length) return '';
  return (
    '?' +
    entries
      .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`)
      .join('&')
  );
}

// ---------- Auth ----------
export async function signIn(email, password) {
  const res = await request('/auth/v1/sign_in', {
    method: 'POST',
    body: JSON.stringify({ email, password }),
  });
  const data = res?.data || res;
  await saveAuthSession({
    accessToken: data?.access_token,
    sessionId: data?.sessionId,
    _expire_on: data?._expire_on,
  });
  return data;
}

export async function signOut() {
  try {
    await request('/auth/v1/sign_out', { method: 'DELETE' });
  } finally {
    await clearAuthSession();
  }
}

export function changePassword(payload) {
  return request('/api/v1/users/change_password', {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

// ---------- Transactions ----------
export function listTransactions(body = {}) {
  return request('/api/v1/transactions/list', {
    method: 'POST',
    body: JSON.stringify(body),
  });
}

export function createTransaction(payload) {
  return request('/api/v1/transactions', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function updateTransaction(id, payload) {
  return request(`/api/v1/transactions/${encodeURIComponent(id)}`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
}

export function deleteTransaction(id) {
  return request(`/api/v1/transactions/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}

export function getTransactionsSummary(body = {}) {
  return request('/api/v1/transactions/summary', {
    method: 'POST',
    body: JSON.stringify(body),
  });
}

// ---------- Passwords ----------
export function listPasswords(params = {}) {
  return request(`/api/v1/passwords${toQuery(params)}`);
}

export function createPassword(payload) {
  return request('/api/v1/passwords', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function updatePassword(id, payload) {
  return request(`/api/v1/passwords/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export function deletePassword(id) {
  return request(`/api/v1/passwords/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}

// ---------- Lookups ----------
export function listLookups(params = {}) {
  return request(`/api/v1/lookups${toQuery(params)}`);
}

export function createLookup(payload) {
  return request('/api/v1/lookups', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function updateLookup(id, payload) {
  return request(`/api/v1/lookups/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export function deleteLookup(id) {
  return request(`/api/v1/lookups/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}

// ---------- Users (Admin) ----------
export function listUsers(params = {}) {
  return request(`/api/v1/users${toQuery(params)}`);
}

export function createUser(payload) {
  return request('/api/v1/users', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function updateUser(id, payload) {
  return request(`/api/v1/users/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export function updateUserStatus(id, isActive) {
  return request(`/api/v1/users/${encodeURIComponent(id)}/status`, {
    method: 'PATCH',
    body: JSON.stringify({ is_active: Boolean(isActive) }),
  });
}
