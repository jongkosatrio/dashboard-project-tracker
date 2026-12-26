const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { createDatabase, getTodayInTimezone, addDays } = require('../db/database');
const { createApp } = require('../server');
const { seedDemoData } = require('../db/seed');

let server;
let baseUrl;
let db;
let token;
let bookGoalId;
let readHabitId;
let milestoneGoalId;

async function api(path, options = {}) {
  const headers = {
    'Content-Type': 'application/json',
    ...(options.token ? { Authorization: `Bearer ${options.token}` } : {}),
    ...(options.headers || {}),
  };
  const res = await fetch(`${baseUrl}${path}`, {
    method: options.method || 'GET',
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });
  const contentType = res.headers.get('content-type') || '';
  const data = contentType.includes('application/json') ? await res.json() : await res.text();
  return { status: res.status, data, headers: res.headers };
}

describe('HabitFlow Backend API Integration Suite', () => {
  before(async () => {
    db = createDatabase(':memory:');
    const app = createApp(db);
    await new Promise((resolve) => {
      server = app.listen(0, () => {
        const addr = server.address();
        baseUrl = `http://127.0.0.1:${addr.port}`;
        resolve();
      });
    });
  });

  after(async () => {
    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }
    if (db) {
      db.close();
    }
  });

  it('GET /api/health returns service status ok', async () => {
    const res = await api('/api/health');
    assert.equal(res.status, 200);
    assert.equal(res.data.status, 'ok');
    assert.equal(res.data.service, 'habitflow-backend');
  });

  it('rejects unauthenticated access to protected routes with 401', async () => {
    const res = await api('/api/habits/today');
    assert.equal(res.status, 401);
  });

  it('registers a user, rejects duplicate email, logs in, and updates profile', async () => {
    const reg = await api('/api/auth/register', {
      method: 'POST',
      body: {
        name: 'Budi Santoso',
        email: 'budi@example.com',
        password: 'password123',
        timezone: 'Asia/Jakarta',
      },
    });
    assert.equal(reg.status, 201);
    assert.ok(reg.data.token);
    assert.equal(reg.data.user.email, 'budi@example.com');
    assert.equal(reg.data.user.theme, 'pastel-light');

    const dup = await api('/api/auth/register', {
      method: 'POST',
      body: {
        name: 'Budi 2',
        email: 'budi@example.com',
        password: 'password123',
      },
    });
    assert.equal(dup.status, 409);

    const login = await api('/api/auth/login', {
      method: 'POST',
      body: { email: 'budi@example.com', password: 'password123' },
    });
    assert.equal(login.status, 200);
    token = login.data.token;

    const prof = await api('/api/auth/profile', {
      method: 'PUT',
      token,
      body: { theme: 'pastel-dark', notifications_enabled: true },
    });
    assert.equal(prof.status, 200);
    assert.equal(prof.data.user.theme, 'pastel-dark');
  });

  it('completes onboarding by creating focus areas, first goal, and linked habit', async () => {
    const res = await api('/api/auth/onboarding', {
      method: 'POST',
      token,
      body: {
        focus_areas: ['Belajar', 'Kesehatan'],
        first_goal: {
          title: 'Menyelesaikan Buku 300 Halaman dalam 1 Bulan',
          category: 'Belajar',
          target_value: 300,
          unit: 'halaman',
          deadline: addDays(getTodayInTimezone('Asia/Jakarta'), 30),
          milestones: ['Selesaikan 100 halaman pertama', 'Tulis ringkasan buku'],
        },
        first_habit: {
          title: 'Membaca 10 Halaman/Hari',
          category: 'Belajar',
          type: 'numeric',
          target_per_day: 10,
          unit: 'halaman',
          time_of_day: 'evening',
          habit_stack_cue: 'Setelah makan malam',
        },
      },
    });

    assert.equal(res.status, 201);
    assert.equal(res.data.user.onboarding_completed, true);
    assert.deepEqual(res.data.user.focus_areas, ['Belajar', 'Kesehatan']);
    assert.ok(res.data.goal?.id);
    assert.equal(res.data.habit?.goal_id, res.data.goal.id);

    bookGoalId = res.data.goal.id;
    readHabitId = res.data.habit.id;
  });

  it('automatically updates linked goal progress and streaks when checking in a habit', async () => {
    const today = getTodayInTimezone('Asia/Jakarta');
    const dayMinus2 = addDays(today, -2);
    const dayMinus1 = addDays(today, -1);

    // Check-in 2 hari lalu (10 halaman)
    const c1 = await api(`/api/habits/${readHabitId}/checkin`, {
      method: 'POST',
      token,
      body: { date: dayMinus2, value_achieved: 10, notes: 'Bab 1 sangat menarik' },
    });
    assert.equal(c1.status, 200);
    assert.equal(c1.data.updated_goal.current_value, 10);

    // Gunakan Streak Freeze untuk kemarin agar streak tidak putus
    const freeze = await api(`/api/habits/${readHabitId}/freeze`, {
      method: 'POST',
      token,
      body: { date: dayMinus1 },
    });
    assert.equal(freeze.status, 200);
    assert.equal(freeze.data.streak_freezes_available, 1);

    // Check-in hari ini (20 halaman -> total 30 halaman = 10% dari 300 halaman)
    const c2 = await api(`/api/habits/${readHabitId}/checkin`, {
      method: 'POST',
      token,
      body: { date: today, value_achieved: 20, notes: 'Mengejar ketertinggalan kemarin' },
    });
    assert.equal(c2.status, 200);
    assert.equal(c2.data.updated_goal.current_value, 30);
    assert.equal(c2.data.updated_goal.progress_percent, 10);
    assert.equal(c2.data.habit.current_streak, 2); // hari ini + 2 hari lalu, terhubung lewat freeze kemarin!
    assert.equal(c2.data.habit.today_log.notes, 'Mengejar ketertinggalan kemarin');
  });

  it('calculates milestone-based goal progress and awards first_goal badge at 100%', async () => {
    const createGoal = await api('/api/goals', {
      method: 'POST',
      token,
      body: {
        title: 'Lulus Sertifikasi Cloud',
        category: 'Karier',
        milestones: ['Pelajari modul inti', 'Kerjakan latihan ujian'],
      },
    });
    assert.equal(createGoal.status, 201);
    milestoneGoalId = createGoal.data.goal.id;
    assert.equal(createGoal.data.goal.progress_percent, 0);
    const [m1, m2] = createGoal.data.goal.milestones;

    const p1 = await api(`/api/goals/${milestoneGoalId}/milestones/${m1.id}`, {
      method: 'PATCH',
      token,
      body: { is_completed: true },
    });
    assert.equal(p1.status, 200);
    assert.equal(p1.data.goal.progress_percent, 50);
    assert.equal(p1.data.goal.status, 'active');

    const p2 = await api(`/api/goals/${milestoneGoalId}/milestones/${m2.id}`, {
      method: 'PATCH',
      token,
      body: { is_completed: true },
    });
    assert.equal(p2.status, 200);
    assert.equal(p2.data.goal.progress_percent, 100);
    assert.equal(p2.data.goal.status, 'completed');
    assert.ok(p2.data.newly_awarded_badges.some((b) => b.code === 'first_goal'));
  });

  it('supports boolean and timer habits plus daily time_of_day filtering', async () => {
    const timerHabit = await api('/api/habits', {
      method: 'POST',
      token,
      body: {
        title: 'Meditasi 15 Menit',
        category: 'Kesehatan',
        type: 'timer',
        target_per_day: 15,
        unit: 'menit',
        time_of_day: 'morning',
        schedule_type: 'weekly_frequency',
        weekly_frequency: 3,
      },
    });
    assert.equal(timerHabit.status, 201);

    const morningDash = await api('/api/habits/today?time_of_day=morning', { token });
    assert.equal(morningDash.status, 200);
    assert.equal(morningDash.data.habits.length, 1);
    assert.equal(morningDash.data.habits[0].title, 'Meditasi 15 Menit');

    const timerCheckin = await api(`/api/habits/${timerHabit.data.habit.id}/checkin`, {
      method: 'POST',
      token,
      body: { value_achieved: 15 },
    });
    assert.equal(timerCheckin.status, 200);
    assert.equal(timerCheckin.data.habit.today_log.is_completed, true);
  });

  it('serves insights overview, yearly heatmap, weekly/monthly trends, and weekly review', async () => {
    const overview = await api('/api/insights/overview', { token });
    assert.equal(overview.status, 200);
    assert.ok(overview.data.kpis.total_checkins >= 3);
    assert.ok(Array.isArray(overview.data.badges));

    const heatmap = await api('/api/insights/heatmap?days=60', { token });
    assert.equal(heatmap.status, 200);
    assert.equal(heatmap.data.days.length, 60);

    const weekly = await api('/api/insights/trends?period=weekly', { token });
    assert.equal(weekly.status, 200);
    assert.equal(weekly.data.points.length, 8);

    const monthly = await api('/api/insights/trends?period=monthly', { token });
    assert.equal(monthly.status, 200);
    assert.equal(monthly.data.points.length, 6);

    const review = await api('/api/insights/weekly-review', { token });
    assert.equal(review.status, 200);
    assert.ok(review.data.consistency_score >= 0);
    assert.ok(review.data.best_habit);
  });

  it('exports complete user data in both JSON and CSV formats', async () => {
    const jsonExp = await api('/api/export?format=json', { token });
    assert.equal(jsonExp.status, 200);
    assert.equal(jsonExp.data.profile.email, 'budi@example.com');
    assert.ok(jsonExp.data.goals.length >= 2);
    assert.ok(jsonExp.data.habit_logs.length >= 3);

    const csvExp = await api('/api/export?format=csv', { token });
    assert.equal(csvExp.status, 200);
    assert.ok(csvExp.data.includes('tanggal,kebiasaan,kategori'));
    assert.ok(csvExp.data.includes('Membaca 10 Halaman/Hari'));
  });

  it('seeds demo dataset cleanly into a fresh database', async () => {
    const freshDb = createDatabase(':memory:');
    try {
      const demoUserId = await seedDemoData(freshDb);
      assert.ok(demoUserId);
      const habitsCount = freshDb.prepare('SELECT COUNT(*) AS cnt FROM habits WHERE user_id = ?').get(demoUserId).cnt;
      const goalsCount = freshDb.prepare('SELECT COUNT(*) AS cnt FROM goals WHERE user_id = ?').get(demoUserId).cnt;
      const logsCount = freshDb.prepare('SELECT COUNT(*) AS cnt FROM habit_logs').get().cnt;
      assert.equal(habitsCount, 6);
      assert.equal(goalsCount, 4);
      assert.ok(logsCount > 100);
    } finally {
      freshDb.close();
    }
  });
});
