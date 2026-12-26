require('dotenv').config();
const express = require('express');
const cors = require('cors');
const { createDatabase } = require('./db/database');
const { createAuthMiddleware } = require('./middleware/auth');
const { createAuthRouter } = require('./routes/auth');
const { createGoalsRouter } = require('./routes/goals');
const { createHabitsRouter } = require('./routes/habits');
const { createInsightsRouter } = require('./routes/insights');
const { createExportRouter } = require('./routes/export');

/**
 * Factory Express app yang menerima instance SQLite database (mendukung in-memory DB untuk pengujian).
 */
function createApp(dbInstance) {
  const db = dbInstance || createDatabase();
  const app = express();

  const allowedOrigins = (process.env.CORS_ORIGIN || '*')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  app.use(
    cors({
      origin: (origin, callback) => {
        if (!origin || allowedOrigins.includes('*') || allowedOrigins.includes(origin)) {
          return callback(null, true);
        }
        // Izinkan localhost port apa pun selama pengembangan lokal
        if (/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)) {
          return callback(null, true);
        }
        return callback(new Error('Origin tidak diizinkan oleh CORS'));
      },
      credentials: true,
    })
  );

  app.use(express.json({ limit: '1mb' }));

  const requireAuth = createAuthMiddleware(db);

  // Healthcheck
  app.get('/api/health', (req, res) => {
    res.json({
      status: 'ok',
      service: 'habitflow-backend',
      timestamp: new Date().toISOString(),
    });
  });

  // Registrasi REST Routes
  app.use('/api/auth', createAuthRouter(db, requireAuth));
  app.use('/api/goals', createGoalsRouter(db, requireAuth));
  app.use('/api/habits', createHabitsRouter(db, requireAuth));
  app.use('/api/insights', createInsightsRouter(db, requireAuth));
  app.use('/api/export', createExportRouter(db, requireAuth));

  // Fallback 404 JSON
  app.use('/api/*', (req, res) => {
    res.status(404).json({ error: `Endpoint tidak ditemukan: ${req.method} ${req.originalUrl}` });
  });

  // Global error handler
  app.use((err, req, res, _next) => {
    console.error('[HabitFlow API Error]', err);
    res.status(err.status || 500).json({
      error: err.message || 'Terjadi kesalahan internal pada server.',
    });
  });

  app.locals.db = db;
  return app;
}

if (require.main === module) {
  const PORT = Number(process.env.PORT || 4000);
  const db = createDatabase();
  const app = createApp(db);

  app.listen(PORT, () => {
    console.log(`HabitFlow Backend API berjalan di http://localhost:${PORT}`);
    console.log(`Healthcheck: http://localhost:${PORT}/api/health`);
  });
}

module.exports = { createApp };
