# HabitFlow — Aplikasi Progress Tracker (Target & Kebiasaan)

Implementasi lengkap aplikasi **Progress Tracker (HabitFlow)** mengacu pada dokumen `rancangan_aplikasi_progress_tracker.md` dengan **pemisahan penuh antara script antarmuka (`frontend/`) dan script server/basis data (`backend/`)**, menggunakan sistem desain **warna pastel** (Mode Pastel Terang & Mode Pastel Gelap).

---

## Struktur Direktori Terpisah

```text
habitflow-progress-tracker/
├── backend/                     # Script Backend REST API & Basis Data SQL (Port 4000)
│   ├── package.json
│   ├── .env.example
│   ├── server.js                # Entry point Express API + CORS
│   ├── db/
│   │   ├── schema.sqlite.sql    # Skema DDL SQLite siap jalan (6 tabel + indeks)
│   │   ├── schema.postgresql.sql# Skema DDL PostgreSQL (Supabase / Neon ready)
│   │   ├── database.js          # Koneksi node:sqlite, transaksi & utilitas timezone
│   │   └── seed.js              # Data demo 90 hari (demo@habitflow.app / demo1234)
│   ├── middleware/
│   │   └── auth.js              # Autentikasi Bearer JWT & serialisasi user
│   ├── services/
│   │   └── progressService.js   # Streak, Streak Freeze, Auto-Goal Sync, Badges, Heatmap, Trends
│   ├── routes/
│   │   ├── auth.js              # Register, Login, Profile, Onboarding 3 langkah
│   │   ├── habits.js            # CRUD Kebiasaan, Dashboard Hari Ini, Check-in, Streak Freeze
│   │   ├── goals.js             # CRUD Target & Milestones dengan kalkulasi progres otomatis
│   │   ├── insights.js          # Overview KPI, Heatmap 365 hari, Grafik Tren, Weekly Review
│   │   └── export.js            # Ekspor data lengkap format JSON & CSV
│   └── tests/
│       └── api.test.js          # Pengujian integrasi otomatis (Node built-in test runner)
│
└── frontend/                    # Script Antarmuka Pengguna Tema Pastel (Port 3000)
    ├── index.html               # HTML5 semantik (Sidebar Desktop & Bottom Nav Mobile)
    ├── serve.js                 # Server statis mandiri (zero-dependency)
    ├── css/
    │   ├── theme-pastel.css     # Token warna Botanical & Warm Pastel (Terang & Gelap)
    │   └── styles.css           # Tata letak responsif & komponen interaktif
    └── js/
        ├── config.js            # URL API backend, palet kategori, template onboarding
        ├── api.js               # HTTP client + lapisan Offline-First (Cache & Sync Queue)
        ├── state.js             # State store reaktif, modal, toast, pengelola timer
        ├── app.js               # Bootstrapper aplikasi, navigasi 4 menu, loop pengingat
        ├── components/
        │   └── charts.js        # Visualisasi SVG (Progress Ring, Heatmap 1 Tahun, Grafik Tren)
        └── views/
            ├── authOnboardingView.js # Login, Register, Demo Login, Wizard Onboarding 3 Langkah
            ├── todayView.js     # Dashboard Hari Ini (boolean, numeric, timer, micro-journaling)
            ├── goalsView.js     # Target, Countdown Tenggat, Milestones, Kebiasaan Tertaut
            ├── insightsView.js  # KPI, Heatmap, Tren Mingguan/Bulanan, Streak, Badges, Review
            └── profileView.js   # Profil, Zona Waktu, Toggle Tema Pastel, Notifikasi, Ekspor CSV/JSON
```

---

## Cara Menjalankan Secara Terpisah

### Prasyarat
* **Node.js v22.5+** (memanfaatkan modul bawaan `node:sqlite`, tanpa perlu kompilasi C++).

### 1. Jalankan Backend API & Database (Terminal 1)
```bash
cd backend
npm install
npm run seed   # Opsional: isi akun demo (demo@habitflow.app / demo1234) + riwayat 90 hari
npm start      # Berjalan di http://localhost:4000
```

### 2. Jalankan Frontend Tema Pastel (Terminal 2)
```bash
cd frontend
node serve.js  # Berjalan terpisah di http://localhost:3000
```

Buka `http://localhost:3000` di browser dan klik **"Masuk Sekali Klik (Akun Demo)"** atau daftar akun baru untuk mencoba alur **Onboarding 3 Langkah**.

> **Konfigurasi URL API Frontend:** Secara default frontend terhubung ke `http://localhost:4000/api` (lihat `frontend/js/config.js`). Anda dapat mengarahkan ke server backend lain melalui `localStorage.setItem('habitflow_api_url', 'https://api-anda.com/api')`.

---

## Pengujian Otomatis Backend

```bash
cd backend
npm test
```

Mencakup pengujian autentikasi JWT, onboarding, penautan otomatis Kebiasaan $\rightarrow$ Target, kalkulasi *milestone*, *streak* & *Streak Freeze*, *heatmap* tahunan, grafik tren mingguan/bulanan, lencana gamifikasi, serta ekspor JSON & CSV.

---

## Migrasi ke PostgreSQL (Supabase / Neon)

Skema PostgreSQL ekuivalen tersedia di `backend/db/schema.postgresql.sql` dan dapat langsung dieksekusi pada PostgreSQL 14+:

```bash
psql "$DATABASE_URL" -f backend/db/schema.postgresql.sql
```

---

## Ringkasan Palet Warna Pastel

| Peran | Mode Pastel Terang | Mode Pastel Gelap |
| :--- | :--- | :--- |
| **Kanvas Utama** | Warm Milk `#FAF8F5` | Warm Deep Slate `#1D2225` |
| **Permukaan Kartu** | Soft Cream `#FFFFFF` | Soft Charcoal `#262C30` |
| **Primer (Sage Mint)** | `#7EB39B` / `#528C73` | `#92C5AE` |
| **Streak & Sorotan (Warm Peach)** | `#F0A289` | `#F2B5A0` |
| **Target & Analitik (Powder Sky)** | `#89B5D8` | `#9AC2E0` |
| **Kategori & Lencana (Soft Lavender)** | `#B3A2D7` | `#C1B3E2` |
| **Poin & Penghargaan (Buttercream)** | `#EBC978` | `#ECD18F` |
| **Peringatan Lembut (Dusty Rose)** | `#E4A1B2` | `#E8B1BF` |
