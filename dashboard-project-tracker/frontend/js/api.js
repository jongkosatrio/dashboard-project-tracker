import { API_BASE_URL } from './config.js';

const TOKEN_KEY = 'habitflow_token';
const QUEUE_KEY = 'habitflow_offline_queue';
const CACHE_PREFIX = 'habitflow_cache_';

export function getAuthToken() {
  return localStorage.getItem(TOKEN_KEY);
}

export function setAuthToken(token) {
  if (token) {
    localStorage.setItem(TOKEN_KEY, token);
  } else {
    localStorage.removeItem(TOKEN_KEY);
  }
}

export function getOfflineQueue() {
  try {
    return JSON.parse(localStorage.getItem(QUEUE_KEY) || '[]');
  } catch {
    return [];
  }
}

function saveOfflineQueue(queue) {
  localStorage.setItem(QUEUE_KEY, JSON.stringify(queue));
}

export function readCache(key) {
  try {
    const raw = localStorage.getItem(CACHE_PREFIX + key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function writeCache(key, data) {
  try {
    localStorage.setItem(CACHE_PREFIX + key, JSON.stringify(data));
  } catch {
    // Abaikan jika kuota localStorage penuh
  }
}

export function clearUserCache() {
  Object.keys(localStorage).forEach((k) => {
    if (k.startsWith(CACHE_PREFIX) || k === QUEUE_KEY) {
      localStorage.removeItem(k);
    }
  });
}

/**
 * Wrapper fetch dengan autentikasi Bearer JWT, cache baca offline, dan antrean mutasi offline.
 */
export async function apiRequest(path, options = {}) {
  const {
    method = 'GET',
    body = undefined,
    cacheKey = null,
    queueable = false,
  } = options;

  const token = getAuthToken();
  const headers = {
    ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };

  try {
    const response = await fetch(`${API_BASE_URL}${path}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });

    const contentType = response.headers.get('content-type') || '';
    const data = contentType.includes('application/json')
      ? await response.json()
      : await response.text();

    if (!response.ok) {
      const err = new Error(data?.error || `Permintaan gagal (${response.status})`);
      err.status = response.status;
      throw err;
    }

    if (method === 'GET' && cacheKey) {
      writeCache(cacheKey, data);
    }

    return data;
  } catch (err) {
    // Jika error dari HTTP response (mis. 400/401/404), teruskan langsung
    if (err.status) throw err;

    // Mode Offline-First: kembalikan cache lokal untuk GET
    if (method === 'GET' && cacheKey) {
      const cached = readCache(cacheKey);
      if (cached) {
        return { ...cached, _fromOfflineCache: true };
      }
    }

    // Mode Offline-First: simpan check-in ke antrean untuk disinkronkan saat online kembali
    if (queueable && method !== 'GET') {
      const queue = getOfflineQueue();
      queue.push({
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        path,
        method,
        body,
        queuedAt: new Date().toISOString(),
      });
      saveOfflineQueue(queue);
      return { _queuedOffline: true, queuedCount: queue.length };
    }

    throw new Error('Tidak dapat terhubung ke server backend. Pastikan server API berjalan atau cek koneksi Anda.');
  }
}

/**
 * Menyinkronkan semua aksi offline yang tertunda ke server backend saat koneksi kembali aktif.
 */
export async function syncOfflineQueue() {
  const queue = getOfflineQueue();
  if (queue.length === 0) return { synced: 0, remaining: 0 };

  const remaining = [];
  let synced = 0;

  for (const item of queue) {
    try {
      await apiRequest(item.path, {
        method: item.method,
        body: item.body,
        queueable: false,
      });
      synced += 1;
    } catch (err) {
      if (!err.status) {
        remaining.push(item);
      }
    }
  }

  saveOfflineQueue(remaining);
  return { synced, remaining: remaining.length };
}

/**
 * Mengunduh file ekspor (CSV / JSON) secara terautentikasi dari backend.
 */
export async function downloadExportFile(format = 'json') {
  const token = getAuthToken();
  const res = await fetch(`${API_BASE_URL}/export?format=${encodeURIComponent(format)}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!res.ok) {
    throw new Error('Gagal mengekspor data dari server.');
  }
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = format === 'csv' ? 'habitflow-export.csv' : 'habitflow-export.json';
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
