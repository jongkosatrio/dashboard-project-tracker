-- ============================================================================
-- HabitFlow / GoalPulse - Skema Basis Data SQLite
-- Mengacu pada Bagian 6 rancangan_aplikasi_progress_tracker.md
-- Standar hari pada frequency_days: 1=Senin, 2=Selasa, ..., 7=Minggu
-- ============================================================================

PRAGMA foreign_keys = ON;

-- 1. Tabel users
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  name TEXT NOT NULL,
  timezone TEXT NOT NULL DEFAULT 'Asia/Jakarta',
  focus_areas TEXT NOT NULL DEFAULT '[]', -- JSON array area fokus (Kesehatan, Belajar, Karier, dll.)
  points INTEGER NOT NULL DEFAULT 0,
  streak_freezes_available INTEGER NOT NULL DEFAULT 2,
  theme TEXT NOT NULL DEFAULT 'pastel-light' CHECK (theme IN ('pastel-light', 'pastel-dark')),
  notifications_enabled INTEGER NOT NULL DEFAULT 1,
  onboarding_completed INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 2. Tabel goals (Target Utama)
CREATE TABLE IF NOT EXISTS goals (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  description TEXT,
  category TEXT NOT NULL DEFAULT 'Pengembangan Diri',
  target_value REAL,           -- Misal: 300 (halaman)
  current_value REAL NOT NULL DEFAULT 0,
  unit TEXT,                   -- Misal: "halaman", "km", "rupiah"
  deadline TEXT,               -- Format ISO Date YYYY-MM-DD
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'completed', 'archived')),
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 3. Tabel milestones (Tonggak Pencapaian Target)
CREATE TABLE IF NOT EXISTS milestones (
  id TEXT PRIMARY KEY,
  goal_id TEXT NOT NULL REFERENCES goals(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  is_completed INTEGER NOT NULL DEFAULT 0,
  order_index INTEGER NOT NULL DEFAULT 0
);

-- 4. Tabel habits (Kebiasaan Harian/Terjadwal)
CREATE TABLE IF NOT EXISTS habits (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  goal_id TEXT REFERENCES goals(id) ON DELETE SET NULL, -- Opsional jika ditautkan ke target
  title TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'Kesehatan',
  type TEXT NOT NULL DEFAULT 'boolean' CHECK (type IN ('boolean', 'numeric', 'timer')),
  target_per_day REAL NOT NULL DEFAULT 1,
  unit TEXT,
  schedule_type TEXT NOT NULL DEFAULT 'daily' CHECK (schedule_type IN ('daily', 'specific_days', 'weekly_frequency')),
  frequency_days TEXT NOT NULL DEFAULT '[1,2,3,4,5,6,7]', -- JSON array ISO weekday 1..7
  weekly_frequency INTEGER,    -- Misal: 3 untuk "3x seminggu bebas hari"
  time_of_day TEXT NOT NULL DEFAULT 'anytime' CHECK (time_of_day IN ('morning', 'afternoon', 'evening', 'anytime')),
  reminder_time TEXT,          -- Format HH:MM (24 jam)
  habit_stack_cue TEXT,        -- Pemicu kebiasaan, mis. "Setelah sarapan"
  current_streak INTEGER NOT NULL DEFAULT 0,
  longest_streak INTEGER NOT NULL DEFAULT 0,
  is_archived INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 5. Tabel habit_logs (Catatan Check-in & Micro-Journaling)
CREATE TABLE IF NOT EXISTS habit_logs (
  id TEXT PRIMARY KEY,
  habit_id TEXT NOT NULL REFERENCES habits(id) ON DELETE CASCADE,
  log_date TEXT NOT NULL,      -- Format YYYY-MM-DD sesuai timezone user
  value_achieved REAL NOT NULL DEFAULT 0,
  is_completed INTEGER NOT NULL DEFAULT 0,
  is_frozen INTEGER NOT NULL DEFAULT 0, -- 1 jika hari dilindungi Streak Freeze
  notes TEXT,                  -- Catatan refleksi singkat (micro-journaling)
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(habit_id, log_date)
);

-- 6. Tabel user_badges (Gamifikasi Lencana)
CREATE TABLE IF NOT EXISTS user_badges (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  badge_code TEXT NOT NULL,
  awarded_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(user_id, badge_code)
);

-- Indeks untuk performa query dashboard, analitik heatmap, dan integrasi target
CREATE INDEX IF NOT EXISTS idx_goals_user_status ON goals(user_id, status);
CREATE INDEX IF NOT EXISTS idx_milestones_goal_order ON milestones(goal_id, order_index);
CREATE INDEX IF NOT EXISTS idx_habits_user_archived ON habits(user_id, is_archived);
CREATE INDEX IF NOT EXISTS idx_habits_goal ON habits(goal_id);
CREATE INDEX IF NOT EXISTS idx_habit_logs_habit_date ON habit_logs(habit_id, log_date DESC);
CREATE INDEX IF NOT EXISTS idx_habit_logs_date ON habit_logs(log_date);
CREATE INDEX IF NOT EXISTS idx_user_badges_user ON user_badges(user_id);
