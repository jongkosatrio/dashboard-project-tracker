const express = require('express');
const {
  generateId,
  getTodayInTimezone,
  addDays,
  getWeekStart,
  safeJsonParse,
} = require('../db/database');
const {
  isHabitScheduledOnDate,
  recalculateHabitStreaks,
  recalculateGoalProgress,
  evaluateAndAwardBadges,
} = require('../services/progressService');
const { formatGoalResponse } = require('./goals');

function serializeHabit(row, extra = {}) {
  return {
    id: row.id,
    user_id: row.user_id,
    goal_id: row.goal_id || null,
    goal_title: row.goal_title || null,
    title: row.title,
    category: row.category,
    type: row.type,
    target_per_day: Number(row.target_per_day || 1),
    unit: row.unit || null,
    schedule_type: row.schedule_type || 'daily',
    frequency_days: safeJsonParse(row.frequency_days, [1, 2, 3, 4, 5, 6, 7]),
    weekly_frequency: row.weekly_frequency != null ? Number(row.weekly_frequency) : null,
    time_of_day: row.time_of_day || 'anytime',
    reminder_time: row.reminder_time || null,
    habit_stack_cue: row.habit_stack_cue || null,
    current_streak: Number(row.current_streak || 0),
    longest_streak: Number(row.longest_streak || 0),
    is_archived: Boolean(row.is_archived),
    created_at: row.created_at,
    ...extra,
  };
}

function createHabitsRouter(db, requireAuth) {
  const router = express.Router();
  router.use(requireAuth);

  // GET /api/habits
  router.get('/', (req, res, next) => {
    try {
      const includeArchived = req.query.include_archived === 'true';
      const rows = db
        .prepare(
          `SELECT h.*, g.title AS goal_title
           FROM habits h
           LEFT JOIN goals g ON g.id = h.goal_id
           WHERE h.user_id = ? ${includeArchived ? '' : 'AND h.is_archived = 0'}
           ORDER BY h.created_at DESC`
        )
        .all(req.user.id);

      return res.json({ habits: rows.map((r) => serializeHabit(r)) });
    } catch (err) {
      return next(err);
    }
  });

  // GET /api/habits/today?date=YYYY-MM-DD&time_of_day=all|morning|afternoon|evening|anytime
  router.get('/today', (req, res, next) => {
    try {
      const dateStr =
        req.query.date && /^\d{4}-\d{2}-\d{2}$/.test(req.query.date)
          ? req.query.date
          : getTodayInTimezone(req.user.timezone);
      const timeFilter = req.query.time_of_day || 'all';
      const weekStart = getWeekStart(dateStr);
      const weekEnd = addDays(weekStart, 6);

      const rows = db
        .prepare(
          `SELECT h.*, g.title AS goal_title
           FROM habits h
           LEFT JOIN goals g ON g.id = h.goal_id
           WHERE h.user_id = ? AND h.is_archived = 0
           ORDER BY
             CASE h.time_of_day
               WHEN 'morning' THEN 1
               WHEN 'afternoon' THEN 2
               WHEN 'evening' THEN 3
               ELSE 4
             END,
             h.created_at ASC`
        )
        .all(req.user.id);

      const allEnriched = rows.map((row) => {
        const log = db
          .prepare('SELECT * FROM habit_logs WHERE habit_id = ? AND log_date = ?')
          .get(row.id, dateStr);

        const weekRow = db
          .prepare(
            `SELECT COUNT(*) AS cnt FROM habit_logs
             WHERE habit_id = ? AND is_completed = 1 AND log_date BETWEEN ? AND ?`
          )
          .get(row.id, weekStart, weekEnd);

        const scheduledToday = isHabitScheduledOnDate(row, dateStr);

        return serializeHabit(row, {
          is_scheduled_today: scheduledToday,
          weekly_completed_count: Number(weekRow.cnt || 0),
          today_log: log
            ? {
                id: log.id,
                log_date: log.log_date,
                value_achieved: Number(log.value_achieved || 0),
                is_completed: Boolean(log.is_completed),
                is_frozen: Boolean(log.is_frozen),
                notes: log.notes || '',
              }
            : {
                id: null,
                log_date: dateStr,
                value_achieved: 0,
                is_completed: false,
                is_frozen: false,
                notes: '',
              },
        });
      });

      const scheduledAll = allEnriched.filter((h) => h.is_scheduled_today);
      const completedAll = scheduledAll.filter((h) => h.today_log.is_completed);
      const completionPercent =
        scheduledAll.length > 0
          ? Math.round((completedAll.length / scheduledAll.length) * 100)
          : 0;

      const filteredHabits =
        timeFilter && timeFilter !== 'all'
          ? allEnriched.filter((h) => h.time_of_day === timeFilter)
          : allEnriched;

      return res.json({
        date: dateStr,
        summary: {
          total_scheduled: scheduledAll.length,
          completed_count: completedAll.length,
          completion_percent: completionPercent,
          streak_freezes_available: req.user.streak_freezes_available,
          points: req.user.points,
        },
        habits: filteredHabits,
      });
    } catch (err) {
      return next(err);
    }
  });

  // POST /api/habits
  router.post('/', (req, res, next) => {
    try {
      const {
        title,
        category = 'Kesehatan',
        type = 'boolean',
        target_per_day = 1,
        unit = null,
        goal_id = null,
        schedule_type = 'daily',
        frequency_days = [1, 2, 3, 4, 5, 6, 7],
        weekly_frequency = null,
        time_of_day = 'anytime',
        reminder_time = null,
        habit_stack_cue = null,
      } = req.body || {};

      if (!title || !String(title).trim()) {
        return res.status(400).json({ error: 'Judul kebiasaan wajib diisi.' });
      }
      if (!['boolean', 'numeric', 'timer'].includes(type)) {
        return res.status(400).json({ error: 'Tipe kebiasaan harus boolean, numeric, atau timer.' });
      }
      if (!['daily', 'specific_days', 'weekly_frequency'].includes(schedule_type)) {
        return res.status(400).json({ error: 'Tipe jadwal tidak valid.' });
      }
      if (!['morning', 'afternoon', 'evening', 'anytime'].includes(time_of_day)) {
        return res.status(400).json({ error: 'Waktu pelaksanaan tidak valid.' });
      }

      let validGoalId = null;
      if (goal_id) {
        const goal = db
          .prepare('SELECT id FROM goals WHERE id = ? AND user_id = ?')
          .get(goal_id, req.user.id);
        if (!goal) {
          return res.status(404).json({ error: 'Target yang dipilih tidak ditemukan.' });
        }
        validGoalId = goal.id;
      }

      const id = generateId();
      const parsedTarget = type === 'boolean' ? 1 : Math.max(1, Number(target_per_day || 1));
      const cleanDays = Array.isArray(frequency_days) && frequency_days.length > 0
        ? frequency_days.map(Number).filter((d) => d >= 1 && d <= 7)
        : [1, 2, 3, 4, 5, 6, 7];

      db.prepare(
        `INSERT INTO habits (
          id, user_id, goal_id, title, category, type, target_per_day, unit,
          schedule_type, frequency_days, weekly_frequency, time_of_day, reminder_time, habit_stack_cue
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        id,
        req.user.id,
        validGoalId,
        String(title).trim(),
        String(category || 'Kesehatan').trim(),
        type,
        parsedTarget,
        unit ? String(unit).trim() : type === 'timer' ? 'menit' : null,
        schedule_type,
        JSON.stringify(cleanDays),
        schedule_type === 'weekly_frequency' ? Math.max(1, Math.min(7, Number(weekly_frequency || 3))) : null,
        time_of_day,
        reminder_time || null,
        habit_stack_cue ? String(habit_stack_cue).trim() : null
      );

      evaluateAndAwardBadges(db, req.user.id);

      const created = db
        .prepare(
          `SELECT h.*, g.title AS goal_title
           FROM habits h LEFT JOIN goals g ON g.id = h.goal_id
           WHERE h.id = ?`
        )
        .get(id);

      return res.status(201).json({ habit: serializeHabit(created) });
    } catch (err) {
      return next(err);
    }
  });

  // PUT /api/habits/:id
  router.put('/:id', (req, res, next) => {
    try {
      const existing = db
        .prepare('SELECT * FROM habits WHERE id = ? AND user_id = ?')
        .get(req.params.id, req.user.id);
      if (!existing) {
        return res.status(404).json({ error: 'Kebiasaan tidak ditemukan.' });
      }

      const {
        title,
        category,
        type,
        target_per_day,
        unit,
        goal_id,
        schedule_type,
        frequency_days,
        weekly_frequency,
        time_of_day,
        reminder_time,
        habit_stack_cue,
        is_archived,
      } = req.body || {};

      let nextGoalId = existing.goal_id;
      if (goal_id !== undefined) {
        if (!goal_id) {
          nextGoalId = null;
        } else {
          const goal = db
            .prepare('SELECT id FROM goals WHERE id = ? AND user_id = ?')
            .get(goal_id, req.user.id);
          if (!goal) {
            return res.status(404).json({ error: 'Target yang dipilih tidak ditemukan.' });
          }
          nextGoalId = goal.id;
        }
      }

      const nextType = type && ['boolean', 'numeric', 'timer'].includes(type) ? type : existing.type;
      const nextSchedule =
        schedule_type && ['daily', 'specific_days', 'weekly_frequency'].includes(schedule_type)
          ? schedule_type
          : existing.schedule_type;
      const nextTimeOfDay =
        time_of_day && ['morning', 'afternoon', 'evening', 'anytime'].includes(time_of_day)
          ? time_of_day
          : existing.time_of_day;

      db.prepare(
        `UPDATE habits
         SET title = ?, category = ?, type = ?, target_per_day = ?, unit = ?, goal_id = ?,
             schedule_type = ?, frequency_days = ?, weekly_frequency = ?, time_of_day = ?,
             reminder_time = ?, habit_stack_cue = ?, is_archived = ?
         WHERE id = ? AND user_id = ?`
      ).run(
        title !== undefined ? String(title).trim() || existing.title : existing.title,
        category !== undefined ? String(category).trim() || existing.category : existing.category,
        nextType,
        target_per_day !== undefined ? Math.max(1, Number(target_per_day)) : existing.target_per_day,
        unit !== undefined ? (unit ? String(unit).trim() : null) : existing.unit,
        nextGoalId,
        nextSchedule,
        frequency_days !== undefined
          ? JSON.stringify(Array.isArray(frequency_days) ? frequency_days.map(Number) : [1, 2, 3, 4, 5, 6, 7])
          : existing.frequency_days,
        weekly_frequency !== undefined
          ? weekly_frequency === null
            ? null
            : Number(weekly_frequency)
          : existing.weekly_frequency,
        nextTimeOfDay,
        reminder_time !== undefined ? reminder_time || null : existing.reminder_time,
        habit_stack_cue !== undefined
          ? habit_stack_cue
            ? String(habit_stack_cue).trim()
            : null
          : existing.habit_stack_cue,
        is_archived !== undefined ? (is_archived ? 1 : 0) : existing.is_archived,
        existing.id,
        req.user.id
      );

      if (existing.goal_id && existing.goal_id !== nextGoalId) {
        recalculateGoalProgress(db, existing.goal_id);
      }
      if (nextGoalId) {
        recalculateGoalProgress(db, nextGoalId);
      }

      const updated = db
        .prepare(
          `SELECT h.*, g.title AS goal_title
           FROM habits h LEFT JOIN goals g ON g.id = h.goal_id
           WHERE h.id = ?`
        )
        .get(existing.id);

      return res.json({ habit: serializeHabit(updated) });
    } catch (err) {
      return next(err);
    }
  });

  // DELETE /api/habits/:id
  router.delete('/:id', (req, res, next) => {
    try {
      const existing = db
        .prepare('SELECT id, goal_id FROM habits WHERE id = ? AND user_id = ?')
        .get(req.params.id, req.user.id);
      if (!existing) {
        return res.status(404).json({ error: 'Kebiasaan tidak ditemukan.' });
      }

      db.prepare('DELETE FROM habits WHERE id = ? AND user_id = ?').run(existing.id, req.user.id);
      if (existing.goal_id) {
        recalculateGoalProgress(db, existing.goal_id);
      }
      return res.json({ deleted: true, id: existing.id });
    } catch (err) {
      return next(err);
    }
  });

  // POST /api/habits/:id/checkin
  router.post('/:id/checkin', (req, res, next) => {
    try {
      const habit = db
        .prepare('SELECT * FROM habits WHERE id = ? AND user_id = ?')
        .get(req.params.id, req.user.id);
      if (!habit) {
        return res.status(404).json({ error: 'Kebiasaan tidak ditemukan.' });
      }

      const body = req.body || {};
      const logDate =
        body.date && /^\d{4}-\d{2}-\d{2}$/.test(body.date)
          ? body.date
          : getTodayInTimezone(req.user.timezone);

      const existingLog = db
        .prepare('SELECT * FROM habit_logs WHERE habit_id = ? AND log_date = ?')
        .get(habit.id, logDate);

      let valueAchieved;
      let isCompleted;

      if (habit.type === 'boolean') {
        isCompleted =
          body.is_completed !== undefined
            ? Boolean(body.is_completed)
            : existingLog
            ? !Boolean(existingLog.is_completed)
            : true;
        valueAchieved = isCompleted ? 1 : 0;
      } else {
        if (body.delta !== undefined) {
          const prevVal = existingLog ? Number(existingLog.value_achieved || 0) : 0;
          valueAchieved = Math.max(0, Number((prevVal + Number(body.delta)).toFixed(2)));
        } else if (body.value_achieved !== undefined) {
          valueAchieved = Math.max(0, Number(body.value_achieved));
        } else {
          valueAchieved = existingLog ? Number(existingLog.value_achieved || 0) : Number(habit.target_per_day || 1);
        }
        isCompleted =
          body.is_completed !== undefined
            ? Boolean(body.is_completed)
            : valueAchieved >= Number(habit.target_per_day || 1);
      }

      const notes =
        body.notes !== undefined
          ? body.notes
            ? String(body.notes).trim()
            : null
          : existingLog
          ? existingLog.notes
          : null;

      if (existingLog) {
        db.prepare(
          `UPDATE habit_logs
           SET value_achieved = ?, is_completed = ?, is_frozen = CASE WHEN ? = 1 THEN 0 ELSE is_frozen END, notes = ?
           WHERE id = ?`
        ).run(valueAchieved, isCompleted ? 1 : 0, isCompleted ? 1 : 0, notes, existingLog.id);
      } else {
        db.prepare(
          `INSERT INTO habit_logs (id, habit_id, log_date, value_achieved, is_completed, is_frozen, notes)
           VALUES (?, ?, ?, ?, ?, 0, ?)`
        ).run(generateId(), habit.id, logDate, valueAchieved, isCompleted ? 1 : 0, notes);
      }

      // Tambah poin jika baru berubah dari belum selesai -> selesai
      const wasCompleted = existingLog ? Boolean(existingLog.is_completed) : false;
      if (!wasCompleted && isCompleted) {
        db.prepare('UPDATE users SET points = points + 10 WHERE id = ?').run(req.user.id);
      }

      // Hitung ulang streak
      const streaks = recalculateHabitStreaks(db, habit.id, req.user.timezone);

      // Sinkronisasi otomatis ke target tertaut (Bagian 2C)
      let updatedGoal = null;
      if (habit.goal_id) {
        recalculateGoalProgress(db, habit.goal_id);
        const goalRow = db.prepare('SELECT * FROM goals WHERE id = ?').get(habit.goal_id);
        if (goalRow) {
          updatedGoal = formatGoalResponse(db, goalRow, req.user.timezone);
        }
      }

      // Evaluasi lencana & poin terbaru
      const badgeResult = evaluateAndAwardBadges(db, req.user.id);
      const userRow = db.prepare('SELECT points, streak_freezes_available FROM users WHERE id = ?').get(req.user.id);
      const savedLog = db
        .prepare('SELECT * FROM habit_logs WHERE habit_id = ? AND log_date = ?')
        .get(habit.id, logDate);
      const updatedHabit = db
        .prepare(
          `SELECT h.*, g.title AS goal_title
           FROM habits h LEFT JOIN goals g ON g.id = h.goal_id
           WHERE h.id = ?`
        )
        .get(habit.id);

      return res.json({
        habit: serializeHabit(updatedHabit, {
          current_streak: streaks.current_streak,
          longest_streak: streaks.longest_streak,
          today_log: {
            id: savedLog.id,
            log_date: savedLog.log_date,
            value_achieved: Number(savedLog.value_achieved || 0),
            is_completed: Boolean(savedLog.is_completed),
            is_frozen: Boolean(savedLog.is_frozen),
            notes: savedLog.notes || '',
          },
        }),
        updated_goal: updatedGoal,
        points: Number(userRow.points || 0),
        newly_awarded_badges: badgeResult.newly_awarded,
      });
    } catch (err) {
      return next(err);
    }
  });

  // POST /api/habits/:id/freeze (Streak Freeze - Bagian 2A)
  router.post('/:id/freeze', (req, res, next) => {
    try {
      const habit = db
        .prepare('SELECT * FROM habits WHERE id = ? AND user_id = ?')
        .get(req.params.id, req.user.id);
      if (!habit) {
        return res.status(404).json({ error: 'Kebiasaan tidak ditemukan.' });
      }

      const todayStr = getTodayInTimezone(req.user.timezone);
      const targetDate =
        req.body?.date && /^\d{4}-\d{2}-\d{2}$/.test(req.body.date)
          ? req.body.date
          : todayStr;

      const existingLog = db
        .prepare('SELECT * FROM habit_logs WHERE habit_id = ? AND log_date = ?')
        .get(habit.id, targetDate);

      if (existingLog && existingLog.is_completed === 1) {
        return res.status(400).json({ error: 'Kebiasaan pada tanggal tersebut sudah selesai, tidak perlu Streak Freeze.' });
      }
      if (existingLog && existingLog.is_frozen === 1) {
        return res.status(400).json({ error: 'Tanggal tersebut sudah dilindungi Streak Freeze.' });
      }

      const userRow = db
        .prepare('SELECT streak_freezes_available FROM users WHERE id = ?')
        .get(req.user.id);
      if (Number(userRow.streak_freezes_available || 0) <= 0) {
        return res.status(400).json({ error: 'Kuota Streak Freeze Anda sudah habis.' });
      }

      if (existingLog) {
        db.prepare('UPDATE habit_logs SET is_frozen = 1 WHERE id = ?').run(existingLog.id);
      } else {
        db.prepare(
          `INSERT INTO habit_logs (id, habit_id, log_date, value_achieved, is_completed, is_frozen, notes)
           VALUES (?, ?, ?, 0, 0, 1, ?)`
        ).run(generateId(), habit.id, targetDate, req.body?.notes || 'Streak Freeze diaktifkan');
      }

      db.prepare(
        'UPDATE users SET streak_freezes_available = streak_freezes_available - 1 WHERE id = ?'
      ).run(req.user.id);

      const streaks = recalculateHabitStreaks(db, habit.id, req.user.timezone);
      const updatedUser = db
        .prepare('SELECT streak_freezes_available FROM users WHERE id = ?')
        .get(req.user.id);

      return res.json({
        frozen_date: targetDate,
        current_streak: streaks.current_streak,
        longest_streak: streaks.longest_streak,
        streak_freezes_available: Number(updatedUser.streak_freezes_available || 0),
      });
    } catch (err) {
      return next(err);
    }
  });

  // GET /api/habits/:id/logs (riwayat catatan & refleksi suatu kebiasaan)
  router.get('/:id/logs', (req, res, next) => {
    try {
      const habit = db
        .prepare('SELECT id FROM habits WHERE id = ? AND user_id = ?')
        .get(req.params.id, req.user.id);
      if (!habit) {
        return res.status(404).json({ error: 'Kebiasaan tidak ditemukan.' });
      }

      const limit = Math.min(365, Math.max(1, Number(req.query.limit || 30)));
      const logs = db
        .prepare(
          'SELECT * FROM habit_logs WHERE habit_id = ? ORDER BY log_date DESC LIMIT ?'
        )
        .all(habit.id, limit)
        .map((l) => ({
          ...l,
          value_achieved: Number(l.value_achieved || 0),
          is_completed: Boolean(l.is_completed),
          is_frozen: Boolean(l.is_frozen),
        }));

      return res.json({ logs });
    } catch (err) {
      return next(err);
    }
  });

  return router;
}

module.exports = { createHabitsRouter };
