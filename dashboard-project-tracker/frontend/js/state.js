import { getLocalTodayIso } from './config.js';
import { getOfflineQueue } from './api.js';

const listeners = new Set();

export const state = {
  user: null,
  activeTab: 'today',
  selectedDate: getLocalTodayIso(),
  timeFilter: 'all',
  goalStatusTab: 'active',
  trendPeriod: 'weekly',
  isOnline: navigator.onLine,
  pendingSyncCount: getOfflineQueue().length,

  todayData: null,
  goals: [],
  insightsOverview: null,
  heatmapData: null,
  trendsData: null,
  weeklyReview: null,

  // Timer aktif per kebiasaan (habitId -> { running, seconds, intervalId })
  timers: new Map(),
};

export function subscribe(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function notify() {
  state.pendingSyncCount = getOfflineQueue().length;
  listeners.forEach((fn) => fn(state));
}

export function applyTheme(theme) {
  const valid = theme === 'pastel-dark' ? 'pastel-dark' : 'pastel-light';
  document.documentElement.setAttribute('data-theme', valid);
  localStorage.setItem('habitflow_theme', valid);
}

export function getSavedTheme() {
  return localStorage.getItem('habitflow_theme') || 'pastel-light';
}

export function showToast(message, type = 'success') {
  const root = document.getElementById('toast-root');
  if (!root) return;
  const el = document.createElement('div');
  el.className = `toast ${type === 'error' ? 'toast-error' : type === 'badge' ? 'toast-badge' : ''}`;
  el.textContent = message;
  root.appendChild(el);

  setTimeout(() => {
    el.style.opacity = '0';
    el.style.transform = 'translateY(8px)';
    el.style.transition = 'opacity 200ms ease, transform 200ms ease';
    setTimeout(() => el.remove(), 220);
  }, 3400);
}

export function openModal(title, bodyHtml, onMount) {
  const root = document.getElementById('modal-root');
  root.innerHTML = `
    <div class="modal-backdrop" id="active-modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="modal-title-heading">
      <div class="modal-panel">
        <div class="modal-header">
          <h2 id="modal-title-heading" style="font-size:1.2rem;">${title}</h2>
          <button type="button" class="btn-icon" id="modal-close-btn" aria-label="Tutup modal">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 6 6 18M6 6l12 12"/></svg>
          </button>
        </div>
        <div id="modal-body-slot">${bodyHtml}</div>
      </div>
    </div>
  `;

  const backdrop = document.getElementById('active-modal-backdrop');
  const closeBtn = document.getElementById('modal-close-btn');
  const escHandler = (e) => {
    if (e.key === 'Escape') closeModal();
  };

  const cleanupAndClose = () => {
    document.removeEventListener('keydown', escHandler);
    root.innerHTML = '';
  };

  closeBtn.addEventListener('click', cleanupAndClose);
  backdrop.addEventListener('click', (e) => {
    if (e.target === backdrop) cleanupAndClose();
  });
  document.addEventListener('keydown', escHandler);

  if (typeof onMount === 'function') {
    onMount(document.getElementById('modal-body-slot'), cleanupAndClose);
  }
}

export function closeModal() {
  const root = document.getElementById('modal-root');
  if (root) root.innerHTML = '';
}
