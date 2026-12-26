const {
  generateId,
  getTodayInTimezone,
  addDays,
  getIsoWeekday,
  getWeekStart,
  diffDays,
  safeJsonParse,
} = require('../db/database');

/**
 * Katalog lencana gamifikasi (Bagian 2E rancangan).
 */
const BADGE_CATALOG = [
  {
    code: 'first_checkin',
    title: 'Langkah Pertama',
    description: 'Menyelesaikan check-in kebiasaan pertama Anda.',
    icon: 'sprout',
    color: 'sage',
    bonus_points: 25,
  },
  {
    code: 'streak_7',
    title: 'Konsisten 7 Hari',
    description: 'Mempertahankan rentetan kebiasaan selama 7 hari berturut-turut.',
    icon: 'flame',
    color: 'peach',
    bonus_points: 50,
  },
  {
    code: 'streak_14',
    title: 'Ritme 14 Hari',
    description: 'Menjaga konsistensi kebiasaan hingga 14 hari tanpa putus.',
    icon: 'spark',
    color: 'lavender',
    bonus_points: 100,
  },
  {
    code: 'streak_30',
    title: 'Master 30 Hari',
    description: 'Mencapai 30 hari streak yang luar biasa.',
    icon: 'crown',
    color: 'butter',
    bonus_points: 200,
  },
  {
    code: 'first_goal',
    title: 'Penakluk Target',
    description: 'Menyelesaikan target utama pertama hingga 100%.',
    icon: 'trophy',
    color: 'sky',
    bonus_points: 150,
  },
  {
    code: 'journal_keeper',
    title: 'Refleksi Bermakna',
    description: 'Menulis minimal 5 catatan refleksi (micro-journaling).',
    icon: 'book',
    color: 'rose',
    bonus_points: 40,
  },
  {
    code: 'well_rounded',
    title: 'Hidup Seimbang',
    description: 'Memiliki kebiasaan aktif di minimal 3 kategori berbeda.',
    icon: 'compass',
    color: 'sage',
    bonus_points: 60,
  },
];

/**
 * Mengecek apakah sebuah kebiasaan terjadwal pada tanggal YYYY-MM-DD tertentu.
 */
function isHabitScheduledOnDate(habit, dateStr) {
  const scheduleType = habit.schedule_type || 'daily';
  if (scheduleType === 'daily' || scheduleType === 'weekly_frequency') {
    return true;
  }
  const days = Array.isArray(habit.frequency_days)
    ? habit.frequency_days
    : safeJsonParse(habit.frequency_days, [1, 2, 3, 4, 5, 6, 7]);
  if (!days || days.length === 0) return true;
  const weekday = getIsoWeekday(dateStr);
  return days.includes(weekday);
}

/**
 * Menghitung ulang current_streak dan longest_streak untuk 1 kebiasaan,
 * mempertimbangkan jadwal (daily/specific_days/weekly_frequency) dan Streak Freeze.
 */
function recalculateHabitStreaks(db, habitId, timeZone = 'Asia/Jakarta', referenceDateStr = null) {
  const habit = db.prepare('SELECT * FROM habits WHERE id = ?').get(habitId);
  if (!habit) return null;

  const todayStr = referenceDateStr || getTodayInTimezone(timeZone);
  const logs = db
    .prepare(
      'SELECT log_date, is_completed, is_frozen, value_achieved FROM habit_logs WHERE habit_id = ? ORDER BY log_date ASC'
    )
    .all(habitId);

  const logByDate = new Map();
  for (const l of logs) {
    logByDate.set(l.log_date, l);
  }

  let currentStreak = 0;
  let longestStreak = 0;

  if (habit.schedule_type === 'weekly_frequency') {
    const weeklyTarget = Math.max(1, Number(habit.weekly_frequency || 3));
    const weekCounts = new Map();
    const weekFrozen = new Map();

    for (const l of logs) {
      if (l.log_date > todayStr) continue;
      const ws = getWeekStart(l.log_date);
      if (l.is_completed) {
        weekCounts.set(ws, (weekCounts.get(ws) || 0) + 1);
      }
      if (l.is_frozen) {
        weekFrozen.set(ws, true);
      }
    }

    // Hitung longest streak lintas minggu sejak log pertama
    if (logs.length > 0) {
      const firstWeek = getWeekStart(logs[0].log_date);
      const currentWeek = getWeekStart(todayStr);
      let cursor = firstWeek;
      let running = 0;
      while (cursor <= currentWeek) {
        const count = weekCounts.get(cursor) || 0;
        const frozen = weekFrozen.get(cursor) || false;
        if (count >= weeklyTarget) {
          running += count;
          if (running > longestStreak) longestStreak = running;
        } else if (cursor === currentWeek) {
          if (running + count > longestStreak) longestStreak = running + count;
        } else if (frozen) {
          // Freeze melindungi minggu agar streak tidak reset
          running += count;
          if (running > longestStreak) longestStreak = running;
        } else {
          running = 0;
        }
        cursor = addDays(cursor, 7);
      }
    }

    // Hitung current streak mundur dari minggu ini
    const thisWeekStart = getWeekStart(todayStr);
    const thisWeekCount = weekCounts.get(thisWeekStart) || 0;
    currentStreak = thisWeekCount;
    let prevWeek = addDays(thisWeekStart, -7);
    for (let i = 0; i < 104; i++) {
      const cnt = weekCounts.get(prevWeek) || 0;
      const frozen = weekFrozen.get(prevWeek) || false;
      if (cnt >= weeklyTarget) {
        currentStreak += cnt;
      } else if (frozen) {
        currentStreak += cnt;
      } else {
        break;
      }
      prevWeek = addDays(prevWeek, -7);
    }
    if (currentStreak > longestStreak) longestStreak = currentStreak;
  } else {
    // Mode 'daily' atau 'specific_days'
    // 1. Hitung longest_streak dari log paling awal hingga hari ini
    if (logs.length > 0) {
      const firstDate = logs[0].log_date <= todayStr ? logs[0].log_date : todayStr;
      let cursor = firstDate;
      let running = 0;
      const maxSpan = Math.min(diffDays(firstDate, todayStr), 1095);
      for (let i = 0; i <= maxSpan; i++) {
        const log = logByDate.get(cursor);
        const scheduled = isHabitScheduledOnDate(habit, cursor);
        if (log && log.is_completed) {
          running += 1;
          if (running > longestStreak) longestStreak = running;
        } else if (log && log.is_frozen) {
          // Streak Freeze mempertahankan rentetan tanpa mereset
        } else if (!scheduled) {
          // Hari tidak terjadwal tidak memutus streak
        } else if (cursor !== todayStr) {
          running = 0;
        }
        cursor = addDays(cursor, 1);
      }
    }

    // 2. Hitung current_streak mundur dari todayStr
    const todayLog = logByDate.get(todayStr);
    let cursor = todayStr;
    if (!(todayLog && (todayLog.is_completed || todayLog.is_frozen))) {
      // Jika hari ini belum check-in, mulai hitung dari kemarin agar streak pagi tidak hilang
      cursor = addDays(todayStr, -1);
    }

    for (let i = 0; i < 730; i++) {
      const log = logByDate.get(cursor);
      const scheduled = isHabitScheduledOnDate(habit, cursor);
      if (log && log.is_completed) {
        currentStreak += 1;
      } else if (log && log.is_frozen) {
        // Streak Freeze: lanjutkan ke hari sebelumnya tanpa memutus streak
      } else if (!scheduled) {
        // Hari bukan jadwal: lewati tanpa memutus streak
      } else {
        break;
      }
      cursor = addDays(cursor, -1);
    }

    if (currentStreak > longestStreak) longestStreak = currentStreak;
  }

  db.prepare(
    'UPDATE habits SET current_streak = ?, longest_streak = ? WHERE id = ?'
  ).run(currentStreak, longestStreak, habitId);

  return { current_streak: currentStreak, longest_streak: longestStreak };
}

/**
 * Menghitung & menyinkronkan progres Target (Goal) secara otomatis dari
 * akumulasi log kebiasaan tertaut dan/atau status milestones.
 */
function recalculateGoalProgress(db, goalId) {
  if (!goalId) return null;
  const goal = db.prepare('SELECT * FROM goals WHERE id = ?').get(goalId);
  if (!goal) return null;

  const milestones = db
    .prepare('SELECT * FROM milestones WHERE goal_id = ? ORDER BY order_index ASC, id ASC')
    .all(goalId);

  const linkedHabits = db
    .prepare('SELECT id, type, title, current_streak, target_per_day, unit FROM habits WHERE goal_id = ?')
    .all(goalId);

  let currentValue = Number(goal.current_value || 0);
  let progressPercent = 0;

  if (linkedHabits.length > 0 && goal.target_value !== null && Number(goal.target_value) > 0) {
    // Kunci utama Bagian 2C: akumulasi otomatis log kebiasaan tertaut ke target utama
    const sumRow = db
      .prepare(
        `SELECT COALESCE(SUM(
            CASE
              WHEN h.type = 'boolean' THEN (CASE WHEN hl.is_completed = 1 THEN 1 ELSE 0 END)
              ELSE hl.value_achieved
            END
          ), 0) AS total_achieved
         FROM habit_logs hl
         JOIN habits h ON h.id = hl.habit_id
         WHERE h.goal_id = ?`
      )
      .get(goalId);

    currentValue = Number(Number(sumRow.total_achieved || 0).toFixed(2));
    progressPercent = Math.min(100, Math.round((currentValue / Number(goal.target_value)) * 100));
  } else if (milestones.length > 0 && (goal.target_value === null || Number(goal.target_value) <= 0)) {
    const completedCount = milestones.filter((m) => m.is_completed === 1).length;
    currentValue = completedCount;
    progressPercent = Math.round((completedCount / milestones.length) * 100);
  } else if (goal.target_value !== null && Number(goal.target_value) > 0) {
    progressPercent = Math.min(100, Math.round((currentValue / Number(goal.target_value)) * 100));
  } else if (milestones.length > 0) {
    const completedCount = milestones.filter((m) => m.is_completed === 1).length;
    progressPercent = Math.round((completedCount / milestones.length) * 100);
  } else {
    progressPercent = goal.status === 'completed' ? 100 : 0;
  }

  let nextStatus = goal.status;
  if (goal.status !== 'archived') {
    if (progressPercent >= 100) {
      nextStatus = 'completed';
    } else if (goal.status === 'completed' && (linkedHabits.length > 0 || milestones.length > 0)) {
      nextStatus = 'active';
    }
  }

  db.prepare('UPDATE goals SET current_value = ?, status = ? WHERE id = ?').run(
    currentValue,
    nextStatus,
    goalId
  );

  return {
    ...goal,
    current_value: currentValue,
    status: nextStatus,
    progress_percent: progressPercent,
    milestones: milestones.map((m) => ({
      ...m,
      is_completed: Boolean(m.is_completed),
    })),
    linked_habits: linkedHabits,
  };
}

/**
 * Mengevaluasi kondisi lencana (badges) untuk seorang user, menyimpan yang baru diraih,
 * dan menambahkan bonus poin ke akun user.
 */
function evaluateAndAwardBadges(db, userId) {
  const existingRows = db
    .prepare('SELECT badge_code, awarded_at FROM user_badges WHERE user_id = ?')
    .all(userId);
  const existingMap = new Map(existingRows.map((r) => [r.badge_code, r.awarded_at]));

  const stats = {
    completedCheckins: db
      .prepare(
        `SELECT COUNT(*) AS cnt FROM habit_logs hl
         JOIN habits h ON h.id = hl.habit_id
         WHERE h.user_id = ? AND hl.is_completed = 1`
      )
      .get(userId).cnt,
    maxStreak: db
      .prepare('SELECT COALESCE(MAX(longest_streak), 0) AS mx FROM habits WHERE user_id = ?')
      .get(userId).mx,
    completedGoals: db
      .prepare("SELECT COUNT(*) AS cnt FROM goals WHERE user_id = ? AND status = 'completed'")
      .get(userId).cnt,
    journalNotes: db
      .prepare(
        `SELECT COUNT(*) AS cnt FROM habit_logs hl
         JOIN habits h ON h.id = hl.habit_id
         WHERE h.user_id = ? AND hl.notes IS NOT NULL AND TRIM(hl.notes) != ''`
      )
      .get(userId).cnt,
    distinctCategories: db
      .prepare('SELECT COUNT(DISTINCT category) AS cnt FROM habits WHERE user_id = ? AND is_archived = 0')
      .get(userId).cnt,
  };

  const checks = {
    first_checkin: stats.completedCheckins >= 1,
    streak_7: stats.maxStreak >= 7,
    streak_14: stats.maxStreak >= 14,
    streak_30: stats.maxStreak >= 30,
    first_goal: stats.completedGoals >= 1,
    journal_keeper: stats.journalNotes >= 5,
    well_rounded: stats.distinctCategories >= 3,
  };

  const newlyAwarded = [];
  let bonusPoints = 0;

  for (const badge of BADGE_CATALOG) {
    if (checks[badge.code] && !existingMap.has(badge.code)) {
      const id = generateId();
      db.prepare(
        'INSERT OR IGNORE INTO user_badges (id, user_id, badge_code) VALUES (?, ?, ?)'
      ).run(id, userId, badge.code);
      existingMap.set(badge.code, new Date().toISOString());
      newlyAwarded.push(badge);
      bonusPoints += badge.bonus_points;
    }
  }

  if (bonusPoints > 0) {
    db.prepare('UPDATE users SET points = points + ? WHERE id = ?').run(bonusPoints, userId);
  }

  const allBadges = BADGE_CATALOG.map((badge) => ({
    ...badge,
    unlocked: existingMap.has(badge.code),
    awarded_at: existingMap.get(badge.code) || null,
  }));

  return { newly_awarded: newlyAwarded, badges: allBadges };
}

/**
 * Membangun data Heatmap 365 hari (gaya GitHub Contribution Graph).
 */
function buildYearlyHeatmap(db, userId, timeZone = 'Asia/Jakarta', daysCount = 365) {
  const todayStr = getTodayInTimezone(timeZone);
  const startDate = addDays(todayStr, -(daysCount - 1));

  const activeHabits = db
    .prepare('SELECT id, schedule_type, frequency_days, created_at FROM habits WHERE user_id = ? AND is_archived = 0')
    .all(userId);

  const logRows = db
    .prepare(
      `SELECT hl.log_date,
              SUM(CASE WHEN hl.is_completed = 1 THEN 1 ELSE 0 END) AS completed_count,
              SUM(CASE WHEN hl.is_frozen = 1 THEN 1 ELSE 0 END) AS frozen_count
       FROM habit_logs hl
       JOIN habits h ON h.id = hl.habit_id
       WHERE h.user_id = ? AND hl.log_date BETWEEN ? AND ?
       GROUP BY hl.log_date`
    )
    .all(userId, startDate, todayStr);

  const logMap = new Map(logRows.map((r) => [r.log_date, r]));
  const totalHabitsFallback = Math.max(1, activeHabits.length);

  const days = [];
  for (let i = 0; i < daysCount; i++) {
    const dateStr = addDays(startDate, i);
    const scheduledCount = activeHabits.reduce(
      (acc, h) => acc + (isHabitScheduledOnDate(h, dateStr) ? 1 : 0),
      0
    );
    const denom = Math.max(1, scheduledCount || totalHabitsFallback);
    const entry = logMap.get(dateStr);
    const completed = entry ? Number(entry.completed_count || 0) : 0;
    const frozen = entry ? Number(entry.frozen_count || 0) : 0;
    const ratio = completed / denom;

    let level = 0;
    if (completed > 0) {
      if (ratio >= 0.85) level = 4;
      else if (ratio >= 0.6) level = 3;
      else if (ratio >= 0.3) level = 2;
      else level = 1;
    }

    days.push({
      date: dateStr,
      completed,
      scheduled: scheduledCount,
      frozen,
      ratio: Number(Math.min(1, ratio).toFixed(2)),
      level,
    });
  }

  return {
    start_date: startDate,
    end_date: todayStr,
    days,
  };
}

/**
 * Membangun data Grafik Tren mingguan (12 minggu) atau bulanan (6 bulan).
 */
function buildTrends(db, userId, timeZone = 'Asia/Jakarta', period = 'weekly') {
  const todayStr = getTodayInTimezone(timeZone);
  const habits = db
    .prepare('SELECT id, schedule_type, frequency_days FROM habits WHERE user_id = ? AND is_archived = 0')
    .all(userId);

  const totalHabits = Math.max(1, habits.length);

  if (period === 'monthly') {
    const [curY, curM] = todayStr.split('-').map(Number);
    const points = [];

    for (let offset = 5; offset >= 0; offset--) {
      const dt = new Date(Date.UTC(curY, curM - 1 - offset, 1));
      const y = dt.getUTCFullYear();
      const m = dt.getUTCMonth() + 1;
      const monthKey = `${y}-${String(m).padStart(2, '0')}`;
      const startStr = `${monthKey}-01`;
      const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate();
      const endCandidate = `${monthKey}-${String(lastDay).padStart(2, '0')}`;
      const endStr = endCandidate > todayStr ? todayStr : endCandidate;
      const daySpan = Math.max(1, diffDays(startStr, endStr) + 1);

      const row = db
        .prepare(
          `SELECT COUNT(*) AS completed_count
           FROM habit_logs hl
           JOIN habits h ON h.id = hl.habit_id
           WHERE h.user_id = ? AND hl.is_completed = 1 AND hl.log_date BETWEEN ? AND ?`
        )
        .get(userId, startStr, endStr);

      const expected = Math.max(1, totalHabits * daySpan);
      const rate = Math.min(100, Math.round((Number(row.completed_count || 0) / expected) * 100));
      const label = dt.toLocaleDateString('id-ID', { month: 'short', year: '2-digit', timeZone: 'UTC' });

      points.push({
        key: monthKey,
        label,
        completed: Number(row.completed_count || 0),
        rate,
      });
    }

    return { period: 'monthly', points };
  }

  // Default: weekly (8 minggu terakhir)
  const thisWeekStart = getWeekStart(todayStr);
  const points = [];

  for (let offset = 7; offset >= 0; offset--) {
    const startStr = addDays(thisWeekStart, -offset * 7);
    const endCandidate = addDays(startStr, 6);
    const endStr = endCandidate > todayStr ? todayStr : endCandidate;
    const daySpan = Math.max(1, diffDays(startStr, endStr) + 1);

    const row = db
      .prepare(
        `SELECT COUNT(*) AS completed_count
         FROM habit_logs hl
         JOIN habits h ON h.id = hl.habit_id
         WHERE h.user_id = ? AND hl.is_completed = 1 AND hl.log_date BETWEEN ? AND ?`
      )
      .get(userId, startStr, endStr);

    let scheduledTotal = 0;
    for (let d = 0; d < daySpan; d++) {
      const ds = addDays(startStr, d);
      for (const h of habits) {
        if (isHabitScheduledOnDate(h, ds)) scheduledTotal += 1;
      }
    }
    const denom = Math.max(1, scheduledTotal || totalHabits * daySpan);
    const rate = Math.min(100, Math.round((Number(row.completed_count || 0) / denom) * 100));
    const [, mm, dd] = startStr.split('-');

    points.push({
      key: startStr,
      label: `${dd}/${mm}`,
      completed: Number(row.completed_count || 0),
      scheduled: denom,
      rate,
    });
  }

  return { period: 'weekly', points };
}

/**
 * Membangun Evaluasi Mingguan (Bagian 3 - Weekly Review):
 * skor konsistensi 7 hari terakhir, kebiasaan terbaik, dan kebiasaan yang perlu ditingkatkan.
 */
function buildWeeklyReview(db, userId, timeZone = 'Asia/Jakarta') {
  const todayStr = getTodayInTimezone(timeZone);
  const startDate = addDays(todayStr, -6);

  const habits = db
    .prepare('SELECT * FROM habits WHERE user_id = ? AND is_archived = 0')
    .all(userId);

  const habitSummaries = habits.map((habit) => {
    let scheduled = 0;
    for (let i = 0; i < 7; i++) {
      const d = addDays(startDate, i);
      if (isHabitScheduledOnDate(habit, d)) scheduled += 1;
    }
    if (habit.schedule_type === 'weekly_frequency') {
      scheduled = Math.max(1, Number(habit.weekly_frequency || 3));
    }

    const row = db
      .prepare(
        `SELECT COUNT(*) AS completed_count
         FROM habit_logs
         WHERE habit_id = ? AND is_completed = 1 AND log_date BETWEEN ? AND ?`
      )
      .get(habit.id, startDate, todayStr);

    const completed = Number(row.completed_count || 0);
    const denom = Math.max(1, scheduled);
    const rate = Math.min(100, Math.round((completed / denom) * 100));

    return {
      id: habit.id,
      title: habit.title,
      category: habit.category,
      completed,
      scheduled: denom,
      rate,
      current_streak: habit.current_streak,
    };
  });

  const totalCompleted = habitSummaries.reduce((a, b) => a + b.completed, 0);
  const totalScheduled = habitSummaries.reduce((a, b) => a + b.scheduled, 0);
  const consistencyScore =
    totalScheduled > 0 ? Math.min(100, Math.round((totalCompleted / totalScheduled) * 100)) : 0;

  const sortedDesc = [...habitSummaries].sort((a, b) => b.rate - a.rate || b.completed - a.completed);
  const sortedAsc = [...habitSummaries].sort((a, b) => a.rate - b.rate || a.completed - b.completed);

  const recentReflections = db
    .prepare(
      `SELECT hl.log_date, hl.notes, h.title AS habit_title
       FROM habit_logs hl
       JOIN habits h ON h.id = hl.habit_id
       WHERE h.user_id = ? AND hl.log_date BETWEEN ? AND ? AND hl.notes IS NOT NULL AND TRIM(hl.notes) != ''
       ORDER BY hl.log_date DESC
       LIMIT 5`
    )
    .all(userId, startDate, todayStr);

  return {
    start_date: startDate,
    end_date: todayStr,
    consistency_score: consistencyScore,
    total_completed: totalCompleted,
    total_scheduled: totalScheduled,
    best_habit: sortedDesc[0] || null,
    needs_improvement: sortedAsc.find((h) => h.rate < 80) || sortedAsc[0] || null,
    habits: habitSummaries,
    recent_reflections: recentReflections,
  };
}

module.exports = {
  BADGE_CATALOG,
  isHabitScheduledOnDate,
  recalculateHabitStreaks,
  recalculateGoalProgress,
  evaluateAndAwardBadges,
  buildYearlyHeatmap,
  buildTrends,
  buildWeeklyReview,
};
