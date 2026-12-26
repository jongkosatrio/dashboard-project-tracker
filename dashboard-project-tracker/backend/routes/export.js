const express = require('express');
const { safeJsonParse } = require('../db/database');

function escapeCsvCell(val) {
  if (val === null || val === undefined) return '';
  const str = String(val);
  if (str.includes(',') || str.includes('"') || str.includes('\n') || str.includes('\r')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function createExportRouter(db, requireAuth) {
  const router = express.Router();
  router.use(requireAuth);

  // GET /api/export?format=json|csv
  router.get('/', (req, res, next) => {
    try {
      const format = String(req.query.format || 'json').toLowerCase();

      const goals = db
        .prepare('SELECT * FROM goals WHERE user_id = ? ORDER BY created_at DESC')
        .all(req.user.id);

      const milestones = db
        .prepare(
          `SELECT m.* FROM milestones m
           JOIN goals g ON g.id = m.goal_id
           WHERE g.user_id = ?
           ORDER BY m.goal_id, m.order_index ASC`
        )
        .all(req.user.id);

      const habits = db
        .prepare('SELECT * FROM habits WHERE user_id = ? ORDER BY created_at DESC')
        .all(req.user.id)
        .map((h) => ({
          ...h,
          frequency_days: safeJsonParse(h.frequency_days, [1, 2, 3, 4, 5, 6, 7]),
          is_archived: Boolean(h.is_archived),
        }));

      const logs = db
        .prepare(
          `SELECT hl.*, h.title AS habit_title, h.category AS habit_category, h.unit AS habit_unit, g.title AS goal_title
           FROM habit_logs hl
           JOIN habits h ON h.id = hl.habit_id
           LEFT JOIN goals g ON g.id = h.goal_id
           WHERE h.user_id = ?
           ORDER BY hl.log_date DESC, h.title ASC`
        )
        .all(req.user.id);

      const badges = db
        .prepare('SELECT badge_code, awarded_at FROM user_badges WHERE user_id = ?')
        .all(req.user.id);

      if (format === 'csv') {
        const headers = [
          'tanggal',
          'kebiasaan',
          'kategori',
          'target_tertaut',
          'nilai_tercapai',
          'satuan',
          'selesai',
          'streak_freeze',
          'catatan_refleksi',
        ];
        const lines = [headers.join(',')];
        for (const row of logs) {
          lines.push(
            [
              row.log_date,
              row.habit_title,
              row.habit_category,
              row.goal_title || '',
              row.value_achieved,
              row.habit_unit || '',
              row.is_completed ? 'Ya' : 'Tidak',
              row.is_frozen ? 'Ya' : 'Tidak',
              row.notes || '',
            ]
              .map(escapeCsvCell)
              .join(',')
          );
        }

        const csvContent = '\uFEFF' + lines.join('\n');
        res.setHeader('Content-Type', 'text/csv; charset=utf-8');
        res.setHeader('Content-Disposition', 'attachment; filename="habitflow-export.csv"');
        return res.send(csvContent);
      }

      const payload = {
        exported_at: new Date().toISOString(),
        profile: req.user,
        goals,
        milestones: milestones.map((m) => ({ ...m, is_completed: Boolean(m.is_completed) })),
        habits,
        habit_logs: logs.map((l) => ({
          id: l.id,
          habit_id: l.habit_id,
          habit_title: l.habit_title,
          log_date: l.log_date,
          value_achieved: Number(l.value_achieved || 0),
          is_completed: Boolean(l.is_completed),
          is_frozen: Boolean(l.is_frozen),
          notes: l.notes || '',
          created_at: l.created_at,
        })),
        badges,
      };

      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="habitflow-export.json"');
      return res.json(payload);
    } catch (err) {
      return next(err);
    }
  });

  return router;
}

module.exports = { createExportRouter };
