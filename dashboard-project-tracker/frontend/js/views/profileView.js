import { FOCUS_AREAS, TIMEZONES, ICONS, API_BASE_URL, escapeHtml } from '../config.js';
import { apiRequest, downloadExportFile, syncOfflineQueue } from '../api.js';
import { state, applyTheme, showToast, notify } from '../state.js';

/**
 * Merender Halaman 4: Profil & Pengaturan (Tema Pastel Terang/Gelap, Notifikasi, Ekspor CSV/JSON, Akun).
 */
export function renderProfileView(container, callbacks) {
  const { onLogout, refreshAll } = callbacks;
  const user = state.user || {};
  let selectedFocus = Array.isArray(user.focus_areas) ? [...user.focus_areas] : [];
  const currentTheme = document.documentElement.getAttribute('data-theme') || user.theme || 'pastel-light';

  container.innerHTML = `
    <div class="page-header">
      <div>
        <h1 class="page-title">Profil &amp; Pengaturan</h1>
        <p class="page-subtitle">Sesuaikan tema pastel, zona waktu reset harian, pengingat, serta ekspor data Anda.</p>
      </div>
    </div>

    <div class="profile-grid">
      <!-- Pengaturan Akun & Area Fokus -->
      <section class="card">
        <div class="card-head">
          <h2 class="card-title">Informasi Akun &amp; Zona Waktu</h2>
          <span class="pill pill-sage">${escapeHtml(user.email || '')}</span>
        </div>

        <form id="profile-form">
          <div class="form-group">
            <label class="form-label" for="prof-name">Nama Tampilan</label>
            <input class="form-input" id="prof-name" required value="${escapeHtml(user.name || '')}" />
          </div>

          <div class="form-group">
            <label class="form-label" for="prof-tz">Zona Waktu (Akurasi Reset Harian &amp; Streak)</label>
            <select class="form-select" id="prof-tz">
              ${TIMEZONES.map(
                (tz) =>
                  `<option value="${tz.value}" ${user.timezone === tz.value ? 'selected' : ''}>${escapeHtml(
                    tz.label
                  )}</option>`
              ).join('')}
            </select>
          </div>

          <div class="form-group">
            <label class="form-label">Area Fokus Utama (Maksimal 3)</label>
            <div class="chip-grid" id="prof-focus-chips" style="margin:6px 0 0;">
              ${FOCUS_AREAS.map(
                (area) => `
                  <button type="button" class="choice-chip ${selectedFocus.includes(area) ? 'selected' : ''}" data-prof-area="${escapeHtml(
                  area
                )}">
                    ${escapeHtml(area)}
                  </button>`
              ).join('')}
            </div>
          </div>

          <button type="submit" class="btn btn-primary" style="margin-top:8px;" id="btn-save-profile">
            Simpan Pengaturan Profil
          </button>
        </form>
      </section>

      <!-- Tema Pastel, Notifikasi, Ekspor & Sinkronisasi -->
      <div style="display:flex;flex-direction:column;gap:18px;">
        <section class="card">
          <h2 class="card-title">Tema Tampilan Warna Pastel</h2>
          <p class="page-subtitle" style="font-size:0.83rem;margin-top:4px;">
            Pilih mode terang yang hangat atau mode gelap pastel yang lembut di mata.
          </p>

          <div class="theme-picker">
            <button type="button" class="theme-option ${currentTheme === 'pastel-light' ? 'active' : ''}" data-theme-choice="pastel-light" id="btn-theme-light">
              <div class="theme-preview-dots">
                <span style="background:#FAF8F5;"></span>
                <span style="background:#7EB39B;"></span>
                <span style="background:#F0A289;"></span>
                <span style="background:#89B5D8;"></span>
              </div>
              <div>
                <div style="font-family:var(--font-display);font-weight:700;font-size:0.9rem;">Pastel Terang</div>
                <div style="font-size:0.76rem;color:var(--text-secondary);">Warm Milk &amp; Botanical</div>
              </div>
            </button>

            <button type="button" class="theme-option ${currentTheme === 'pastel-dark' ? 'active' : ''}" data-theme-choice="pastel-dark" id="btn-theme-dark">
              <div class="theme-preview-dots">
                <span style="background:#1D2225;"></span>
                <span style="background:#92C5AE;"></span>
                <span style="background:#F2B5A0;"></span>
                <span style="background:#9AC2E0;"></span>
              </div>
              <div>
                <div style="font-family:var(--font-display);font-weight:700;font-size:0.9rem;">Pastel Gelap</div>
                <div style="font-size:0.76rem;color:var(--text-secondary);">Soft Slate &amp; Desaturated</div>
              </div>
            </button>
          </div>
        </section>

        <section class="card">
          <h2 class="card-title" style="margin-bottom:8px;">Preferensi &amp; Ekspor Data</h2>

          <div class="switch-row">
            <div>
              <div style="font-weight:600;font-size:0.9rem;">Notifikasi Pengingat Pintar</div>
              <div style="font-size:0.78rem;color:var(--text-secondary);">Ingatkan jadwal kebiasaan berdasarkan jam &amp; habit stacking.</div>
            </div>
            <button type="button" class="btn btn-sm ${
              user.notifications_enabled ? 'btn-primary' : 'btn-soft'
            }" id="btn-toggle-notif">
              ${user.notifications_enabled ? 'Aktif' : 'Nonaktif'}
            </button>
          </div>

          <div class="switch-row">
            <div>
              <div style="font-weight:600;font-size:0.9rem;">Ekspor Data Pribadi</div>
              <div style="font-size:0.78rem;color:var(--text-secondary);">Unduh seluruh target, kebiasaan, dan riwayat check-in Anda.</div>
            </div>
            <div style="display:flex;gap:8px;">
              <button type="button" class="btn btn-sm btn-pastel-sky" id="btn-export-csv">${ICONS.download} CSV</button>
              <button type="button" class="btn btn-sm btn-pastel-lavender" id="btn-export-json">${ICONS.download} JSON</button>
            </div>
          </div>

          <div class="switch-row">
            <div>
              <div style="font-weight:600;font-size:0.9rem;">Sinkronisasi Offline-First</div>
              <div style="font-size:0.78rem;color:var(--text-secondary);">
                API Backend: <code>${escapeHtml(API_BASE_URL)}</code> &bull; Antrean tertunda: <strong class="tabular">${state.pendingSyncCount}</strong>
              </div>
            </div>
            <button type="button" class="btn btn-sm btn-soft" id="btn-sync-now">Sinkronkan</button>
          </div>

          <div style="margin-top:16px;display:flex;justify-content:flex-end;">
            <button type="button" class="btn btn-danger-soft" id="btn-logout">Keluar dari Akun</button>
          </div>
        </section>
      </div>
    </div>
  `;

  // Pilih area fokus
  container.querySelectorAll('[data-prof-area]').forEach((chip) => {
    chip.addEventListener('click', () => {
      const area = chip.getAttribute('data-prof-area');
      if (selectedFocus.includes(area)) {
        selectedFocus = selectedFocus.filter((a) => a !== area);
      } else if (selectedFocus.length < 3) {
        selectedFocus.push(area);
      } else {
        showToast('Maksimal 3 area fokus utama.', 'error');
      }
      chip.classList.toggle('selected', selectedFocus.includes(area));
    });
  });

  // Simpan profil
  container.querySelector('#profile-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const name = container.querySelector('#prof-name').value.trim();
    const timezone = container.querySelector('#prof-tz').value;
    try {
      const res = await apiRequest('/auth/profile', {
        method: 'PUT',
        body: { name, timezone, focus_areas: selectedFocus },
      });
      state.user = res.user;
      showToast('Profil & zona waktu berhasil diperbarui.');
      notify();
      renderProfileView(container, callbacks);
    } catch (err) {
      showToast(err.message, 'error');
    }
  });

  // Pilih tema pastel
  container.querySelectorAll('[data-theme-choice]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const nextTheme = btn.getAttribute('data-theme-choice');
      applyTheme(nextTheme);
      if (state.user) state.user.theme = nextTheme;
      renderProfileView(container, callbacks);
      try {
        await apiRequest('/auth/profile', { method: 'PUT', body: { theme: nextTheme } });
        showToast(`Tema diubah ke ${nextTheme === 'pastel-dark' ? 'Pastel Gelap' : 'Pastel Terang'}.`);
      } catch {
        // Tema sudah diterapkan secara lokal
      }
    });
  });

  // Toggle notifikasi
  container.querySelector('#btn-toggle-notif').addEventListener('click', async () => {
    const nextVal = !user.notifications_enabled;
    if (nextVal && 'Notification' in window && Notification.permission === 'default') {
      try {
        await Notification.requestPermission();
      } catch {
        // Abaikan jika browser memblokir
      }
    }
    try {
      const res = await apiRequest('/auth/profile', {
        method: 'PUT',
        body: { notifications_enabled: nextVal },
      });
      state.user = res.user;
      showToast(nextVal ? 'Notifikasi pengingat diaktifkan.' : 'Notifikasi pengingat dinonaktifkan.');
      renderProfileView(container, callbacks);
    } catch (err) {
      showToast(err.message, 'error');
    }
  });

  // Ekspor CSV & JSON
  container.querySelector('#btn-export-csv').addEventListener('click', async () => {
    try {
      await downloadExportFile('csv');
      showToast('Ekspor CSV berhasil diunduh.');
    } catch (err) {
      showToast(err.message, 'error');
    }
  });
  container.querySelector('#btn-export-json').addEventListener('click', async () => {
    try {
      await downloadExportFile('json');
      showToast('Ekspor JSON berhasil diunduh.');
    } catch (err) {
      showToast(err.message, 'error');
    }
  });

  // Sinkronisasi manual
  container.querySelector('#btn-sync-now').addEventListener('click', async () => {
    const res = await syncOfflineQueue();
    notify();
    if (res.synced > 0) {
      showToast(`${res.synced} aksi offline berhasil disinkronkan ke server.`);
      await refreshAll();
    } else {
      showToast('Semua data sudah sinkron dengan server backend.');
    }
  });

  // Keluar
  container.querySelector('#btn-logout').addEventListener('click', onLogout);
}
