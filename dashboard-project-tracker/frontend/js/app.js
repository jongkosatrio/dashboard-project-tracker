import { escapeHtml } from './config.js';
import {
  apiRequest,
  getAuthToken,
  setAuthToken,
  clearUserCache,
  syncOfflineQueue,
} from './api.js';
import {
  state,
  subscribe,
  notify,
  applyTheme,
  getSavedTheme,
  showToast,
} from './state.js';
import { bindChartTooltips } from './components/charts.js';
import { renderAuthOrOnboarding } from './views/authOnboardingView.js';
import { renderTodayView } from './views/todayView.js';
import { renderGoalsView } from './views/goalsView.js';
import { renderInsightsView } from './views/insightsView.js';
import { renderProfileView } from './views/profileView.js';

const authRoot = document.getElementById('auth-root');
const appRoot = document.getElementById('app-root');
const mainContent = document.getElementById('main-content');
const sidebarUserCard = document.getElementById('sidebar-user-card');
const sidebarSyncSlot = document.getElementById('sidebar-sync-slot');
const mobileSyncSlot = document.getElementById('mobile-sync-slot');

let lastRemindedKey = '';

function updateShellChrome() {
  // Update status aktif pada Sidebar & Bottom Navigation
  document.querySelectorAll('[data-tab]').forEach((btn) => {
    const isActive = btn.getAttribute('data-tab') === state.activeTab;
    btn.classList.toggle('active', isActive);
    btn.setAttribute('aria-current', isActive ? 'page' : 'false');
  });

  // Update kartu mini pengguna di sidebar
  if (state.user && sidebarUserCard) {
    const initials = (state.user.name || 'U')
      .split(' ')
      .map((w) => w[0])
      .slice(0, 2)
      .join('')
      .toUpperCase();

    sidebarUserCard.innerHTML = `
      <div class="user-mini-top">
        <div class="avatar-circle">${escapeHtml(initials)}</div>
        <div style="min-width:0;">
          <div class="user-mini-name">${escapeHtml(state.user.name)}</div>
          <div style="font-size:0.74rem;color:var(--text-muted);">${escapeHtml(state.user.timezone || 'Asia/Jakarta')}</div>
        </div>
      </div>
      <div class="user-mini-stats">
        <span class="pill pill-butter tabular">${state.user.points || 0} Poin</span>
        <span class="pill pill-sky tabular">${state.user.streak_freezes_available || 0} Freeze</span>
      </div>
    `;
  }

  // Update indikator sinkronisasi online/offline
  const syncHtml = `
    <div class="sync-status ${state.isOnline ? '' : 'offline'}">
      <span class="sync-dot"></span>
      <span>${
        !state.isOnline
          ? `Offline (${state.pendingSyncCount} antre)`
          : state.pendingSyncCount > 0
          ? `Menyinkronkan (${state.pendingSyncCount})`
          : 'Tersinkron'
      }</span>
    </div>
  `;
  if (sidebarSyncSlot) sidebarSyncSlot.innerHTML = syncHtml;
  if (mobileSyncSlot) mobileSyncSlot.innerHTML = syncHtml;
}

async function preloadGoalsForHabitModal() {
  try {
    const res = await apiRequest('/goals', { cacheKey: 'goals_all' });
    state.goals = res.goals || [];
  } catch {
    // Gunakan cache/array kosong bila gagal
  }
}

async function renderActiveView() {
  updateShellChrome();
  const callbacks = {
    refreshAll: async () => {
      await preloadGoalsForHabitModal();
      await renderActiveView();
    },
    switchTab: (tabName) => {
      state.activeTab = tabName;
      renderActiveView();
    },
    onLogout: () => {
      state.timers.forEach((t) => clearInterval(t.intervalId));
      state.timers.clear();
      setAuthToken(null);
      clearUserCache();
      state.user = null;
      showAuthScreen();
      showToast('Anda telah keluar dari akun.');
    },
  };

  try {
    if (state.activeTab === 'today') {
      await renderTodayView(mainContent, callbacks);
    } else if (state.activeTab === 'goals') {
      await renderGoalsView(mainContent, callbacks);
    } else if (state.activeTab === 'insights') {
      await renderInsightsView(mainContent);
    } else if (state.activeTab === 'profile') {
      renderProfileView(mainContent, callbacks);
    }
    updateShellChrome();
  } catch (err) {
    if (err.status === 401) {
      setAuthToken(null);
      state.user = null;
      showAuthScreen();
      return;
    }
    mainContent.innerHTML = `
      <div class="empty-state">
        <h3>Gagal memuat halaman</h3>
        <p style="margin-bottom:14px;">${escapeHtml(err.message)}</p>
        <button type="button" class="btn btn-primary" id="btn-retry-view">Coba Lagi</button>
      </div>
    `;
    mainContent.querySelector('#btn-retry-view')?.addEventListener('click', () => renderActiveView());
  }
}

function showAuthScreen() {
  appRoot.classList.add('hidden');
  authRoot.classList.remove('hidden');
  renderAuthOrOnboarding(authRoot, async () => {
    await enterAppShell();
  });
}

async function enterAppShell() {
  authRoot.classList.add('hidden');
  appRoot.classList.remove('hidden');
  await preloadGoalsForHabitModal();
  await renderActiveView();
}

/**
 * Penjadwal pengingat lokal sederhana untuk kebiasaan dengan reminder_time (Bagian 2E).
 */
function startReminderLoop() {
  setInterval(() => {
    if (!state.user?.notifications_enabled || !state.todayData?.habits) return;
    const now = new Date();
    const hhmm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    const todayKey = `${now.toISOString().slice(0, 10)}_${hhmm}`;
    if (todayKey === lastRemindedKey) return;

    const dueHabits = state.todayData.habits.filter(
      (h) => h.reminder_time === hhmm && !h.today_log?.is_completed
    );

    if (dueHabits.length > 0) {
      lastRemindedKey = todayKey;
      dueHabits.forEach((h) => {
        const msg = h.habit_stack_cue
          ? `Waktunya "${h.title}" (${h.habit_stack_cue})`
          : `Waktunya menjalankan kebiasaan "${h.title}"`;
        showToast(msg);
        if ('Notification' in window && Notification.permission === 'granted') {
          new Notification('Pengingat HabitFlow', { body: msg });
        }
      });
    }
  }, 30000);
}

async function bootstrap() {
  applyTheme(getSavedTheme());
  bindChartTooltips(mainContent);
  subscribe(updateShellChrome);

  // Navigasi 4 menu utama (Desktop & Mobile)
  document.querySelectorAll('[data-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.activeTab = btn.getAttribute('data-tab');
      renderActiveView();
    });
  });

  // Listener Online/Offline untuk Offline-First sync
  window.addEventListener('online', async () => {
    state.isOnline = true;
    notify();
    const res = await syncOfflineQueue();
    if (res.synced > 0) {
      showToast(`Koneksi kembali! ${res.synced} check-in offline tersinkronisasi.`);
      if (state.user) await renderActiveView();
    }
    notify();
  });
  window.addEventListener('offline', () => {
    state.isOnline = false;
    notify();
    showToast('Anda sedang offline. Check-in akan disimpan lokal dan disinkronkan otomatis.', 'error');
  });

  startReminderLoop();

  // Cek sesi tersimpan
  const token = getAuthToken();
  if (!token) {
    showAuthScreen();
    return;
  }

  try {
    const res = await apiRequest('/auth/me', { cacheKey: 'auth_me' });
    state.user = res.user;
    applyTheme(res.user.theme || getSavedTheme());
    if (!res.user.onboarding_completed) {
      showAuthScreen();
    } else {
      await enterAppShell();
    }
  } catch {
    setAuthToken(null);
    showAuthScreen();
  }
}

bootstrap();
