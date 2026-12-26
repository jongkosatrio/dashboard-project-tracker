const express = require('express');
const { generateId, getTodayInTimezone, diffDays, runTransaction } = require('../db/database');
const { recalculateGoalProgress, evaluateAndAwardBadges } = require('../services/progressService');

function formatGoalResponse(db, goalRow, timeZone) {
  const milestones = db
    .prepare('SELECT * FROM milestones WHERE goal_id = ? ORDER BY order_index ASC, id ASC')
    .all(goalRow.id)
    .map((m) => ({
      ...m,
      is_completed: Boolean(m.is_completed),
    }));

  const linkedHabits = db
    .prepare(
      'SELECT id, title, type, target_per_day, unit, current_streak, is_archived FROM habits WHERE goal_id = ?'
    )
    .all(goalRow.id)
    .map((h) => ({
      ...h,
      is_archived: Boolean(h.is_archived),
    }));

  let progressPercent = 0;
  if (goalRow.target_value !== null && Number(goalRow.target_value) > 0) {
    progressPercent = Math.min(
      100,
      Math.round((Number(goalRow.current_value || 0) / Number(goalRow.target_value)) * 100)
    );
  } else if (milestones.length > 0) {
    const done = milestones.filter((m) => m.is_completed).length;
    progressPercent = Math.round((done / milestones.length) * 100);
  } else if (goalRow.status === 'completed') {
    progressPercent = 100;
  }

  let daysRemaining = null;
  if (goalRow.deadline) {
    const today = getTodayInTimezone(timeZone);
    daysRemaining = diffDays(today, goalRow.deadline);
  }

  return {
    ...goalRow,
    target_value: goalRow.target_value !== null ? Number(goalRow.target_value) : null,
    current_value: Number(goalRow.current_value || 0),
    progress_percent: progressPercent,
    days_remaining: daysRemaining,
    milestones,
    linked_habits: linkedHabits,
  };
}

function createGoalsRouter(db, requireAuth) {
  const router = express.Router();
  router.use(requireAuth);

  // GET /api/goals
  router.get('/', (req, res, next) => {
    try {
      const { status } = req.query;
      let rows;
      if (status && ['active', 'completed', 'archived'].includes(status)) {
        rows = db
          .prepare('SELECT * FROM goals WHERE user_id = ? AND status = ? ORDER BY created_at DESC')
          .all(req.user.id, status);
      } else {
        rows = db
          .prepare('SELECT * FROM goals WHERE user_id = ? ORDER BY created_at DESC')
          .all(req.user.id);
      }

      const goals = rows.map((row) => formatGoalResponse(db, row, req.user.timezone));
      return res.json({ goals });
    } catch (err) {
      return next(err);
    }
  });

  // POST /api/goals
  router.post('/', (req, res, next) => {
    try {
      const {
        title,
        description = null,
        category = 'Pengembangan Diri',
        target_value = null,
        current_value = 0,
        unit = null,
        deadline = null,
        milestones = [],
      } = req.body || {};

      if (!title || !String(title).trim()) {
        return res.status(400).json({ error: 'Judul target wajib diisi.' });
      }

      const goalId = generateId();
      const parsedTarget = target_value !== null && target_value !== '' ? Number(target_value) : null;
      const parsedCurrent = Number(current_value || 0);

      runTransaction(db, () => {
        db.prepare(
          `INSERT INTO goals (id, user_id, title, description, category, target_value, current_value, unit, deadline, status)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'active')`
        ).run(
          goalId,
          req.user.id,
          String(title).trim(),
          description ? String(description).trim() : null,
          String(category || 'Pengembangan Diri').trim(),
          parsedTarget,
          parsedCurrent,
          unit ? String(unit).trim() : null,
          deadline || null
        );

        if (Array.isArray(milestones)) {
          milestones.forEach((m, idx) => {
            const mTitle = typeof m === 'string' ? m : m?.title;
            if (mTitle && String(mTitle).trim()) {
              db.prepare(
                'INSERT INTO milestones (id, goal_id, title, is_completed, order_index) VALUES (?, ?, ?, ?, ?)'
              ).run(generateId(), goalId, String(mTitle).trim(), m?.is_completed ? 1 : 0, idx);
            }
          });
        }
      });

      recalculateGoalProgress(db, goalId);
      const goalRow = db.prepare('SELECT * FROM goals WHERE id = ?').get(goalId);
      return res.status(201).json({ goal: formatGoalResponse(db, goalRow, req.user.timezone) });
    } catch (err) {
      return next(err);
    }
  });

  // PUT /api/goals/:id
  router.put('/:id', (req, res, next) => {
    try {
      const existing = db
        .prepare('SELECT * FROM goals WHERE id = ? AND user_id = ?')
        .get(req.params.id, req.user.id);
      if (!existing) {
        return res.status(404).json({ error: 'Target tidak ditemukan.' });
      }

      const {
        title,
        description,
        category,
        target_value,
        current_value,
        unit,
        deadline,
        status,
      } = req.body || {};

      const nextStatus =
        status && ['active', 'completed', 'archived'].includes(status)
          ? status
          : existing.status;

      db.prepare(
        `UPDATE goals
         SET title = ?, description = ?, category = ?, target_value = ?, current_value = ?, unit = ?, deadline = ?, status = ?
         WHERE id = ? AND user_id = ?`
      ).run(
        title !== undefined ? String(title).trim() || existing.title : existing.title,
        description !== undefined ? (description ? String(description).trim() : null) : existing.description,
        category !== undefined ? String(category).trim() || existing.category : existing.category,
        target_value !== undefined
          ? target_value === null || target_value === ''
            ? null
            : Number(target_value)
          : existing.target_value,
        current_value !== undefined ? Number(current_value) : existing.current_value,
        unit !== undefined ? (unit ? String(unit).trim() : null) : existing.unit,
        deadline !== undefined ? deadline || null : existing.deadline,
        nextStatus,
        existing.id,
        req.user.id
      );

      if (nextStatus !== 'archived' && current_value === undefined) {
        recalculateGoalProgress(db, existing.id);
      }
      const badgeResult = evaluateAndAwardBadges(db, req.user.id);
      const updated = db.prepare('SELECT * FROM goals WHERE id = ?').get(existing.id);

      return res.json({
        goal: formatGoalResponse(db, updated, req.user.timezone),
        newly_awarded_badges: badgeResult.newly_awarded,
      });
    } catch (err) {
      return next(err);
    }
  });

  // DELETE /api/goals/:id
  router.delete('/:id', (req, res, next) => {
    try {
      const result = db
        .prepare('DELETE FROM goals WHERE id = ? AND user_id = ?')
        .run(req.params.id, req.user.id);
      if (result.changes === 0) {
        return res.status(404).json({ error: 'Target tidak ditemukan.' });
      }
      return res.json({ deleted: true, id: req.params.id });
    } catch (err) {
      return next(err);
    }
  });

  // POST /api/goals/:id/milestones
  router.post('/:id/milestones', (req, res, next) => {
    try {
      const goal = db
        .prepare('SELECT * FROM goals WHERE id = ? AND user_id = ?')
        .get(req.params.id, req.user.id);
      if (!goal) {
        return res.status(404).json({ error: 'Target tidak ditemukan.' });
      }

      const { title } = req.body || {};
      if (!title || !String(title).trim()) {
        return res.status(400).json({ error: 'Judul tonggak pencapaian (milestone) wajib diisi.' });
      }

      const maxOrder = db
        .prepare('SELECT COALESCE(MAX(order_index), -1) AS mx FROM milestones WHERE goal_id = ?')
        .get(goal.id).mx;

      const milestoneId = generateId();
      db.prepare(
        'INSERT INTO milestones (id, goal_id, title, is_completed, order_index) VALUES (?, ?, ?, 0, ?)'
      ).run(milestoneId, goal.id, String(title).trim(), Number(maxOrder) + 1);

      recalculateGoalProgress(db, goal.id);
      const updatedGoal = db.prepare('SELECT * FROM goals WHERE id = ?').get(goal.id);
      const milestone = db.prepare('SELECT * FROM milestones WHERE id = ?').get(milestoneId);

      return res.status(201).json({
        milestone: { ...milestone, is_completed: Boolean(milestone.is_completed) },
        goal: formatGoalResponse(db, updatedGoal, req.user.timezone),
      });
    } catch (err) {
      return next(err);
    }
  });

  // PATCH /api/goals/:id/milestones/:milestoneId
  router.patch('/:id/milestones/:milestoneId', (req, res, next) => {
    try {
      const goal = db
        .prepare('SELECT * FROM goals WHERE id = ? AND user_id = ?')
        .get(req.params.id, req.user.id);
      if (!goal) {
        return res.status(404).json({ error: 'Target tidak ditemukan.' });
      }

      const milestone = db
        .prepare('SELECT * FROM milestones WHERE id = ? AND goal_id = ?')
        .get(req.params.milestoneId, goal.id);
      if (!milestone) {
        return res.status(404).json({ error: 'Milestone tidak ditemukan.' });
      }

      const { title, is_completed, order_index } = req.body || {};
      const nextCompleted =
        is_completed !== undefined ? (is_completed ? 1 : 0) : milestone.is_completed;

      db.prepare(
        'UPDATE milestones SET title = ?, is_completed = ?, order_index = ? WHERE id = ?'
      ).run(
        title !== undefined ? String(title).trim() || milestone.title : milestone.title,
        nextCompleted,
        order_index !== undefined ? Number(order_index) : milestone.order_index,
        milestone.id
      );

      // Tambah poin jika milestone baru selesai
      if (milestone.is_completed === 0 && nextCompleted === 1) {
        db.prepare('UPDATE users SET points = points + 20 WHERE id = ?').run(req.user.id);
      }

      recalculateGoalProgress(db, goal.id);
      const badgeResult = evaluateAndAwardBadges(db, req.user.id);
      const updatedGoal = db.prepare('SELECT * FROM goals WHERE id = ?').get(goal.id);

      return res.json({
        goal: formatGoalResponse(db, updatedGoal, req.user.timezone),
        newly_awarded_badges: badgeResult.newly_awarded,
      });
    } catch (err) {
      return next(err);
    }
  });

  // DELETE /api/goals/:id/milestones/:milestoneId
  router.delete('/:id/milestones/:milestoneId', (req, res, next) => {
    try {
      const goal = db
        .prepare('SELECT * FROM goals WHERE id = ? AND user_id = ?')
        .get(req.params.id, req.user.id);
      if (!goal) {
        return res.status(404).json({ error: 'Target tidak ditemukan.' });
      }

      const result = db
        .prepare('DELETE FROM milestones WHERE id = ? AND goal_id = ?')
        .run(req.params.milestoneId, goal.id);
      if (result.changes === 0) {
        return res.status(404).json({ error: 'Milestone tidak ditemukan.' });
      }

      recalculateGoalProgress(db, goal.id);
      const updatedGoal = db.prepare('SELECT * FROM goals WHERE id = ?').get(goal.id);
      return res.json({
        deleted: true,
        goal: formatGoalResponse(db, updatedGoal, req.user.timezone),
      });
    } catch (err) {
      return next(err);
    }
  });

  return router;
}

module.exports = { createGoalsRouter, formatGoalResponse };
