import {
  FOCUS_AREAS,
  TIME_OF_DAY_OPTIONS,
  TIME_OF_DAY_LABELS,
  WEEKDAYS,
  ICONS,
  escapeHtml,
  getCategoryColor,
  formatIndonesianDate,
  getGreetingText,
  getLocalTodayIso,
  shiftIsoDate,
  computeStepperStep,
} from '../config.js';
import { apiRequest } from '../api.js';
import { state, showToast, openModal, notify } from '../state.js';
import { renderProgressRing } from '../components/charts.js';

function formatTimerClock(totalSeconds) {
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function getTimerState(habit) {
  let entry = state.timers.get(habit.id);
  if (!entry) {
    entry = {
      running: false,
      seconds: Math.round(Number(habit.today_log?.value_achieved || 0) * 60),
      intervalId: null,
    };
    state.timers.set(habit.id, entry);
  }
  return entry;
}

/**
 * Merender Halaman 1: Hari Ini (Dashboard Utama).
 */
export async function renderTodayView(container, callbacks) {
  const { refreshAll, switchTab } = callbacks;

  const data = await apiRequest(
    `/habits/today?date=${encodeURIComponent(state.selectedDate)}&time_of_day=${encodeURIComponent(
      state.timeFilter
    )}`,
    { cacheKey: `today_${state.selectedDate}_${state.timeFilter}` }
  );
  state.todayData = data;

  const summary = data.summary || {
    total_scheduled: 0,
    completed_count: 0,
    completion_percent: 0,
    streak_freezes_available: state.user?.streak_freezes_available || 0,
    points: state.user?.points || 0,
  };
  const habits = data.habits || [];
  const isToday = state.selectedDate === getLocalTodayIso();
  const firstName = (state.user?.name || 'Teman').split(' ')[0];

  container.innerHTML = `
    <div class="page-header">
      <div>
        <h1 class="page-title">${getGreetingText()}, ${escapeHtml(firstName)}</h1>
        <p class="page-subtitle">Langkah kecil yang konsisten hari ini mendekatkan Anda ke target besar.</p>
      </div>
      <div class="page-actions">
        <button type="button" class="btn btn-pastel-lavender" id="btn-open-weekly-review">
          ${ICONS.spark}
          <span>Evaluasi Mingguan</span>
        </button>
        <button type="button" class="btn btn-primary" id="btn-add-habit">
          ${ICONS.plus}
          <span>Kebiasaan Baru</span>
        </button>
      </div>
    </div>

    <section class="card today-hero" aria-label="Ringkasan progres harian">
      <div class="today-hero-copy">
        <div class="date-switcher">
          <button type="button" class="btn-icon" id="btn-prev-day" aria-label="Hari sebelumnya" style="width:28px;height:28px;">${ICONS.chevLeft}</button>
          <span class="date-switcher-label">${formatIndonesianDate(state.selectedDate)}</span>
          <button type="button" class="btn-icon" id="btn-next-day" aria-label="Hari berikutnya" style="width:28px;height:28px;">${ICONS.chevRight}</button>
          ${!isToday ? '<button type="button" class="btn btn-sm btn-soft" id="btn-jump-today">Hari Ini</button>' : ''}
        </div>
        <h2 style="font-size:1.25rem;">
          ${
            summary.total_scheduled === 0
              ? 'Belum ada kebiasaan terjadwal hari ini.'
              : summary.completion_percent === 100
              ? 'Luar biasa! Seluruh kebiasaan hari ini telah tuntas.'
              : `${summary.completed_count} dari ${summary.total_scheduled} kebiasaan terjadwal selesai.`
          }
        </h2>
        <div class="hero-metrics">
          <span class="pill pill-butter tabular">${ICONS.trophy} ${summary.points} Poin</span>
          <span class="pill pill-sky tabular">${ICONS.snow} ${summary.streak_freezes_available} Streak Freeze</span>
          ${
            data._fromOfflineCache
              ? '<span class="pill pill-peach">Mode Offline (Cache Lokal)</span>'
              : ''
          }
        </div>
      </div>
      ${renderProgressRing(summary.completion_percent, summary.completed_count, summary.total_scheduled)}
    </section>

    <div class="filter-bar">
      <div class="filter-pills" role="tablist" aria-label="Filter waktu pelaksanaan">
        ${TIME_OF_DAY_OPTIONS.map(
          (opt) => `
            <button
              type="button"
              class="filter-pill ${state.timeFilter === opt.id ? 'active' : ''}"
              data-time-filter="${opt.id}"
              id="filter-time-${opt.id}"
            >
              ${opt.label}
            </button>`
        ).join('')}
      </div>
      <span style="font-size:0.8rem;color:var(--text-muted);">
        Tip: Klik centang atau geser kartu ke kanan untuk check-in cepat
      </span>
    </div>

    ${
      habits.length === 0
        ? `
      <div class="empty-state">
        <h3>Belum ada kebiasaan di filter waktu ini</h3>
        <p style="margin-bottom:16px;">Tambahkan kebiasaan baru atau ganti filter waktu ke "Semua".</p>
        <button type="button" class="btn btn-primary" id="btn-empty-add-habit">${ICONS.plus} Tambah Kebiasaan</button>
      </div>`
        : `<section class="habits-grid" id="habits-grid" aria-label="Daftar kebiasaan harian">
            ${habits.map((h) => renderHabitCard(h)).join('')}
          </section>`
    }
  `;

  // Navigasi tanggal
  container.querySelector('#btn-prev-day').addEventListener('click', () => {
    state.selectedDate = shiftIsoDate(state.selectedDate, -1);
    renderTodayView(container, callbacks);
  });
  container.querySelector('#btn-next-day').addEventListener('click', () => {
    state.selectedDate = shiftIsoDate(state.selectedDate, 1);
    renderTodayView(container, callbacks);
  });
  container.querySelector('#btn-jump-today')?.addEventListener('click', () => {
    state.selectedDate = getLocalTodayIso();
    renderTodayView(container, callbacks);
  });

  // Filter waktu
  container.querySelectorAll('[data-time-filter]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.timeFilter = btn.getAttribute('data-time-filter');
      renderTodayView(container, callbacks);
    });
  });

  // Tombol tambah kebiasaan & weekly review
  container.querySelector('#btn-add-habit').addEventListener('click', () => openHabitModal(null, callbacks));
  container.querySelector('#btn-empty-add-habit')?.addEventListener('click', () => openHabitModal(null, callbacks));
  container.querySelector('#btn-open-weekly-review').addEventListener('click', () => openWeeklyReviewModal());

  // Interaksi kartu kebiasaan
  habits.forEach((habit) => {
    const card = container.querySelector(`[data-habit-id="${habit.id}"]`);
    if (!card) return;

    // 1. Check-in Boolean / Quick complete
    const checkBtn = card.querySelector('[data-action="toggle-check"]');
    checkBtn?.addEventListener('click', async () => {
      const currentlyDone = Boolean(habit.today_log?.is_completed);
      const payload =
        habit.type === 'boolean'
          ? { date: state.selectedDate, is_completed: !currentlyDone }
          : {
              date: state.selectedDate,
              value_achieved: currentlyDone ? 0 : habit.target_per_day,
              is_completed: !currentlyDone,
            };
      await performCheckin(habit, payload, container, callbacks);
    });

    // Gestur swipe kanan untuk selesai cepat (sesuai Bagian 4 dokumen rancangan)
    let startX = null;
    card.addEventListener('pointerdown', (e) => {
      if (e.target.closest('button, input, a')) return;
      startX = e.clientX;
    });
    card.addEventListener('pointerup', async (e) => {
      if (startX === null) return;
      const dx = e.clientX - startX;
      startX = null;
      if (dx > 75 && !habit.today_log?.is_completed) {
        const payload =
          habit.type === 'boolean'
            ? { date: state.selectedDate, is_completed: true }
            : { date: state.selectedDate, value_achieved: habit.target_per_day, is_completed: true };
        await performCheckin(habit, payload, container, callbacks);
      }
    });

    // 2. Numeric Stepper (-) dan (+)
    const step = computeStepperStep(habit);
    card.querySelector('[data-action="step-minus"]')?.addEventListener('click', async () => {
      const nextVal = Math.max(0, Number(habit.today_log?.value_achieved || 0) - step);
      await performCheckin(habit, { date: state.selectedDate, value_achieved: nextVal }, container, callbacks);
    });
    card.querySelector('[data-action="step-plus"]')?.addEventListener('click', async () => {
      const nextVal = Number(habit.today_log?.value_achieved || 0) + step;
      await performCheckin(habit, { date: state.selectedDate, value_achieved: nextVal }, container, callbacks);
    });

    // 3. Timer Controls (Play / Pause / +5m / Simpan)
    if (habit.type === 'timer') {
      const timerEl = card.querySelector('[data-timer-display]');
      const toggleTimerBtn = card.querySelector('[data-action="timer-toggle"]');
      const saveTimerBtn = card.querySelector('[data-action="timer-save"]');
      const addFiveBtn = card.querySelector('[data-action="timer-add5"]');

      const tState = getTimerState(habit);
      if (tState.running) {
        clearInterval(tState.intervalId);
        tState.intervalId = setInterval(() => {
          tState.seconds += 1;
          const liveEl = document.querySelector(`[data-habit-id="${habit.id}"] [data-timer-display]`);
          if (liveEl) liveEl.textContent = formatTimerClock(tState.seconds);
        }, 1000);
      }

      toggleTimerBtn?.addEventListener('click', () => {
        if (tState.running) {
          clearInterval(tState.intervalId);
          tState.intervalId = null;
          tState.running = false;
        } else {
          tState.running = true;
          tState.intervalId = setInterval(() => {
            tState.seconds += 1;
            const liveEl = document.querySelector(`[data-habit-id="${habit.id}"] [data-timer-display]`);
            if (liveEl) liveEl.textContent = formatTimerClock(tState.seconds);
          }, 1000);
        }
        renderTodayView(container, callbacks);
      });

      addFiveBtn?.addEventListener('click', async () => {
        const nextMinutes = Number(habit.today_log?.value_achieved || 0) + 5;
        tState.seconds = Math.round(nextMinutes * 60);
        if (timerEl) timerEl.textContent = formatTimerClock(tState.seconds);
        await performCheckin(habit, { date: state.selectedDate, value_achieved: nextMinutes }, container, callbacks);
      });

      saveTimerBtn?.addEventListener('click', async () => {
        if (tState.running) {
          clearInterval(tState.intervalId);
          tState.intervalId = null;
          tState.running = false;
        }
        const mins = Math.max(1, Math.round(tState.seconds / 60));
        await performCheckin(habit, { date: state.selectedDate, value_achieved: mins }, container, callbacks);
      });
    }

    // 4. Micro-Journaling modal
    card.querySelector('[data-action="open-note"]')?.addEventListener('click', () => {
      openNoteModal(habit, container, callbacks);
    });

    // 5. Streak Freeze
    card.querySelector('[data-action="freeze-habit"]')?.addEventListener('click', async () => {
      try {
        const res = await apiRequest(`/habits/${habit.id}/freeze`, {
          method: 'POST',
          body: { date: state.selectedDate },
        });
        if (state.user) state.user.streak_freezes_available = res.streak_freezes_available;
        showToast(`Streak Freeze aktif untuk "${habit.title}". Rentetan hari aman!`);
        await refreshAll();
      } catch (err) {
        showToast(err.message, 'error');
      }
    });

    // 6. Link ke halaman Target
    card.querySelector('[data-action="goto-goal"]')?.addEventListener('click', () => {
      switchTab('goals');
    });

    // 7. Edit & Hapus Kebiasaan
    card.querySelector('[data-action="edit-habit"]')?.addEventListener('click', () => {
      openHabitModal(habit, callbacks);
    });
    card.querySelector('[data-action="delete-habit"]')?.addEventListener('click', async () => {
      try {
        await apiRequest(`/habits/${habit.id}`, { method: 'DELETE' });
        showToast(`Kebiasaan "${habit.title}" dihapus.`);
        await refreshAll();
      } catch (err) {
        showToast(err.message, 'error');
      }
    });
  });
}

function renderHabitCard(habit) {
  const log = habit.today_log || { value_achieved: 0, is_completed: false, is_frozen: false, notes: '' };
  const color = getCategoryColor(habit.category);
  const progressPct =
    habit.type === 'boolean'
      ? log.is_completed
        ? 100
        : 0
      : Math.min(100, Math.round((Number(log.value_achieved || 0) / Math.max(1, habit.target_per_day)) * 100));

  const timerState = habit.type === 'timer' ? getTimerState(habit) : null;
  const step = computeStepperStep(habit);

  const scheduleText =
    habit.schedule_type === 'weekly_frequency'
      ? `${habit.weekly_completed_count || 0}/${habit.weekly_frequency || 3} minggu ini`
      : habit.schedule_type === 'specific_days'
      ? (habit.frequency_days || [])
          .map((d) => WEEKDAYS.find((w) => w.id === d)?.short)
          .filter(Boolean)
          .join(', ')
      : 'Harian';

  return `
    <article
      class="card habit-card ${log.is_completed ? 'completed' : ''} ${log.is_frozen ? 'frozen' : ''} ${
    !habit.is_scheduled_today ? 'unscheduled' : ''
  }"
      data-habit-id="${habit.id}"
    >
      <div class="habit-top">
        <button
          type="button"
          class="check-circle ${log.is_completed ? 'done' : log.is_frozen ? 'frozen' : ''}"
          data-action="toggle-check"
          aria-label="Tandai selesai ${escapeHtml(habit.title)}"
          title="${log.is_completed ? 'Batalkan selesai' : 'Tandai selesai'}"
        >
          ${log.is_frozen ? ICONS.snow : ICONS.check}
        </button>

        <div class="habit-info">
          <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;">
            <h3 class="habit-title">${escapeHtml(habit.title)}</h3>
            <span class="pill pill-peach tabular" title="Streak saat ini / terpanjang">
              ${ICONS.flame} ${habit.current_streak} hr
            </span>
          </div>

          <div class="habit-meta">
            <span class="pill pill-${color}">${escapeHtml(habit.category)}</span>
            <span class="pill pill-neutral">${TIME_OF_DAY_LABELS[habit.time_of_day] || 'Kapan Saja'}</span>
            <span class="pill pill-neutral">${escapeHtml(scheduleText)}</span>
            ${
              habit.reminder_time
                ? `<span class="pill pill-butter tabular">${ICONS.clock} ${escapeHtml(habit.reminder_time)}</span>`
                : ''
            }
          </div>

          ${
            habit.goal_title
              ? `
            <div style="margin-top:8px;">
              <button type="button" class="pill pill-sky" data-action="goto-goal" title="Terhubung otomatis ke target utama">
                ${ICONS.link} Target: ${escapeHtml(habit.goal_title)}
              </button>
            </div>`
              : ''
          }

          ${
            habit.habit_stack_cue
              ? `<div class="habit-cue">Pemicu: <strong>${escapeHtml(habit.habit_stack_cue)}</strong></div>`
              : ''
          }
        </div>
      </div>

      ${
        habit.type !== 'boolean'
          ? `
        <div>
          <div class="mini-progress-track">
            <div class="mini-progress-fill" style="width:${progressPct}%;background:var(--pastel-${color});"></div>
          </div>
        </div>`
          : ''
      }

      ${
        log.notes
          ? `<div class="habit-note-preview">"${escapeHtml(log.notes)}"</div>`
          : ''
      }

      <div class="habit-controls">
        <div>
          ${
            habit.type === 'numeric'
              ? `
            <div class="stepper">
              <button type="button" class="stepper-btn" data-action="step-minus" aria-label="Kurangi ${step}">&minus;</button>
              <span class="stepper-val tabular">${log.value_achieved} / ${habit.target_per_day} ${escapeHtml(
                  habit.unit || ''
                )}</span>
              <button type="button" class="stepper-btn" data-action="step-plus" aria-label="Tambah ${step}">+</button>
            </div>`
              : habit.type === 'timer'
              ? `
            <div class="timer-bar">
              <span class="tabular" data-timer-display>${formatTimerClock(timerState.seconds)}</span>
              <span style="font-weight:500;font-size:0.75rem;opacity:0.8;">/ ${habit.target_per_day}m</span>
              <button type="button" class="btn-icon" style="width:26px;height:26px;background:var(--bg-surface);" data-action="timer-toggle" title="${
                timerState.running ? 'Jeda timer' : 'Mulai timer'
              }">
                ${timerState.running ? ICONS.pause : ICONS.play}
              </button>
              <button type="button" class="btn btn-sm btn-soft" data-action="timer-add5" style="padding:4px 8px;">+5m</button>
              <button type="button" class="btn btn-sm btn-primary" data-action="timer-save" style="padding:4px 9px;">Simpan</button>
            </div>`
              : `
            <span style="font-size:0.82rem;color:var(--text-secondary);">
              ${
                log.is_frozen
                  ? 'Dilindungi Streak Freeze'
                  : log.is_completed
                  ? 'Selesai dicatat hari ini'
                  : 'Ketuk kotak centang untuk check-in'
              }
            </span>`
          }
        </div>

        <div class="habit-footer-actions">
          <button type="button" class="btn-icon" data-action="open-note" title="Catatan Refleksi (Micro-Journaling)">
            ${ICONS.note}
          </button>
          ${
            !log.is_completed && !log.is_frozen && (state.user?.streak_freezes_available || 0) > 0
              ? `<button type="button" class="btn-icon" data-action="freeze-habit" title="Gunakan Streak Freeze">${ICONS.snow}</button>`
              : ''
          }
          <button type="button" class="btn-icon" data-action="edit-habit" title="Edit kebiasaan">
            ${ICONS.edit}
          </button>
          <button type="button" class="btn-icon" data-action="delete-habit" title="Hapus kebiasaan">
            ${ICONS.trash}
          </button>
        </div>
      </div>
    </article>
  `;
}

async function performCheckin(habit, payload, container, callbacks) {
  try {
    const res = await apiRequest(`/habits/${habit.id}/checkin`, {
      method: 'POST',
      body: payload,
      queueable: true,
    });

    if (res._queuedOffline) {
      showToast('Tersimpan di antrean offline. Akan disinkronkan saat koneksi kembali.');
      notify();
      return;
    }

    if (state.user && res.points !== undefined) {
      state.user.points = res.points;
    }

    if (res.updated_goal) {
      showToast(
        `Check-in tercatat! Target "${res.updated_goal.title}" kini ${res.updated_goal.progress_percent}%.`
      );
    } else if (res.habit?.today_log?.is_completed) {
      showToast(`Mantap! "${habit.title}" selesai (Streak ${res.habit.current_streak} hari).`);
    }

    if (Array.isArray(res.newly_awarded_badges) && res.newly_awarded_badges.length > 0) {
      res.newly_awarded_badges.forEach((b) => {
        showToast(`Lencana Baru Terbuka: ${b.title} (+${b.bonus_points} poin)!`, 'badge');
      });
    }

    await callbacks.refreshAll();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

function openNoteModal(habit, container, callbacks) {
  const existingNote = habit.today_log?.notes || '';
  openModal(
    `Refleksi Singkat — ${escapeHtml(habit.title)}`,
    `
      <form id="note-form">
        <div class="form-group">
          <label class="form-label" for="micro-note-input">Catatan kendala, perasaan, atau pencapaian hari ini (${state.selectedDate})</label>
          <textarea class="form-textarea" id="micro-note-input" rows="4" placeholder="Contoh: Fokus terasa sangat tenang hari ini setelah istirahat cukup...">${escapeHtml(
            existingNote
          )}</textarea>
        </div>
        <div class="modal-footer">
          <button type="button" class="btn btn-soft" id="note-cancel">Batal</button>
          <button type="submit" class="btn btn-primary">Simpan Catatan</button>
        </div>
      </form>
    `,
    (body, close) => {
      body.querySelector('#note-cancel').addEventListener('click', close);
      body.querySelector('#note-form').addEventListener('submit', async (e) => {
        e.preventDefault();
        const notes = body.querySelector('#micro-note-input').value.trim();
        await performCheckin(
          habit,
          {
            date: state.selectedDate,
            value_achieved: habit.today_log?.value_achieved ?? 0,
            is_completed: habit.today_log?.is_completed ?? false,
            notes,
          },
          container,
          callbacks
        );
        close();
      });
    }
  );
}

export function openHabitModal(existingHabit, callbacks) {
  const isEdit = Boolean(existingHabit);
  const h = existingHabit || {
    title: '',
    category: 'Kesehatan',
    type: 'boolean',
    target_per_day: 1,
    unit: '',
    goal_id: '',
    schedule_type: 'daily',
    frequency_days: [1, 2, 3, 4, 5, 6, 7],
    weekly_frequency: 3,
    time_of_day: 'morning',
    reminder_time: '',
    habit_stack_cue: '',
  };

  let selectedDays = Array.isArray(h.frequency_days) ? [...h.frequency_days] : [1, 2, 3, 4, 5, 6, 7];
  const activeGoals = (state.goals || []).filter((g) => g.status !== 'archived');

  openModal(
    isEdit ? 'Edit Kebiasaan' : 'Tambah Kebiasaan Baru',
    `
      <form id="habit-modal-form">
        <div class="form-group">
          <label class="form-label" for="hf-title">Nama Kebiasaan</label>
          <input class="form-input" id="hf-title" required placeholder="Contoh: Membaca 10 Halaman/Hari" value="${escapeHtml(
            h.title
          )}" />
        </div>

        <div class="form-row">
          <div class="form-group">
            <label class="form-label" for="hf-category">Kategori</label>
            <select class="form-select" id="hf-category">
              ${FOCUS_AREAS.map(
                (c) => `<option value="${escapeHtml(c)}" ${h.category === c ? 'selected' : ''}>${escapeHtml(c)}</option>`
              ).join('')}
            </select>
          </div>
          <div class="form-group">
            <label class="form-label" for="hf-type">Tipe Kebiasaan</label>
            <select class="form-select" id="hf-type">
              <option value="boolean" ${h.type === 'boolean' ? 'selected' : ''}>Ya / Tidak (Boolean)</option>
              <option value="numeric" ${h.type === 'numeric' ? 'selected' : ''}>Kuantitatif (Target Angka)</option>
              <option value="timer" ${h.type === 'timer' ? 'selected' : ''}>Berbasis Waktu (Timer / Menit)</option>
            </select>
          </div>
        </div>

        <div class="form-row ${h.type === 'boolean' ? 'hidden' : ''}" id="hf-target-row">
          <div class="form-group">
            <label class="form-label" for="hf-target">Target Harian</label>
            <input class="form-input" id="hf-target" type="number" min="1" step="any" value="${h.target_per_day || 1}" />
          </div>
          <div class="form-group">
            <label class="form-label" for="hf-unit">Satuan</label>
            <input class="form-input" id="hf-unit" placeholder="halaman, ml, menit" value="${escapeHtml(h.unit || '')}" />
          </div>
        </div>

        <div class="form-group">
          <label class="form-label" for="hf-goal">Tautkan ke Target Utama (Opsional — Progres Otomatis)</label>
          <select class="form-select" id="hf-goal">
            <option value="">Tidak ditautkan ke target</option>
            ${activeGoals
              .map(
                (g) =>
                  `<option value="${g.id}" ${h.goal_id === g.id ? 'selected' : ''}>${escapeHtml(g.title)}${
                    g.unit ? ` (${escapeHtml(g.unit)})` : ''
                  }</option>`
              )
              .join('')}
          </select>
        </div>

        <div class="form-row">
          <div class="form-group">
            <label class="form-label" for="hf-schedule">Jadwal Pelaksanaan</label>
            <select class="form-select" id="hf-schedule">
              <option value="daily" ${h.schedule_type === 'daily' ? 'selected' : ''}>Setiap Hari</option>
              <option value="specific_days" ${h.schedule_type === 'specific_days' ? 'selected' : ''}>Hari Tertentu</option>
              <option value="weekly_frequency" ${h.schedule_type === 'weekly_frequency' ? 'selected' : ''}>Frekuensi per Minggu (Bebas Hari)</option>
            </select>
          </div>
          <div class="form-group">
            <label class="form-label" for="hf-time">Waktu Pelaksanaan</label>
            <select class="form-select" id="hf-time">
              <option value="morning" ${h.time_of_day === 'morning' ? 'selected' : ''}>Pagi</option>
              <option value="afternoon" ${h.time_of_day === 'afternoon' ? 'selected' : ''}>Siang</option>
              <option value="evening" ${h.time_of_day === 'evening' ? 'selected' : ''}>Malam</option>
              <option value="anytime" ${h.time_of_day === 'anytime' ? 'selected' : ''}>Kapan Saja</option>
            </select>
          </div>
        </div>

        <div class="form-group ${h.schedule_type === 'specific_days' ? '' : 'hidden'}" id="hf-days-wrap">
          <label class="form-label">Pilih Hari Aktif</label>
          <div class="days-picker">
            ${WEEKDAYS.map(
              (w) =>
                `<button type="button" class="day-btn ${selectedDays.includes(w.id) ? 'selected' : ''}" data-day-id="${w.id}">${w.short}</button>`
            ).join('')}
          </div>
        </div>

        <div class="form-group ${h.schedule_type === 'weekly_frequency' ? '' : 'hidden'}" id="hf-weekly-wrap">
          <label class="form-label" for="hf-weekly">Target Kali per Minggu</label>
          <input class="form-input" id="hf-weekly" type="number" min="1" max="7" value="${h.weekly_frequency || 3}" />
        </div>

        <div class="form-row">
          <div class="form-group">
            <label class="form-label" for="hf-reminder">Pengingat Waktu (Opsional)</label>
            <input class="form-input" id="hf-reminder" type="time" value="${escapeHtml(h.reminder_time || '')}" />
          </div>
          <div class="form-group">
            <label class="form-label" for="hf-cue">Pemicu Habit Stacking (Opsional)</label>
            <input class="form-input" id="hf-cue" placeholder="Mis. Setelah sarapan" value="${escapeHtml(
              h.habit_stack_cue || ''
            )}" />
          </div>
        </div>

        <div class="modal-footer">
          <button type="button" class="btn btn-soft" id="hf-cancel">Batal</button>
          <button type="submit" class="btn btn-primary">${isEdit ? 'Simpan Perubahan' : 'Buat Kebiasaan'}</button>
        </div>
      </form>
    `,
    (body, close) => {
      const typeSelect = body.querySelector('#hf-type');
      const targetRow = body.querySelector('#hf-target-row');
      const unitInput = body.querySelector('#hf-unit');
      const scheduleSelect = body.querySelector('#hf-schedule');
      const daysWrap = body.querySelector('#hf-days-wrap');
      const weeklyWrap = body.querySelector('#hf-weekly-wrap');

      typeSelect.addEventListener('change', () => {
        targetRow.classList.toggle('hidden', typeSelect.value === 'boolean');
        if (typeSelect.value === 'timer' && !unitInput.value) {
          unitInput.value = 'menit';
        }
      });

      scheduleSelect.addEventListener('change', () => {
        daysWrap.classList.toggle('hidden', scheduleSelect.value !== 'specific_days');
        weeklyWrap.classList.toggle('hidden', scheduleSelect.value !== 'weekly_frequency');
      });

      body.querySelectorAll('[data-day-id]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const dayId = Number(btn.getAttribute('data-day-id'));
          if (selectedDays.includes(dayId)) {
            if (selectedDays.length > 1) selectedDays = selectedDays.filter((d) => d !== dayId);
          } else {
            selectedDays.push(dayId);
          }
          btn.classList.toggle('selected', selectedDays.includes(dayId));
        });
      });

      body.querySelector('#hf-cancel').addEventListener('click', close);

      body.querySelector('#habit-modal-form').addEventListener('submit', async (e) => {
        e.preventDefault();
        const payload = {
          title: body.querySelector('#hf-title').value.trim(),
          category: body.querySelector('#hf-category').value,
          type: typeSelect.value,
          target_per_day: typeSelect.value === 'boolean' ? 1 : Number(body.querySelector('#hf-target').value || 1),
          unit: typeSelect.value === 'boolean' ? null : body.querySelector('#hf-unit').value.trim() || null,
          goal_id: body.querySelector('#hf-goal').value || null,
          schedule_type: scheduleSelect.value,
          frequency_days: selectedDays.sort((a, b) => a - b),
          weekly_frequency:
            scheduleSelect.value === 'weekly_frequency' ? Number(body.querySelector('#hf-weekly').value || 3) : null,
          time_of_day: body.querySelector('#hf-time').value,
          reminder_time: body.querySelector('#hf-reminder').value || null,
          habit_stack_cue: body.querySelector('#hf-cue').value.trim() || null,
        };

        try {
          if (isEdit) {
            await apiRequest(`/habits/${h.id}`, { method: 'PUT', body: payload });
            showToast('Perubahan kebiasaan tersimpan.');
          } else {
            await apiRequest('/habits', { method: 'POST', body: payload });
            showToast(`Kebiasaan "${payload.title}" berhasil ditambahkan.`);
          }
          close();
          await callbacks.refreshAll();
        } catch (err) {
          showToast(err.message, 'error');
        }
      });
    }
  );
}

export async function openWeeklyReviewModal() {
  try {
    const review = await apiRequest('/insights/weekly-review', { cacheKey: 'weekly_review' });
    openModal(
      'Evaluasi Mingguan (Weekly Review)',
      `
        <div style="display:flex;flex-direction:column;gap:16px;">
          <div class="card weekly-review-banner" style="padding:18px;display:flex;align-items:center;justify-content:space-between;gap:16px;">
            <div>
              <span class="pill pill-neutral" style="margin-bottom:6px;">${review.start_date} s.d. ${review.end_date}</span>
              <h3 style="font-size:1.15rem;">Skor Konsistensi 7 Hari Terakhir</h3>
              <p class="page-subtitle">${review.total_completed} dari ${review.total_scheduled} jadwal berhasil diselesaikan.</p>
            </div>
            <div style="font-family:var(--font-display);font-size:2rem;font-weight:800;color:var(--pastel-sage-deep);" class="tabular">
              ${review.consistency_score}%
            </div>
          </div>

          <div class="form-row">
            <div class="card" style="padding:14px;background:var(--pastel-sage-soft);">
              <div style="font-size:0.75rem;font-weight:700;color:var(--pastel-sage-deep);">KEBIASAAN TERBAIK</div>
              <div style="font-weight:700;margin-top:4px;">${
                review.best_habit ? escapeHtml(review.best_habit.title) : 'Belum ada data'
              }</div>
              ${
                review.best_habit
                  ? `<div style="font-size:0.82rem;color:var(--text-secondary);">${review.best_habit.rate}% (${review.best_habit.completed}/${review.best_habit.scheduled})</div>`
                  : ''
              }
            </div>
            <div class="card" style="padding:14px;background:var(--pastel-peach-soft);">
              <div style="font-size:0.75rem;font-weight:700;color:var(--pastel-peach-deep);">PERLU PERHATIAN MINGGU DEPAN</div>
              <div style="font-weight:700;margin-top:4px;">${
                review.needs_improvement ? escapeHtml(review.needs_improvement.title) : 'Semua sangat baik!'
              }</div>
              ${
                review.needs_improvement
                  ? `<div style="font-size:0.82rem;color:var(--text-secondary);">${review.needs_improvement.rate}% (${review.needs_improvement.completed}/${review.needs_improvement.scheduled})</div>`
                  : ''
              }
            </div>
          </div>

          ${
            review.recent_reflections?.length
              ? `
            <div>
              <div class="milestone-heading" style="margin-bottom:8px;">Refleksi Terbaru Anda</div>
              <div style="display:flex;flex-direction:column;gap:8px;">
                ${review.recent_reflections
                  .map(
                    (r) => `
                  <div class="habit-note-preview" style="font-style:normal;">
                    <strong>${escapeHtml(r.habit_title)}</strong> <span style="color:var(--text-muted);">(${r.log_date})</span><br/>
                    "${escapeHtml(r.notes)}"
                  </div>`
                  )
                  .join('')}
              </div>
            </div>`
              : ''
          }
        </div>
      `
    );
  } catch (err) {
    showToast(err.message, 'error');
  }
}
