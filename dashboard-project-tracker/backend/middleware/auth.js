const jwt = require('jsonwebtoken');
const { safeJsonParse } = require('../db/database');

const JWT_SECRET = process.env.JWT_SECRET || 'habitflow-dev-secret-change-in-production';
const JWT_EXPIRES_IN = '30d';

/**
 * Menandatangani JWT untuk sesi pengguna.
 */
function signToken(user) {
  return jwt.sign(
    { sub: user.id, email: user.email },
    JWT_SECRET,
    { expiresIn: JWT_EXPIRES_IN }
  );
}

/**
 * Memformat baris tabel users menjadi objek profil aman (tanpa password_hash).
 */
function serializeUser(row) {
  if (!row) return null;
  return {
    id: row.id,
    email: row.email,
    name: row.name,
    timezone: row.timezone || 'Asia/Jakarta',
    focus_areas: safeJsonParse(row.focus_areas, []),
    points: Number(row.points || 0),
    streak_freezes_available: Number(row.streak_freezes_available || 0),
    theme: row.theme || 'pastel-light',
    notifications_enabled: Boolean(row.notifications_enabled),
    onboarding_completed: Boolean(row.onboarding_completed),
    created_at: row.created_at,
  };
}

/**
 * Middleware Express untuk memverifikasi Authorization Bearer JWT.
 */
function createAuthMiddleware(db) {
  return function requireAuth(req, res, next) {
    const authHeader = req.headers.authorization || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : null;

    if (!token) {
      return res.status(401).json({
        error: 'Autentikasi diperlukan. Silakan masuk terlebih dahulu.',
      });
    }

    try {
      const payload = jwt.verify(token, JWT_SECRET);
      const userRow = db.prepare('SELECT * FROM users WHERE id = ?').get(payload.sub);
      if (!userRow) {
        return res.status(401).json({
          error: 'Sesi pengguna tidak ditemukan. Silakan masuk kembali.',
        });
      }
      req.user = serializeUser(userRow);
      return next();
    } catch {
      return res.status(401).json({
        error: 'Token tidak valid atau telah kedaluwarsa.',
      });
    }
  };
}

module.exports = {
  signToken,
  serializeUser,
  createAuthMiddleware,
};
