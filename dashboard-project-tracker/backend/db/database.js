const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { DatabaseSync } = require('node:sqlite');

const SCHEMA_PATH = path.join(__dirname, 'schema.sqlite.sql');

/**
 * Menghasilkan UUID v4 standar.
 */
function generateId() {
  return crypto.randomUUID();
}

/**
 * Menginisialisasi koneksi SQLite (node:sqlite built-in) dan menerapkan skema tabel otomatis.
 * Mendukung path file lokal maupun ':memory:' untuk pengujian otomatis.
 */
function createDatabase(dbPath) {
  const resolvedPath =
    dbPath ||
    process.env.DB_PATH ||
    path.join(__dirname, 'habitflow.db');

  if (resolvedPath !== ':memory:') {
    const dir = path.dirname(path.resolve(resolvedPath));
    fs.mkdirSync(dir, { recursive: true });
  }

  const db = new DatabaseSync(resolvedPath);
  db.exec('PRAGMA foreign_keys = ON;');
  if (resolvedPath !== ':memory:') {
    db.exec('PRAGMA journal_mode = WAL;');
  }

  const schemaSql = fs.readFileSync(SCHEMA_PATH, 'utf8');
  db.exec(schemaSql);

  return db;
}

/**
 * Menjalankan fungsi callback di dalam transaksi SQLite atomik.
 */
function runTransaction(db, fn) {
  db.exec('BEGIN IMMEDIATE');
  try {
    const result = fn();
    db.exec('COMMIT');
    return result;
  } catch (err) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // Abaikan jika transaksi sudah dibatalkan
    }
    throw err;
  }
}

/**
 * Mengembalikan tanggal hari ini (YYYY-MM-DD) berdasarkan zona waktu pengguna.
 */
function getTodayInTimezone(timeZone = 'Asia/Jakarta', referenceDate = new Date()) {
  let validTz = timeZone || 'Asia/Jakarta';
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: validTz }).format(referenceDate);
  } catch {
    validTz = 'Asia/Jakarta';
  }

  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: validTz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(referenceDate);

  const year = parts.find((p) => p.type === 'year').value;
  const month = parts.find((p) => p.type === 'month').value;
  const day = parts.find((p) => p.type === 'day').value;
  return `${year}-${month}-${day}`;
}

/**
 * Menambah atau mengurangi hari pada string tanggal YYYY-MM-DD dengan aman (tanpa bug DST).
 */
function addDays(dateStr, deltaDays) {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + deltaDays));
  const yy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(dt.getUTCDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

/**
 * Mengembalikan ISO weekday dari string tanggal YYYY-MM-DD:
 * 1 = Senin, 2 = Selasa, ..., 7 = Minggu.
 */
function getIsoWeekday(dateStr) {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  const day = dt.getUTCDay(); // 0 = Minggu .. 6 = Sabtu
  return day === 0 ? 7 : day;
}

/**
 * Mengembalikan tanggal hari Senin pada minggu yang sama untuk suatu YYYY-MM-DD.
 */
function getWeekStart(dateStr) {
  const weekday = getIsoWeekday(dateStr);
  return addDays(dateStr, -(weekday - 1));
}

/**
 * Menghitung selisih hari (dateB - dateA) antara dua string YYYY-MM-DD.
 */
function diffDays(dateA, dateB) {
  const [y1, m1, d1] = dateA.split('-').map(Number);
  const [y2, m2, d2] = dateB.split('-').map(Number);
  const utcA = Date.UTC(y1, m1 - 1, d1);
  const utcB = Date.UTC(y2, m2 - 1, d2);
  return Math.round((utcB - utcA) / 86400000);
}

/**
 * Helper aman untuk parse JSON array dari kolom SQLite.
 */
function safeJsonParse(str, fallback) {
  if (typeof str !== 'string') return fallback;
  try {
    return JSON.parse(str);
  } catch {
    return fallback;
  }
}

module.exports = {
  createDatabase,
  runTransaction,
  generateId,
  getTodayInTimezone,
  addDays,
  getIsoWeekday,
  getWeekStart,
  diffDays,
  safeJsonParse,
};
