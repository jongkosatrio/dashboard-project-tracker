const express = require('express');
const bcrypt = require('bcryptjs');
const { generateId, runTransaction } = require('../db/database');
const { signToken, serializeUser } = require('../middleware/auth');
const { evaluateAndAwardBadges } = require('../services/progressService');

function createAuthRouter(db, requireAuth) {
  const router = express.Router();

  // POST /api/auth/register
  router.post('/register', async (req, res, next) => {
    try {
      const { email, password, name, timezone = 'Asia/Jakarta' } = req.body || {};

      if (!email || !password || !name) {
        return res.status(400).json({ error: 'Nama, email, dan kata sandi wajib diisi.' });
      }
      if (String(password).length < 6) {
        return res.status(400).json({ error: 'Kata sandi minimal terdiri dari 6 karakter.' });
      }

      const normalizedEmail = String(email).trim().toLowerCase();
      const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(normalizedEmail);
      if (existing) {
        return res.status(409).json({ error: 'Email tersebut sudah terdaftar.' });
      }

      const passwordHash = await bcrypt.hash(String(password), 10);
      const id = generateId();

      db.prepare(
        `INSERT INTO users (id, email, password_hash, name, timezone)
         VALUES (?, ?, ?, ?, ?)`
      ).run(id, normalizedEmail, passwordHash, String(name).trim(), String(timezone || 'Asia/Jakarta'));

      const userRow = db.prepare('SELECT * FROM users WHERE id = ?').get(id);
      const user = serializeUser(userRow);
      const token = signToken(user);

      return res.status(201).json({ token, user });
    } catch (err) {
      return next(err);
    }
  });

  // POST /api/auth/login
  router.post('/login', async (req, res, next) => {
    try {
      const { email, password } = req.body || {};
      if (!email || !password) {
        return res.status(400).json({ error: 'Email dan kata sandi wajib diisi.' });
      }

      const normalizedEmail = String(email).trim().toLowerCase();
      const userRow = db.prepare('SELECT * FROM users WHERE email = ?').get(normalizedEmail);
      if (!userRow) {
        return res.status(401).json({ error: 'Email atau kata sandi tidak sesuai.' });
      }

      const valid = await bcrypt.compare(String(password), userRow.password_hash);
      if (!valid) {
        return res.status(401).json({ error: 'Email atau kata sandi tidak sesuai.' });
      }

      const user = serializeUser(userRow);
      const token = signToken(user);
      return res.json({ token, user });
    } catch (err) {
      return next(err);
    }
  });

  // GET /api/auth/me
  router.get('/me', requireAuth, (req, res) => {
    return res.json({ user: req.user });
  });

  // PUT /api/auth/profile
  router.put('/profile', requireAuth, (req, res, next) => {
    try {
      const {
        name,
        timezone,
        focus_areas,
        theme,
        notifications_enabled,
        onboarding_completed,
      } = req.body || {};

      const current = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id);
      const nextName = name !== undefined ? String(name).trim() || current.name : current.name;
      const nextTz = timezone !== undefined ? String(timezone).trim() || current.timezone : current.timezone;
      const nextFocus =
        focus_areas !== undefined
          ? JSON.stringify(Array.isArray(focus_areas) ? focus_areas : [])
          : current.focus_areas;
      const nextTheme =
        theme === 'pastel-light' || theme === 'pastel-dark' ? theme : current.theme;
      const nextNotif =
        notifications_enabled !== undefined
          ? notifications_enabled
            ? 1
            : 0
          : current.notifications_enabled;
      const nextOnboarding =
        onboarding_completed !== undefined
          ? onboarding_completed
            ? 1
            : 0
          : current.onboarding_completed;

      db.prepare(
        `UPDATE users
         SET name = ?, timezone = ?, focus_areas = ?, theme = ?, notifications_enabled = ?, onboarding_completed = ?
         WHERE id = ?`
      ).run(nextName, nextTz, nextFocus, nextTheme, nextNotif, nextOnboarding, req.user.id);

      const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id);
      return res.json({ user: serializeUser(updated) });
    } catch (err) {
      return next(err);
    }
  });

  // POST /api/auth/onboarding (Bagian 3: area fokus + 1 target pertama + 1 kebiasaan pendukung tertaut)
  router.post('/onboarding', requireAuth, (req, res, next) => {
    try {
      const { focus_areas = [], first_goal = null, first_habit = null } = req.body || {};

      const result = runTransaction(db, () => {
        db.prepare(
          'UPDATE users SET focus_areas = ?, onboarding_completed = 1 WHERE id = ?'
        ).run(JSON.stringify(Array.isArray(focus_areas) ? focus_areas.slice(0, 3) : []), req.user.id);

        let createdGoal = null;
        let createdHabit = null;

        if (first_goal && first_goal.title) {
          const goalId = generateId();
          db.prepare(
            `INSERT INTO goals (id, user_id, title, description, category, target_value, current_value, unit, deadline, status)
             VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?, 'active')`
          ).run(
            goalId,
            req.user.id,
            String(first_goal.title).trim(),
            first_goal.description || null,
            first_goal.category || (focus_areas[0] || 'Pengembangan Diri'),
            first_goal.target_value != null ? Number(first_goal.target_value) : null,
            first_goal.unit || null,
            first_goal.deadline || null
          );

          if (Array.isArray(first_goal.milestones)) {
            first_goal.milestones.forEach((mTitle, idx) => {
              if (String(mTitle).trim()) {
                db.prepare(
                  'INSERT INTO milestones (id, goal_id, title, is_completed, order_index) VALUES (?, ?, ?, 0, ?)'
                ).run(generateId(), goalId, String(mTitle).trim(), idx);
              }
            });
          }

          createdGoal = db.prepare('SELECT * FROM goals WHERE id = ?').get(goalId);
        }

        if (first_habit && first_habit.title) {
          const habitId = generateId();
          const linkedGoalId = first_habit.link_to_goal === false ? null : createdGoal ? createdGoal.id : null;
          db.prepare(
            `INSERT INTO habits (
              id, user_id, goal_id, title, category, type, target_per_day, unit,
              schedule_type, frequency_days, weekly_frequency, time_of_day, reminder_time, habit_stack_cue
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
          ).run(
            habitId,
            req.user.id,
            linkedGoalId,
            String(first_habit.title).trim(),
            first_habit.category || (focus_areas[0] || 'Kesehatan'),
            first_habit.type || 'boolean',
            Number(first_habit.target_per_day || 1),
            first_habit.unit || null,
            first_habit.schedule_type || 'daily',
            JSON.stringify(first_habit.frequency_days || [1, 2, 3, 4, 5, 6, 7]),
            first_habit.weekly_frequency != null ? Number(first_habit.weekly_frequency) : null,
            first_habit.time_of_day || 'morning',
            first_habit.reminder_time || null,
            first_habit.habit_stack_cue || null
          );

          createdHabit = db.prepare('SELECT * FROM habits WHERE id = ?').get(habitId);
        }

        const updatedUser = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id);
        return {
          user: serializeUser(updatedUser),
          goal: createdGoal,
          habit: createdHabit,
        };
      });

      evaluateAndAwardBadges(db, req.user.id);
      return res.status(201).json(result);
    } catch (err) {
      return next(err);
    }
  });

  return router;
}

module.exports = { createAuthRouter };
