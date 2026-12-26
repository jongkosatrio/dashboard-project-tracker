# Rancangan Aplikasi Progress Tracker (Target & Kebiasaan)

## 1. Ringkasan Eksekutif
**Nama Konsep:** HabitFlow / GoalPulse *(dapat disesuaikan)*  
**Tujuan:** Membantu pengguna membangun kebiasaan positif secara konsisten dan memantau pencapaian target jangka pendek maupun jangka panjang dalam satu platform yang terintegrasi, intuitif, dan memotivasi.

### Masalah yang Diselesaikan
* Banyak orang menetapkan target besar, tetapi gagal karena tidak memecahnya menjadi kebiasaan harian yang terukur.
* Aplikasi pelacak kebiasaan sering kali terpisah dari pelacak target/proyek, sehingga pengguna kehilangan konteks "mengapa" mereka melakukan suatu kebiasaan.
* Kurangnya visualisasi progres yang jelas membuat motivasi cepat menurun.

### Target Pengguna
* Pelajar dan mahasiswa (target belajar, persiapan ujian).
* Pekerja profesional (pengembangan karier, manajemen waktu, proyek sampingan).
* Individu yang fokus pada pengembangan diri (kesehatan, kebugaran, membaca, finansial).

---

## 2. Fitur Utama (Core Features)

### A. Manajemen Kebiasaan (Habit Tracker)
* **Tipe Kebiasaan:**
  * *Boolean (Ya/Tidak):* Contoh: "Minum vitamin", "Merapikan tempat tidur".
  * *Kuantitatif (Target Angka):* Contoh: "Minum air 2000 ml", "Membaca 20 halaman".
  * *Berbasis Waktu (Timer):* Contoh: "Meditasi 15 menit", "Belajar koding 1 jam".
* **Penjadwalan Fleksibel:** Harian, hari tertentu dalam seminggu (mis. Senin, Rabu, Jumat), atau target frekuensi per minggu (mis. 3x seminggu bebas hari).
* **Sistem Streak & Streak Freeze:** Menghitung rentetan hari konsisten, dilengkapi fitur *streak freeze* (izin libur terbatas) agar pengguna tidak langsung patah semangat saat berhalangan.

### B. Manajemen Target (Goal Tracker)
* **Hierarki Target:** Target Besar (*Main Goal*) $\rightarrow$ Tonggak Pencapaian (*Milestones*) $\rightarrow$ Tugas Harian/Kebiasaan.
* **Tenggat Waktu (Deadline):** Hitung mundur menuju tanggal target.
* **Kalkulasi Progres Otomatis:** Persentase penyelesaian (0% – 100%) yang diperbarui otomatis berdasarkan *milestone* yang selesai atau akumulasi log kebiasaan.

### C. Integrasi Kebiasaan ke Target (Kunci Utama)
* Pengguna dapat menautkan kebiasaan rutin ke target tertentu.
* *Contoh:* Target **"Menyelesaikan Buku 300 Halaman dalam 1 Bulan"** ditautkan dengan kebiasaan **"Membaca 10 Halaman/Hari"**. Setiap kali kebiasaan dicentang, progres target utama ikut bertambah secara otomatis.

### D. Analitik & Visualisasi Data
* **Heatmap Konsistensi:** Tampilan kalender kotak-kotak (seperti *GitHub Contribution Graph*) untuk melihat kepadatan aktivitas selama setahun.
* **Grafik Tren:** Grafik batang/garis untuk tingkat penyelesaian (*completion rate*) mingguan dan bulanan.
* **Refleksi Singkat (Micro-Journaling):** Kolom catatan opsional saat *check-in* untuk mencatat kendala atau perasaan hari itu.

### E. Pengingat & Gamifikasi
* **Notifikasi Pintar:** Pengingat berdasarkan waktu (mis. pukul 07.00) atau pemicu kebiasaan (*habit stacking*, mis. "Setelah sarapan").
* **Sistem Poin & Lencana (Badges):** Penghargaan untuk pencapaian tertentu (mis. *7-Day Streak*, *First Goal Completed*).

---

## 3. Alur Pengguna (User Flow)

1. **Onboarding:**
   * Pengguna mendaftar/masuk.
   * Memilih 1–3 area fokus utama (Kesehatan, Karier, Keuangan, Belajar, dll.).
   * Membuat 1 target pertama dan 1 kebiasaan pendukung dengan panduan cepat (*template* siap pakai).
2. **Aktivitas Harian (Daily Check-in):**
   * Membuka aplikasi $\rightarrow$ Langsung melihat daftar kebiasaan dan tugas untuk **"Hari Ini"**.
   * Menekan tombol centang (*tap*) atau memasukkan angka progres.
   * Mendapatkan umpan balik visual/animasi instan.
3. **Evaluasi Mingguan (Weekly Review):**
   * Di akhir pekan, aplikasi menampilkan ringkasan skor konsistensi, kebiasaan terbaik, dan kebiasaan yang perlu diperbaiki untuk minggu depan.

---

## 4. Struktur Halaman (UI/UX & Navigasi)

Navigasi utama menggunakan *Bottom Navigation Bar* (untuk Mobile) atau *Sidebar* (untuk Web) dengan 4 menu inti:

1. **Hari Ini (Dashboard Utama):**
   * Ringkasan progres harian (lingkaran persentase).
   * Filter waktu: Pagi, Siang, Malam, Kapan Saja.
   * Daftar kartu kebiasaan (*swipe* kanan untuk selesai, *tap* untuk detail/catatan).
2. **Target (Goals):**
   * Daftar target aktif beserta *progress bar* dan sisa hari.
   * Tombol tambah target baru dan tab arsip target yang sudah tercapai.
3. **Statistik (Insights):**
   * *Heatmap* tahunan, persentase keberhasilan per kategori, dan daftar *streak* terpanjang.
4. **Profil & Pengaturan:**
   * Pengaturan tema (Terang/Gelap), preferensi notifikasi, ekspor data (CSV/JSON), dan manajemen akun.

---

## 5. Rekomendasi Arsitektur & Tech Stack

Pemilihan teknologi dapat disesuaikan dengan platform yang ingin diprioritaskan:

| Komponen | Opsi 1: Web App / PWA (Cepat & Lintas Platform) | Opsi 2: Mobile Native/Cross-Platform |
| :--- | :--- | :--- |
| **Frontend** | Next.js (React) + Tailwind CSS | Flutter atau React Native (Expo) |
| **State Management** | Zustand / TanStack Query | Riverpod (Flutter) / Zustand (RN) |
| **Backend & API** | Next.js API Routes / Node.js (Express) | Supabase / Firebase / NestJS |
| **Database** | PostgreSQL (via Supabase / Neon) | PostgreSQL / Firestore + SQLite (Offline) |
| **Autentikasi** | Supabase Auth / NextAuth.js | Firebase Auth / Supabase Auth |
| **Visualisasi Grafik**| Recharts / Chart.js | FL Chart (Flutter) / Victory Native |

> **Catatan Penting:** Disarankan menerapkan pendekatan **Offline-First** (menyimpan data sementara di penyimpanan lokal perangkat lalu sinkronisasi ke *cloud*) agar pengguna tetap bisa melakukan *check-in* tanpa koneksi internet.

---

## 6. Skema Basis Data (Database Schema)

Berikut adalah rancangan tabel relasional (SQL) inti:

### 1. `users`
* `id` (UUID, Primary Key)
* `email` (String, Unique)
* `name` (String)
* `timezone` (String) — *Penting untuk akurasi reset harian dan streak*
* `created_at` (Timestamp)

### 2. `goals`
* `id` (UUID, Primary Key)
* `user_id` (UUID, Foreign Key $\rightarrow$ `users.id`)
* `title` (String)
* `description` (Text, Nullable)
* `category` (String)
* `target_value` (Float, Nullable) — *Misal: 300 (halaman)*
* `current_value` (Float, Default: 0)
* `unit` (String, Nullable) — *Misal: "halaman", "km", "rupiah"*
* `deadline` (Date, Nullable)
* `status` (Enum: `active`, `completed`, `archived`)
* `created_at` (Timestamp)

### 3. `milestones`
* `id` (UUID, Primary Key)
* `goal_id` (UUID, Foreign Key $\rightarrow$ `goals.id`)
* `title` (String)
* `is_completed` (Boolean, Default: false)
* `order_index` (Integer)

### 4. `habits`
* `id` (UUID, Primary Key)
* `user_id` (UUID, Foreign Key $\rightarrow$ `users.id`)
* `goal_id` (UUID, Foreign Key $\rightarrow$ `goals.id`, Nullable) — *Opsional jika terhubung ke target*
* `title` (String)
* `type` (Enum: `boolean`, `numeric`, `timer`)
* `target_per_day` (Float, Default: 1)
* `unit` (String, Nullable)
* `frequency_days` (JSON/Array) — *Misal: `[1, 2, 3, 4, 5]` untuk Senin–Jumat*
* `reminder_time` (Time, Nullable)
* `current_streak` (Integer, Default: 0)
* `longest_streak` (Integer, Default: 0)
* `is_archived` (Boolean, Default: false)

### 5. `habit_logs`
* `id` (UUID, Primary Key)
* `habit_id` (UUID, Foreign Key $\rightarrow$ `habits.id`)
* `log_date` (Date)
* `value_achieved` (Float)
* `is_completed` (Boolean)
* `notes` (Text, Nullable)
* `created_at` (Timestamp)

---

## 7. Roadmap Pengembangan

### Fase 1: MVP (Minimum Viable Product) — *Minggu 1–4*
* Autentikasi pengguna (Login/Register).
* CRUD (Create, Read, Update, Delete) Kebiasaan dan Target.
* Tampilan Dashboard "Hari Ini" untuk *check-in* harian.
* Penghitungan *streak* dasar dan *progress bar* target.

### Fase 2: Analitik & Pengalaman Pengguna — *Minggu 5–8*
* Penautan otomatis antara Kebiasaan dan Target.
* Halaman Statistik (*Heatmap* dan grafik mingguan).
* Fitur *Dark Mode*, pengingat/notifikasi, dan catatan harian (*micro-journaling*).
* Dukungan mode *offline* (PWA / penyimpanan lokal).

### Fase 3: Ekosistem & Fitur Lanjutan — *Minggu 9+*
* Gamifikasi (Lencana, *Streak Freeze*).
* Widget layar utama (*Home Screen Widget* untuk Android/iOS).
* *AI Coach* (saran penyesuaian target otomatis jika pengguna sering gagal di hari tertentu).
* Fitur sosial/akuntabilitas (berbagi progres dengan teman atau grup kecil).