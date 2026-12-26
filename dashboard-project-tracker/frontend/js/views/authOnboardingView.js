import {
  FOCUS_AREAS,
  ONBOARDING_TEMPLATES,
  escapeHtml,
  shiftIsoDate,
  getLocalTodayIso,
} from '../config.js';
import { apiRequest, setAuthToken } from '../api.js';
import { state, showToast, applyTheme } from '../state.js';

/**
 * Merender layar Login/Register atau Wizard Onboarding 3 Langkah (Bagian 3 rancangan).
 */
export function renderAuthOrOnboarding(container, onAuthenticated) {
  if (state.user && !state.user.onboarding_completed) {
    renderOnboardingWizard(container, onAuthenticated);
    return;
  }

  let mode = 'login';

  function draw() {
    container.innerHTML = `
      <div class="auth-screen">
        <div class="card auth-card">
          <div class="brand" style="padding:0 0 20px;justify-content:center;">
            <div class="brand-mark">
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 21c4.5-2.5 7-6.5 7-11.5C19 5.5 16 3 12 3S5 5.5 5 9.5C5 14.5 7.5 18.5 12 21Z"/><path d="m9.5 12 1.8 1.8L15 9.8"/></svg>
            </div>
            <div>
              <span class="brand-title">HabitFlow</span>
              <span class="brand-sub">Progress Tracker Target &amp; Kebiasaan</span>
            </div>
          </div>

          <div class="segmented-tabs" style="width:100%;display:grid;grid-template-columns:1fr 1fr;margin-bottom:20px;">
            <button type="button" class="segmented-tab ${mode === 'login' ? 'active' : ''}" id="tab-auth-login">Masuk</button>
            <button type="button" class="segmented-tab ${mode === 'register' ? 'active' : ''}" id="tab-auth-register">Daftar Baru</button>
          </div>

          <form id="auth-form">
            ${
              mode === 'register'
                ? `
              <div class="form-group">
                <label class="form-label" for="auth-name">Nama Lengkap</label>
                <input class="form-input" id="auth-name" type="text" required placeholder="Contoh: Nadia Kusuma" />
              </div>`
                : ''
            }
            <div class="form-group">
              <label class="form-label" for="auth-email">Email</label>
              <input class="form-input" id="auth-email" type="email" required placeholder="nama@email.com" value="${
                mode === 'login' ? 'demo@habitflow.app' : ''
              }" />
            </div>
            <div class="form-group">
              <label class="form-label" for="auth-password">Kata Sandi</label>
              <input class="form-input" id="auth-password" type="password" required minlength="6" placeholder="Minimal 6 karakter" value="${
                mode === 'login' ? 'demo1234' : ''
              }" />
            </div>

            <div id="auth-error" class="pill pill-rose hidden" style="width:100%;justify-content:center;padding:9px 12px;margin-bottom:14px;"></div>

            <button type="submit" class="btn btn-primary" style="width:100%;padding:12px;" id="auth-submit-btn">
              ${mode === 'login' ? 'Masuk ke HabitFlow' : 'Buat Akun & Mulai'}
            </button>
          </form>

          <div style="margin-top:16px;padding-top:16px;border-top:1px solid var(--border-soft);text-align:center;">
            <p style="font-size:0.82rem;color:var(--text-secondary);margin-bottom:10px;">
              Ingin langsung mencoba dengan data kebiasaan &amp; heatmap 90 hari?
            </p>
            <button type="button" class="btn btn-pastel-sky" style="width:100%;" id="btn-demo-login">
              Masuk Sekali Klik (Akun Demo)
            </button>
          </div>
        </div>
      </div>
    `;

    container.querySelector('#tab-auth-login').addEventListener('click', () => {
      mode = 'login';
      draw();
    });
    container.querySelector('#tab-auth-register').addEventListener('click', () => {
      mode = 'register';
      draw();
    });

    const errBox = container.querySelector('#auth-error');
    const showErr = (msg) => {
      errBox.textContent = msg;
      errBox.classList.remove('hidden');
    };

    container.querySelector('#auth-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      errBox.classList.add('hidden');
      const email = container.querySelector('#auth-email').value.trim();
      const password = container.querySelector('#auth-password').value;
      const name = mode === 'register' ? container.querySelector('#auth-name').value.trim() : undefined;

      try {
        const endpoint = mode === 'login' ? '/auth/login' : '/auth/register';
        const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Jakarta';
        const res = await apiRequest(endpoint, {
          method: 'POST',
          body: mode === 'login' ? { email, password } : { name, email, password, timezone },
        });
        setAuthToken(res.token);
        state.user = res.user;
        applyTheme(res.user.theme || 'pastel-light');
        if (!res.user.onboarding_completed) {
          renderOnboardingWizard(container, onAuthenticated);
        } else {
          showToast(`Selamat datang kembali, ${res.user.name}!`);
          onAuthenticated();
        }
      } catch (err) {
        showErr(err.message);
      }
    });

    container.querySelector('#btn-demo-login').addEventListener('click', async () => {
      errBox.classList.add('hidden');
      try {
        const res = await apiRequest('/auth/login', {
          method: 'POST',
          body: { email: 'demo@habitflow.app', password: 'demo1234' },
        });
        setAuthToken(res.token);
        state.user = res.user;
        applyTheme(res.user.theme || 'pastel-light');
        showToast('Masuk sebagai Akun Demo (Nadia Kusuma).');
        onAuthenticated();
      } catch (err) {
        showErr(err.message);
      }
    });
  }

  draw();
}

function renderOnboardingWizard(container, onComplete) {
  let step = 1;
  let selectedAreas = ['Belajar', 'Kesehatan'];
  let selectedTemplate = ONBOARDING_TEMPLATES[0];
  let customGoalTitle = selectedTemplate.goal.title;
  let customGoalTarget = selectedTemplate.goal.target_value;
  let customGoalUnit = selectedTemplate.goal.unit;
  let customHabitTitle = selectedTemplate.habit.title;
  let customHabitDaily = selectedTemplate.habit.target_per_day;

  function draw() {
    container.innerHTML = `
      <div class="auth-screen">
        <div class="card onboarding-card">
          <div class="step-dots">
            <div class="step-dot ${step >= 1 ? 'active' : ''}"></div>
            <div class="step-dot ${step >= 2 ? 'active' : ''}"></div>
            <div class="step-dot ${step >= 3 ? 'active' : ''}"></div>
          </div>

          ${
            step === 1
              ? `
            <span class="pill pill-sage" style="margin-bottom:10px;">Langkah 1 dari 3</span>
            <h1 style="font-size:1.5rem;margin-bottom:8px;">Halo ${escapeHtml(state.user.name)}, apa area fokus utama Anda?</h1>
            <p class="page-subtitle">Pilih 1 hingga 3 bidang pengembangan diri yang ingin diprioritaskan.</p>
            <div class="chip-grid" id="focus-chips">
              ${FOCUS_AREAS.map(
                (area) => `
                  <button type="button" class="choice-chip ${selectedAreas.includes(area) ? 'selected' : ''}" data-area="${escapeHtml(
                  area
                )}">
                    ${escapeHtml(area)}
                  </button>`
              ).join('')}
            </div>
            <div class="modal-footer">
              <button type="button" class="btn btn-soft" id="btn-skip-onboarding">Lewati</button>
              <button type="button" class="btn btn-primary" id="btn-step1-next">Lanjut</button>
            </div>
          `
              : step === 2
              ? `
            <span class="pill pill-sky" style="margin-bottom:10px;">Langkah 2 dari 3</span>
            <h1 style="font-size:1.5rem;margin-bottom:8px;">Tentukan Target Pertama Anda</h1>
            <p class="page-subtitle">Pilih template siap pakai atau sesuaikan judul &amp; angkanya sesuai kebutuhan.</p>
            <div style="display:flex;flex-direction:column;gap:10px;margin:16px 0;" id="template-list">
              ${ONBOARDING_TEMPLATES.map(
                (tpl) => `
                  <button type="button" class="template-card ${selectedTemplate.id === tpl.id ? 'selected' : ''}" data-tpl="${tpl.id}">
                    <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
                      <strong>${escapeHtml(tpl.label)}</strong>
                      <span class="pill pill-lavender">${escapeHtml(tpl.category)}</span>
                    </div>
                    <div style="font-size:0.82rem;color:var(--text-secondary);margin-top:4px;">
                      Target: ${escapeHtml(tpl.goal.title)} &bull; Kebiasaan: ${escapeHtml(tpl.habit.title)}
                    </div>
                  </button>`
              ).join('')}
            </div>
            <div class="form-group">
              <label class="form-label" for="ob-goal-title">Judul Target Utama</label>
              <input class="form-input" id="ob-goal-title" value="${escapeHtml(customGoalTitle)}" />
            </div>
            <div class="form-row">
              <div class="form-group">
                <label class="form-label" for="ob-goal-target">Angka Target</label>
                <input class="form-input" id="ob-goal-target" type="number" min="1" value="${customGoalTarget}" />
              </div>
              <div class="form-group">
                <label class="form-label" for="ob-goal-unit">Satuan</label>
                <input class="form-input" id="ob-goal-unit" value="${escapeHtml(customGoalUnit)}" />
              </div>
            </div>
            <div class="modal-footer">
              <button type="button" class="btn btn-soft" id="btn-step2-back">Kembali</button>
              <button type="button" class="btn btn-primary" id="btn-step2-next">Lanjut</button>
            </div>
          `
              : `
            <span class="pill pill-peach" style="margin-bottom:10px;">Langkah 3 dari 3</span>
            <h1 style="font-size:1.5rem;margin-bottom:8px;">Tautkan Kebiasaan Pendukung</h1>
            <p class="page-subtitle">Setiap kali kebiasaan ini dicentang, progres target <strong>${escapeHtml(
              customGoalTitle
            )}</strong> akan otomatis bertambah!</p>
            <div class="form-group" style="margin-top:16px;">
              <label class="form-label" for="ob-habit-title">Nama Kebiasaan Harian</label>
              <input class="form-input" id="ob-habit-title" value="${escapeHtml(customHabitTitle)}" />
            </div>
            <div class="form-row">
              <div class="form-group">
                <label class="form-label" for="ob-habit-daily">Target Harian (${escapeHtml(customGoalUnit || 'kali')})</label>
                <input class="form-input" id="ob-habit-daily" type="number" min="1" value="${customHabitDaily}" />
              </div>
              <div class="form-group">
                <label class="form-label" for="ob-habit-cue">Pemicu Kebiasaan (Opsional)</label>
                <input class="form-input" id="ob-habit-cue" value="${escapeHtml(selectedTemplate.habit.habit_stack_cue || '')}" placeholder="Mis. Setelah sarapan" />
              </div>
            </div>
            <div class="modal-footer">
              <button type="button" class="btn btn-soft" id="btn-step3-back">Kembali</button>
              <button type="button" class="btn btn-primary" id="btn-finish-onboarding">Mulai Gunakan HabitFlow</button>
            </div>
          `
          }
        </div>
      </div>
    `;

    if (step === 1) {
      container.querySelectorAll('[data-area]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const area = btn.getAttribute('data-area');
          if (selectedAreas.includes(area)) {
            selectedAreas = selectedAreas.filter((a) => a !== area);
          } else if (selectedAreas.length < 3) {
            selectedAreas = [...selectedAreas, area];
          } else {
            showToast('Pilih maksimal 3 area fokus utama.', 'error');
          }
          draw();
        });
      });

      container.querySelector('#btn-skip-onboarding').addEventListener('click', async () => {
        const res = await apiRequest('/auth/profile', {
          method: 'PUT',
          body: { onboarding_completed: true, focus_areas: selectedAreas },
        });
        state.user = res.user;
        onComplete();
      });

      container.querySelector('#btn-step1-next').addEventListener('click', () => {
        if (selectedAreas.length === 0) {
          showToast('Pilih minimal 1 area fokus utama.', 'error');
          return;
        }
        step = 2;
        draw();
      });
    } else if (step === 2) {
      container.querySelectorAll('[data-tpl]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const tpl = ONBOARDING_TEMPLATES.find((t) => t.id === btn.getAttribute('data-tpl'));
          if (tpl) {
            selectedTemplate = tpl;
            customGoalTitle = tpl.goal.title;
            customGoalTarget = tpl.goal.target_value;
            customGoalUnit = tpl.goal.unit;
            customHabitTitle = tpl.habit.title;
            customHabitDaily = tpl.habit.target_per_day;
            draw();
          }
        });
      });
      container.querySelector('#btn-step2-back').addEventListener('click', () => {
        step = 1;
        draw();
      });
      container.querySelector('#btn-step2-next').addEventListener('click', () => {
        customGoalTitle = container.querySelector('#ob-goal-title').value.trim() || selectedTemplate.goal.title;
        customGoalTarget = Number(container.querySelector('#ob-goal-target').value || 100);
        customGoalUnit = container.querySelector('#ob-goal-unit').value.trim();
        step = 3;
        draw();
      });
    } else {
      container.querySelector('#btn-step3-back').addEventListener('click', () => {
        step = 2;
        draw();
      });
      container.querySelector('#btn-finish-onboarding').addEventListener('click', async () => {
        customHabitTitle = container.querySelector('#ob-habit-title').value.trim() || selectedTemplate.habit.title;
        customHabitDaily = Number(container.querySelector('#ob-habit-daily').value || 1);
        const habitCue = container.querySelector('#ob-habit-cue').value.trim();

        try {
          const res = await apiRequest('/auth/onboarding', {
            method: 'POST',
            body: {
              focus_areas: selectedAreas,
              first_goal: {
                title: customGoalTitle,
                description: selectedTemplate.goal.description,
                category: selectedTemplate.category,
                target_value: customGoalTarget,
                unit: customGoalUnit,
                deadline: shiftIsoDate(getLocalTodayIso(), 30),
                milestones: selectedTemplate.goal.milestones,
              },
              first_habit: {
                title: customHabitTitle,
                category: selectedTemplate.category,
                type: selectedTemplate.habit.type,
                target_per_day: customHabitDaily,
                unit: customGoalUnit || selectedTemplate.habit.unit,
                time_of_day: selectedTemplate.habit.time_of_day,
                reminder_time: selectedTemplate.habit.reminder_time,
                habit_stack_cue: habitCue || null,
              },
            },
          });
          state.user = res.user;
          showToast('Target & kebiasaan pertama siap! Selamat memulai.');
          onComplete();
        } catch (err) {
          showToast(err.message, 'error');
        }
      });
    }
  }

  draw();
}
