require('dotenv').config();
const bcrypt = require('bcryptjs');
const {
  createDatabase,
  generateId,
  getTodayInTimezone,
  addDays,
  runTransaction,
} = require('./database');
const {
  recalculateHabitStreaks,
  recalculateGoalProgress,
  evaluateAndAwardBadges,
  isHabitScheduledOnDate,
} = require('../services/progressService');

/**
 * Mengisi data contoh realistis untuk akun demo agar seluruh halaman
 * (Hari Ini, Target, Statistik Heatmap & Grafik, Profil) langsung hidup.
 */
async function seedDemoData(dbInstance) {
  const db = dbInstance || createDatabase();
  const demoEmail = 'demo@habitflow.app';
  const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(demoEmail);

  if (existing) {
    console.log('Akun demo sudah ada (demo@habitflow.app). Melewati seed ulang.');
    return existing.id;
  }

  const timezone = 'Asia/Jakarta';
  const today = getTodayInTimezone(timezone);
  const passwordHash = await bcrypt.hash('demo1234', 10);
  const userId = generateId();

  const goalBookId = generateId();
  const goalHealthId = generateId();
  const goalCodeId = generateId();
  const goalDoneId = generateId();

  const habitsData = [
    {
      id: generateId(),
      goal_id: goalBookId,
      title: 'Membaca 10 Halaman/Hari',
      category: 'Belajar',
      type: 'numeric',
      target_per_day: 10,
      unit: 'halaman',
      schedule_type: 'daily',
      frequency_days: [1, 2, 3, 4, 5, 6, 7],
      weekly_frequency: null,
      time_of_day: 'evening',
      reminder_time: '20:30',
      habit_stack_cue: 'Setelah menyeduh teh malam',
      consistencyBias: 0.85,
    },
    {
      id: generateId(),
      goal_id: goalHealthId,
      title: 'Minum Air 2000 ml',
      category: 'Kesehatan',
      type: 'numeric',
      target_per_day: 2000,
      unit: 'ml',
      schedule_type: 'daily',
      frequency_days: [1, 2, 3, 4, 5, 6, 7],
      weekly_frequency: null,
      time_of_day: 'anytime',
      reminder_time: '10:00',
      habit_stack_cue: 'Setiap selesai rapat atau jeda kerja',
      consistencyBias: 0.9,
    },
    {
      id: generateId(),
      goal_id: null,
      title: 'Minum Vitamin Pagi',
      category: 'Kesehatan',
      type: 'boolean',
      target_per_day: 1,
      unit: null,
      schedule_type: 'daily',
      frequency_days: [1, 2, 3, 4, 5, 6, 7],
      weekly_frequency: null,
      time_of_day: 'morning',
      reminder_time: '07:30',
      habit_stack_cue: 'Setelah sarapan pagi',
      consistencyBias: 0.92,
    },
    {
      id: generateId(),
      goal_id: goalCodeId,
      title: 'Belajar Koding 45 Menit',
      category: 'Karier',
      type: 'timer',
      target_per_day: 45,
      unit: 'menit',
      schedule_type: 'specific_days',
      frequency_days: [1, 2, 3, 4, 5],
      weekly_frequency: null,
      time_of_day: 'afternoon',
      reminder_time: '16:00',
      habit_stack_cue: 'Setelah menyelesaikan pekerjaan inti',
      consistencyBias: 0.78,
    },
    {
      id: generateId(),
      goal_id: null,
      title: 'Meditasi Tenang 15 Menit',
      category: 'Pengembangan Diri',
      type: 'timer',
      target_per_day: 15,
      unit: 'menit',
      schedule_type: 'daily',
      frequency_days: [1, 2, 3, 4, 5, 6, 7],
      weekly_frequency: null,
      time_of_day: 'morning',
      reminder_time: '06:30',
      habit_stack_cue: 'Setelah merapikan tempat tidur',
      consistencyBias: 0.72,
    },
    {
      id: generateId(),
      goal_id: null,
      title: 'Olahraga Ringan 3x Seminggu',
      category: 'Kebugaran',
      type: 'boolean',
      target_per_day: 1,
      unit: null,
      schedule_type: 'weekly_frequency',
      frequency_days: [1, 2, 3, 4, 5, 6, 7],
      weekly_frequency: 3,
      time_of_day: 'morning',
      reminder_time: '07:00',
      habit_stack_cue: 'Sebelum mandi pagi',
      consistencyBias: 0.55,
    },
  ];

  const sampleNotes = [
    'Fokus terasa lebih stabil hari ini, ritme sangat nyaman.',
    'Sempat sibuk di siang hari tapi tetap berhasil menyempatkan waktu.',
    'Bab yang dibaca sangat menginspirasi dan mudah dipraktikkan.',
    'Energi terasa jauh lebih segar setelah rutin dilakukan.',
    'Mulai terasa ringan karena sudah jadi kebiasaan otomatis.',
    'Hari yang tenang, cukup puas dengan progres minggu ini.',
  ];

  runTransaction(db, () => {
    db.prepare(
      `INSERT INTO users (
        id, email, password_hash, name, timezone, focus_areas, points,
        streak_freezes_available, theme, notifications_enabled, onboarding_completed
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      userId,
      demoEmail,
      passwordHash,
      'Nadia Kusuma',
      timezone,
      JSON.stringify(['Kesehatan', 'Belajar', 'Karier']),
      240,
      3,
      'pastel-light',
      1,
      1
    );

    // 4 Target (3 aktif + 1 selesai)
    db.prepare(
      `INSERT INTO goals (id, user_id, title, description, category, target_value, current_value, unit, deadline, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      goalBookId,
      userId,
      'Menyelesaikan Buku 300 Halaman dalam 1 Bulan',
      'Membangun rutinitas membaca 10 halaman setiap malam agar satu buku non-fiksi tuntas tanpa terasa berat.',
      'Belajar',
      300,
      0,
      'halaman',
      addDays(today, 14),
      'active'
    );

    db.prepare(
      `INSERT INTO goals (id, user_id, title, description, category, target_value, current_value, unit, deadline, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      goalHealthId,
      userId,
      'Hidrasi Optimal 60.000 ml Sebulan',
      'Menjaga asupan cairan harian minimal 2 liter agar konsentrasi kerja meningkat.',
      'Kesehatan',
      60000,
      0,
      'ml',
      addDays(today, 18),
      'active'
    );

    db.prepare(
      `INSERT INTO goals (id, user_id, title, description, category, target_value, current_value, unit, deadline, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      goalCodeId,
      userId,
      'Selesaikan Portofolio Web Full-Stack',
      'Membangun proyek aplikasi produktivitas dari perancangan database hingga UI responsif.',
      'Karier',
      900,
      0,
      'menit',
      addDays(today, 25),
      'active'
    );

    db.prepare(
      `INSERT INTO goals (id, user_id, title, description, category, target_value, current_value, unit, deadline, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      goalDoneId,
      userId,
      'Bangun Dana Darurat Tahap Awal',
      'Menyisihkan anggaran rutin tiap minggu hingga target tahap 1 tercapai.',
      'Keuangan',
      null,
      3,
      null,
      addDays(today, -5),
      'completed'
    );

    // Milestones untuk tiap target
    const milestonesSeed = [
      [goalBookId, 'Selesaikan Bab 1–3 (100 halaman pertama)', 1, 0],
      [goalBookId, 'Catat 5 poin ringkasan utama di tengah buku', 1, 1],
      [goalBookId, 'Selesaikan Bab akhir & tulis refleksi keseluruhan', 0, 2],
      [goalCodeId, 'Rancang skema SQL & endpoint REST API', 1, 0],
      [goalCodeId, 'Implementasi antarmuka warna pastel responsif', 1, 1],
      [goalCodeId, 'Tulis pengujian otomatis & dokumentasi', 0, 2],
      [goalDoneId, 'Buka rekening terpisah bebas biaya admin', 1, 0],
      [goalDoneId, 'Otomatiskan transfer rutin tiap gajian', 1, 1],
      [goalDoneId, 'Capai target 100% tahap awal', 1, 2],
    ];
    for (const [gId, mTitle, done, orderIdx] of milestonesSeed) {
      db.prepare(
        'INSERT INTO milestones (id, goal_id, title, is_completed, order_index) VALUES (?, ?, ?, ?, ?)'
      ).run(generateId(), gId, mTitle, done, orderIdx);
    }

    // Habits
    for (const h of habitsData) {
      db.prepare(
        `INSERT INTO habits (
          id, user_id, goal_id, title, category, type, target_per_day, unit,
          schedule_type, frequency_days, weekly_frequency, time_of_day, reminder_time, habit_stack_cue
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        h.id,
        userId,
        h.goal_id,
        h.title,
        h.category,
        h.type,
        h.target_per_day,
        h.unit,
        h.schedule_type,
        JSON.stringify(h.frequency_days),
        h.weekly_frequency,
        h.time_of_day,
        h.reminder_time,
        h.habit_stack_cue
      );
    }

    // Riwayat log deterministik 90 hari ke belakang agar Heatmap & Grafik tampak kaya
    const insertLog = db.prepare(
      `INSERT INTO habit_logs (id, habit_id, log_date, value_achieved, is_completed, is_frozen, notes)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    );

    habitsData.forEach((h, hIdx) => {
      // Untuk kebiasaan yang ditautkan ke target bulan ini, isi log 20 hari terakhir agar progres ~60-75%
      const lookbackDays = h.goal_id ? 22 : 85;
      for (let offset = lookbackDays; offset >= 1; offset--) {
        const logDate = addDays(today, -offset);
        if (!isHabitScheduledOnDate(h, logDate)) continue;

        // Pola deterministik agar streak terakhir minimal 8-12 hari dan ada variasi realistis
        const pseudo = ((offset * 17 + hIdx * 31) % 100) / 100;
        const isRecentStreakWindow = offset <= (hIdx < 3 ? 10 : 5);
        const shouldComplete = isRecentStreakWindow || pseudo < h.consistencyBias;

        if (!shouldComplete) {
          // Contoh 1 hari Streak Freeze pada habit pertama 12 hari lalu
          if (hIdx === 0 && offset === 12) {
            insertLog.run(generateId(), h.id, logDate, 0, 0, 1, 'Sedang perjalanan dinas, gunakan Streak Freeze.');
          }
          continue;
        }

        const achieved = h.type === 'boolean' ? 1 : h.target_per_day;
        const note =
          offset % 9 === hIdx % 9
            ? sampleNotes[(offset + hIdx) % sampleNotes.length]
            : null;

        insertLog.run(generateId(), h.id, logDate, achieved, 1, 0, note);
      }

      // Isi sebagian check-in hari ini agar dashboard langsung tampak sebagian terisi & sebagian siap dicentang
      if (hIdx === 2) {
        insertLog.run(
          generateId(),
          h.id,
          today,
          1,
          1,
          0,
          'Minum vitamin D3 + C langsung setelah sarapan oatmeal.'
        );
      } else if (hIdx === 1) {
        insertLog.run(generateId(), h.id, today, 1250, 0, 0, 'Baru 5 gelas sebelum makan siang.');
      }
    });
  });

  // Hitung ulang semua streak, progres target tertaut, dan lencana
  for (const h of habitsData) {
    recalculateHabitStreaks(db, h.id, timezone);
  }
  recalculateGoalProgress(db, goalBookId);
  recalculateGoalProgress(db, goalHealthId);
  recalculateGoalProgress(db, goalCodeId);
  recalculateGoalProgress(db, goalDoneId);
  evaluateAndAwardBadges(db, userId);

  console.log('Seed data demo berhasil! Login: demo@habitflow.app / demo1234');
  return userId;
}

if (require.main === module) {
  seedDemoData()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error('Gagal melakukan seed data demo:', err);
      process.exit(1);
    });
}

module.exports = { seedDemoData };
