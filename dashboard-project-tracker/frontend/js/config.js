// Konfigurasi frontend terpisah (dapat menargetkan server backend di URL mana pun)
const savedApiUrl = localStorage.getItem('habitflow_api_url');
export const API_BASE_URL = savedApiUrl || 'http://localhost:4000/api';

export const FOCUS_AREAS = [
  'Kesehatan',
  'Belajar',
  'Karier',
  'Kebugaran',
  'Keuangan',
  'Pengembangan Diri',
];

export const CATEGORY_COLOR_MAP = {
  Kesehatan: 'sage',
  Belajar: 'lavender',
  Karier: 'sky',
  Kebugaran: 'peach',
  Keuangan: 'butter',
  'Pengembangan Diri': 'rose',
};

export const TIME_OF_DAY_OPTIONS = [
  { id: 'all', label: 'Semua' },
  { id: 'morning', label: 'Pagi' },
  { id: 'afternoon', label: 'Siang' },
  { id: 'evening', label: 'Malam' },
  { id: 'anytime', label: 'Kapan Saja' },
];

export const TIME_OF_DAY_LABELS = {
  morning: 'Pagi',
  afternoon: 'Siang',
  evening: 'Malam',
  anytime: 'Kapan Saja',
};

export const WEEKDAYS = [
  { id: 1, short: 'Sen', full: 'Senin' },
  { id: 2, short: 'Sel', full: 'Selasa' },
  { id: 3, short: 'Rab', full: 'Rabu' },
  { id: 4, short: 'Kam', full: 'Kamis' },
  { id: 5, short: 'Jum', full: 'Jumat' },
  { id: 6, short: 'Sab', full: 'Sabtu' },
  { id: 7, short: 'Min', full: 'Minggu' },
];

export const TIMEZONES = [
  { value: 'Asia/Jakarta', label: 'WIB — Asia/Jakarta (UTC+7)' },
  { value: 'Asia/Makassar', label: 'WITA — Asia/Makassar (UTC+8)' },
  { value: 'Asia/Jayapura', label: 'WIT — Asia/Jayapura (UTC+9)' },
  { value: 'Asia/Singapore', label: 'SGT — Asia/Singapore (UTC+8)' },
  { value: 'UTC', label: 'UTC' },
];

// Template siap pakai untuk wizard Onboarding (Bagian 3 rancangan)
export const ONBOARDING_TEMPLATES = [
  {
    id: 'book',
    label: 'Selesaikan 1 Buku (300 Halaman)',
    category: 'Belajar',
    goal: {
      title: 'Menyelesaikan Buku 300 Halaman dalam 1 Bulan',
      description: 'Membaca konsisten setiap hari agar satu buku selesai tepat waktu.',
      category: 'Belajar',
      target_value: 300,
      unit: 'halaman',
      milestones: ['Selesaikan 100 halaman pertama', 'Catat poin penting tengah buku', 'Tuntaskan seluruh bab'],
    },
    habit: {
      title: 'Membaca 10 Halaman/Hari',
      category: 'Belajar',
      type: 'numeric',
      target_per_day: 10,
      unit: 'halaman',
      time_of_day: 'evening',
      reminder_time: '20:30',
      habit_stack_cue: 'Setelah menyeduh teh malam',
    },
  },
  {
    id: 'hydration',
    label: 'Hidrasi Sehat 60 Liter / Bulan',
    category: 'Kesehatan',
    goal: {
      title: 'Minum Air 60.000 ml dalam 30 Hari',
      description: 'Menjaga hidrasi harian agar tubuh bugar dan fokus terjaga.',
      category: 'Kesehatan',
      target_value: 60000,
      unit: 'ml',
      milestones: ['Minggu 1 konsisten 2L/hari', 'Minggu 2–3 stabil tanpa lupa', 'Tercapai 60 liter penuh'],
    },
    habit: {
      title: 'Minum Air 2000 ml',
      category: 'Kesehatan',
      type: 'numeric',
      target_per_day: 2000,
      unit: 'ml',
      time_of_day: 'anytime',
      reminder_time: '10:00',
      habit_stack_cue: 'Setiap jeda antar aktivitas',
    },
  },
  {
    id: 'coding',
    label: 'Belajar Skill Baru 20 Jam',
    category: 'Karier',
    goal: {
      title: 'Belajar Koding 1.200 Menit Bulan Ini',
      description: 'Membangun kebiasaan belajar mendalam setiap hari kerja.',
      category: 'Karier',
      target_value: 1200,
      unit: 'menit',
      milestones: ['Selesaikan fundamental', 'Bangun proyek mini pertama', 'Publikasikan hasil karya'],
    },
    habit: {
      title: 'Belajar Koding 45 Menit',
      category: 'Karier',
      type: 'timer',
      target_per_day: 45,
      unit: 'menit',
      time_of_day: 'afternoon',
      reminder_time: '16:30',
      habit_stack_cue: 'Setelah menyelesaikan pekerjaan utama',
    },
  },
];

export function getCategoryColor(category) {
  return CATEGORY_COLOR_MAP[category] || 'sage';
}

export function escapeHtml(str) {
  if (str === null || str === undefined) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function getLocalTodayIso() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function shiftIsoDate(dateStr, delta) {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + delta));
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(
    dt.getUTCDate()
  ).padStart(2, '0')}`;
}

export function formatIndonesianDate(dateStr) {
  if (!dateStr) return '';
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.toLocaleDateString('id-ID', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

export function getGreetingText() {
  const hour = new Date().getHours();
  if (hour < 11) return 'Selamat pagi';
  if (hour < 15) return 'Selamat siang';
  if (hour < 18) return 'Selamat sore';
  return 'Selamat malam';
}

export function computeStepperStep(habit) {
  const target = Number(habit.target_per_day || 1);
  if (target >= 1000) return 250;
  if (target >= 100) return 25;
  if (target >= 20) return 5;
  if (target >= 10) return 2;
  return 1;
}

export const ICONS = {
  check: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg>',
  plus: '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 5v14M5 12h14"/></svg>',
  flame: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3q1 4 4 6.5t3 5.5a7 7 0 1 1-14 0c0-1.5.5-3.2 1.5-4.5q1 1.5 2.5 1.5 0-5 3-9Z"/></svg>',
  snow: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2v20M2 12h20M4.9 4.9l14.2 14.2M19.1 4.9 4.9 19.1"/></svg>',
  note: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z"/><path d="M14 2v6h6M8 13h8M8 17h5"/></svg>',
  edit: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>',
  trash: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14"/></svg>',
  link: '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M10 13a5 5 0 0 0 7.5.5l2.5-2.5a5 5 0 0 0-7-7l-1.5 1.5"/><path d="M14 11a5 5 0 0 0-7.5-.5L4 13a5 5 0 0 0 7 7l1.5-1.5"/></svg>',
  clock: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>',
  play: '<svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><polygon points="6,4 20,12 6,20"/></svg>',
  pause: '<svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="4" width="4" height="16"/><rect x="14" y="4" width="4" height="16"/></svg>',
  download: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12m0 0 4-4m-4 4-4-4M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2"/></svg>',
  close: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 6 6 18M6 6l12 12"/></svg>',
  trophy: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9H4a2 2 0 0 1-2-2V5h4M18 9h2a2 2 0 0 0 2-2V5h-4M6 4h12v7a6 6 0 0 1-12 0V4ZM12 17v4M8 21h8"/></svg>',
  spark: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m12 3 2.2 5.8L20 11l-5.8 2.2L12 19l-2.2-5.8L4 11l5.8-2.2Z"/></svg>',
  chevLeft: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m15 18-6-6 6-6"/></svg>',
  chevRight: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m9 18 6-6-6-6"/></svg>',
};
