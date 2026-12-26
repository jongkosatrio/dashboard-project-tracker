const express = require('express');
const { getTodayInTimezone, addDays } = require('../db/database');
const {
  evaluateAndAwardBadges,
  buildYearlyHeatmap,
  buildTrends,
  buildWeeklyReview,
  isHabitScheduledOnDate,
} = require('../services/progressService');

function createInsightsRouter(db, requireAuth) {
  const router = express.Router();
  router.use(requireAuth);

  // GET /api/insights/overview
  router.get('/overview', (req, res, next) => {
    try {
      const tz = req.user.timezone;
      const todayStr = getTodayInTimezone(tz);
      const last30Start = addDays(todayStr, -29);

      const habits = db
        .prepare('SELECT * FROM habits WHERE user_id = ? AND is_archived = 0')
        .all(req.user.id);

      const totalCheckins = db
        .prepare(
          `SELECT COUNT(*) AS cnt FROM habit_logs hl
           JOIN habits h ON h.id = hl.habit_id
           WHERE h.user_id = ? AND hl.is_completed = 1`
        )
        .get(req.user.id).cnt;

      const activeGoalsCount = db
        .prepare("SELECT COUNT(*) AS cnt FROM goals WHERE user_id = ? AND status = 'active'")
        .get(req.user.id).cnt;

      const completedGoalsCount = db
        .prepare("SELECT COUNT(*) AS cnt FROM goals WHERE user_id = ? AND status = 'completed'")
        .get(req.user.id).cnt;

      // Performa 30 hari terakhir per kategori
      const categoryMap = new Map();
      let totalScheduled30 = 0;
      let totalCompleted30 = 0;

      for (const h of habits) {
        const cat = h.category || 'Lainnya';
        if (!categoryMap.has(cat)) {
          categoryMap.set(cat, { category: cat, completed: 0, scheduled: 0, habits_count: 0 });
        }
        const entry = categoryMap.get(cat);
        entry.habits_count += 1;

        let sched = 0;
        for (let i = 0; i < 30; i++) {
          if (isHabitScheduledOnDate(h, addDays(last30Start, i))) sched += 1;
        }
        if (h.schedule_type === 'weekly_frequency') {
          sched = Math.round((Number(h.weekly_frequency || 3) * 30) / 7);
        }

        const doneRow = db
          .prepare(
            `SELECT COUNT(*) AS cnt FROM habit_logs
             WHERE habit_id = ? AND is_completed = 1 AND log_date BETWEEN ? AND ?`
          )
          .get(h.id, last30Start, todayStr);

        const done = Number(doneRow.cnt || 0);
        entry.completed += done;
        entry.scheduled += Math.max(1, sched);
        totalCompleted30 += done;
        totalScheduled30 += Math.max(1, sched);
      }

      const categoryPerformance = Array.from(categoryMap.values())
        .map((c) => ({
          ...c,
          rate: Math.min(100, Math.round((c.completed / Math.max(1, c.scheduled)) * 100)),
        }))
        .sort((a, b) => b.rate - a.rate);

      const overallRate30 =
        totalScheduled30 > 0
          ? Math.min(100, Math.round((totalCompleted30 / totalScheduled30) * 100))
          : 0;

      const topStreaks = habits
        .map((h) => ({
          id: h.id,
          title: h.title,
          category: h.category,
          current_streak: Number(h.current_streak || 0),
          longest_streak: Number(h.longest_streak || 0),
        }))
        .sort((a, b) => b.longest_streak - a.longest_streak || b.current_streak - a.current_streak)
        .slice(0, 6);

      const bestStreak = topStreaks.length > 0 ? topStreaks[0].longest_streak : 0;
      const badgeResult = evaluateAndAwardBadges(db, req.user.id);
      const freshUser = db
        .prepare('SELECT points, streak_freezes_available FROM users WHERE id = ?')
        .get(req.user.id);

      return res.json({
        kpis: {
          total_checkins: Number(totalCheckins || 0),
          consistency_30d: overallRate30,
          best_streak: bestStreak,
          active_goals: Number(activeGoalsCount || 0),
          completed_goals: Number(completedGoalsCount || 0),
          points: Number(freshUser.points || 0),
          streak_freezes_available: Number(freshUser.streak_freezes_available || 0),
        },
        category_performance: categoryPerformance,
        top_streaks: topStreaks,
        badges: badgeResult.badges,
      });
    } catch (err) {
      return next(err);
    }
  });

  // GET /api/insights/heatmap?days=365
  router.get('/heatmap', (req, res, next) => {
    try {
      const days = Math.min(365, Math.max(30, Number(req.query.days || 365)));
      const heatmap = buildYearlyHeatmap(db, req.user.id, req.user.timezone, days);
      return res.json(heatmap);
    } catch (err) {
      return next(err);
    }
  });

  // GET /api/insights/trends?period=weekly|monthly
  router.get('/trends', (req, res, next) => {
    try {
      const period = req.query.period === 'monthly' ? 'monthly' : 'weekly';
      const trends = buildTrends(db, req.user.id, req.user.timezone, period);
      return res.json(trends);
    } catch (err) {
      return next(err);
    }
  });

  // GET /api/insights/weekly-review
  router.get('/weekly-review', (req, res, next) => {
    try {
      const review = buildWeeklyReview(db, req.user.id, req.user.timezone);
      return res.json(review);
    } catch (err) {
      return next(err);
    }
  });

  return router;
}

module.exports = { createInsightsRouter };
