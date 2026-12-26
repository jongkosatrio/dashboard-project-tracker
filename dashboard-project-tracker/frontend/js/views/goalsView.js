import { FOCUS_AREAS, ICONS, escapeHtml, getCategoryColor } from '../config.js';
import { apiRequest } from '../api.js';
import { state, showToast, openModal } from '../state.js';

function formatDeadlinePill(goal) {
  if (goal.status === 'completed') {
    return '<span class="pill pill-sage">Tercapai 100%</span>';
  }
  if (!goal.deadline) {
    return '<span class="pill pill-neutral">Tanpa tenggat</span>';
  }
  const days = goal.days_remaining;
  if (days < 0) {
    return `<span class="pill pill-rose">Lewat ${Math.abs(days)} hari</span>`;
  }
  if (days === 0) {
    return '<span class="pill pill-peach">Tenggat hari ini</span>';
  }
  if (days <= 7) {
    return `<span class="pill pill-peach tabular">${days} hari lagi</span>`;
  }
  return `<span class="pill pill-sky tabular">${days} hari lagi (${goal.deadline})</span>`;
}

/**
 * Merender Halaman 2: Target (Goals & Milestones).
 */
export async function renderGoalsView(container, callbacks) {
  const { refreshAll } = callbacks;
  const res = await apiRequest('/goals', { cacheKey: 'goals_all' });
  state.goals = res.goals || [];

  const activeGoals = state.goals.filter((g) => g.status === 'active');
  const completedGoals = state.goals.filter((g) => g.status === 'completed');
  const archivedGoals = state.goals.filter((g) => g.status === 'archived');

  const visibleGoals =
    state.goalStatusTab === 'completed'
      ? completedGoals
      : state.goalStatusTab === 'archived'
      ? archivedGoals
      : activeGoals;

  container.innerHTML = `
    <div class="page-header">
      <div>
        <h1 class="page-title">Target &amp; Tonggak Pencapaian</h1>
        <p class="page-subtitle">Pecah target besar menjadi milestone dan tautkan dengan kebiasaan harian untuk progres otomatis.</p>
      </div>
      <div class="page-actions">
        <button type="button" class="btn btn-primary" id="btn-add-goal">
          ${ICONS.plus}
          <span>Target Baru</span>
        </button>
      </div>
    </div>

    <div class="segmented-tabs" role="tablist" aria-label="Filter status target">
      <button type="button" class="segmented-tab ${state.goalStatusTab === 'active' ? 'active' : ''}" data-goal-tab="active">
        Aktif (${activeGoals.length})
      </button>
      <button type="button" class="segmented-tab ${state.goalStatusTab === 'completed' ? 'active' : ''}" data-goal-tab="completed">
        Tercapai (${completedGoals.length})
      </button>
      <button type="button" class="segmented-tab ${state.goalStatusTab === 'archived' ? 'active' : ''}" data-goal-tab="archived">
        Arsip (${archivedGoals.length})
      </button>
    </div>

    ${
      visibleGoals.length === 0
        ? `
      <div class="empty-state" style="margin-top:20px;">
        <h3>Belum ada target pada tab ini</h3>
        <p style="margin-bottom:16px;">Buat target baru lalu hubungkan dengan kebiasaan harian agar progres terhitung otomatis.</p>
        <button type="button" class="btn btn-primary" id="btn-empty-add-goal">${ICONS.plus} Buat Target Pertama</button>
      </div>`
        : `<section class="goals-grid" id="goals-grid">
            ${visibleGoals.map((g) => renderGoalCard(g)).join('')}
          </section>`
    }
  `;

  container.querySelectorAll('[data-goal-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.goalStatusTab = btn.getAttribute('data-goal-tab');
      renderGoalsView(container, callbacks);
    });
  });

  container.querySelector('#btn-add-goal').addEventListener('click', () => openGoalModal(null, callbacks));
  container.querySelector('#btn-empty-add-goal')?.addEventListener('click', () => openGoalModal(null, callbacks));

  visibleGoals.forEach((goal) => {
    const card = container.querySelector(`[data-goal-id="${goal.id}"]`);
    if (!card) return;

    // Toggle milestone
    card.querySelectorAll('[data-milestone-toggle]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const mId = btn.getAttribute('data-milestone-toggle');
        const milestone = goal.milestones.find((m) => m.id === mId);
        if (!milestone) return;
        try {
          const updateRes = await apiRequest(`/goals/${goal.id}/milestones/${mId}`, {
            method: 'PATCH',
            body: { is_completed: !milestone.is_completed },
          });
          if (updateRes.newly_awarded_badges?.length) {
            updateRes.newly_awarded_badges.forEach((b) =>
              showToast(`Lencana Baru Terbuka: ${b.title}!`, 'badge')
            );
          }
          await refreshAll();
        } catch (err) {
          showToast(err.message, 'error');
        }
      });
    });

    // Hapus milestone
    card.querySelectorAll('[data-milestone-delete]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const mId = btn.getAttribute('data-milestone-delete');
        try {
          await apiRequest(`/goals/${goal.id}/milestones/${mId}`, { method: 'DELETE' });
          await refreshAll();
        } catch (err) {
          showToast(err.message, 'error');
        }
      });
    });

    // Tambah milestone inline
    card.querySelector('[data-milestone-form]')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const input = e.target.querySelector('input');
      const title = input.value.trim();
      if (!title) return;
      try {
        await apiRequest(`/goals/${goal.id}/milestones`, {
          method: 'POST',
          body: { title },
        });
        input.value = '';
        await refreshAll();
      } catch (err) {
        showToast(err.message, 'error');
      }
    });

    // Edit, Arsip/Aktifkan, Hapus target
    card.querySelector('[data-goal-edit]')?.addEventListener('click', () => openGoalModal(goal, callbacks));
    card.querySelector('[data-goal-archive]')?.addEventListener('click', async () => {
      const nextStatus = goal.status === 'archived' ? 'active' : 'archived';
      await apiRequest(`/goals/${goal.id}`, { method: 'PUT', body: { status: nextStatus } });
      showToast(nextStatus === 'archived' ? 'Target dipindahkan ke arsip.' : 'Target diaktifkan kembali.');
      await refreshAll();
    });
    card.querySelector('[data-goal-delete]')?.addEventListener('click', async () => {
      await apiRequest(`/goals/${goal.id}`, { method: 'DELETE' });
      showToast(`Target "${goal.title}" dihapus.`);
      await refreshAll();
    });
  });
}

function renderGoalCard(goal) {
  const color = getCategoryColor(goal.category);
  const hasNumericTarget = goal.target_value !== null && goal.target_value > 0;
  const completedMilestones = (goal.milestones || []).filter((m) => m.is_completed).length;

  return `
    <article class="card goal-card" data-goal-id="${goal.id}">
      <div class="goal-header">
        <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;">
          <span class="pill pill-${color}">${escapeHtml(goal.category)}</span>
          ${formatDeadlinePill(goal)}
        </div>
        <div style="display:flex;gap:6px;">
          <button type="button" class="btn-icon" data-goal-edit title="Edit target">${ICONS.edit}</button>
          <button type="button" class="btn-icon" data-goal-archive title="${
            goal.status === 'archived' ? 'Aktifkan kembali' : 'Arsipkan target'
          }">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="4" rx="1"/><path d="M5 8v10a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8M10 12h4"/></svg>
          </button>
          <button type="button" class="btn-icon" data-goal-delete title="Hapus target">${ICONS.trash}</button>
        </div>
      </div>

      <div>
        <h2 class="goal-title">${escapeHtml(goal.title)}</h2>
        ${goal.description ? `<p class="goal-desc" style="margin-top:5px;">${escapeHtml(goal.description)}</p>` : ''}
      </div>

      <div class="goal-progress-block">
        <div class="goal-progress-meta">
          <span class="tabular">
            ${
              hasNumericTarget
                ? `${goal.current_value.toLocaleString('id-ID')} / ${goal.target_value.toLocaleString('id-ID')} ${escapeHtml(
                    goal.unit || ''
                  )}`
                : `${completedMilestones} / ${(goal.milestones || []).length} milestone selesai`
            }
          </span>
          <span class="goal-progress-pct tabular">${goal.progress_percent}%</span>
        </div>
        <div class="progress-bar-lg">
          <div class="progress-bar-lg-fill" style="width:${goal.progress_percent}%;"></div>
        </div>
      </div>

      ${
        goal.linked_habits?.length
          ? `
        <div style="display:flex;flex-wrap:wrap;gap:6px;align-items:center;">
          <span style="font-size:0.75rem;color:var(--text-muted);font-weight:600;">Kebiasaan tertaut:</span>
          ${goal.linked_habits
            .map(
              (lh) =>
                `<span class="pill pill-sage">${ICONS.link} ${escapeHtml(lh.title)}</span>`
            )
            .join('')}
        </div>`
          : ''
      }

      <div class="milestone-section">
        <div class="milestone-heading">Tonggak Pencapaian (${completedMilestones}/${(goal.milestones || []).length})</div>
        ${(goal.milestones || [])
          .map(
            (m) => `
          <div class="milestone-item ${m.is_completed ? 'done' : ''}">
            <button type="button" class="milestone-checkbox ${m.is_completed ? 'done' : ''}" data-milestone-toggle="${m.id}" aria-label="Toggle milestone ${escapeHtml(
              m.title
            )}">
              ${ICONS.check}
            </button>
            <span class="milestone-label">${escapeHtml(m.title)}</span>
            <button type="button" class="btn-icon" style="width:26px;height:26px;" data-milestone-delete="${m.id}" title="Hapus milestone">
              ${ICONS.close}
            </button>
          </div>`
          )
          .join('')}
        <form class="inline-add-form" data-milestone-form>
          <input type="text" placeholder="Tambah milestone baru..." aria-label="Tambah milestone baru" />
          <button type="submit" class="btn btn-sm btn-soft">Tambah</button>
        </form>
      </div>
    </article>
  `;
}

export function openGoalModal(existingGoal, callbacks) {
  const isEdit = Boolean(existingGoal);
  const g = existingGoal || {
    title: '',
    description: '',
    category: 'Pengembangan Diri',
    target_value: '',
    unit: '',
    deadline: '',
  };

  openModal(
    isEdit ? 'Edit Target Utama' : 'Buat Target Baru',
    `
      <form id="goal-modal-form">
        <div class="form-group">
          <label class="form-label" for="gf-title">Judul Target</label>
          <input class="form-input" id="gf-title" required placeholder="Contoh: Menyelesaikan Buku 300 Halaman dalam 1 Bulan" value="${escapeHtml(
            g.title
          )}" />
        </div>

        <div class="form-group">
          <label class="form-label" for="gf-desc">Deskripsi &amp; Alasan ("Mengapa" target ini penting)</label>
          <textarea class="form-textarea" id="gf-desc" rows="2" placeholder="Opsional...">${escapeHtml(
            g.description || ''
          )}</textarea>
        </div>

        <div class="form-row">
          <div class="form-group">
            <label class="form-label" for="gf-category">Kategori</label>
            <select class="form-select" id="gf-category">
              ${FOCUS_AREAS.map(
                (c) => `<option value="${escapeHtml(c)}" ${g.category === c ? 'selected' : ''}>${escapeHtml(c)}</option>`
              ).join('')}
            </select>
          </div>
          <div class="form-group">
            <label class="form-label" for="gf-deadline">Tenggat Waktu (Deadline)</label>
            <input class="form-input" id="gf-deadline" type="date" value="${escapeHtml(g.deadline || '')}" />
          </div>
        </div>

        <div class="form-row">
          <div class="form-group">
            <label class="form-label" for="gf-target">Nilai Target Angka (Opsional)</label>
            <input class="form-input" id="gf-target" type="number" min="1" step="any" placeholder="Mis. 300" value="${
              g.target_value ?? ''
            }" />
          </div>
          <div class="form-group">
            <label class="form-label" for="gf-unit">Satuan (Opsional)</label>
            <input class="form-input" id="gf-unit" placeholder="halaman, km, menit, rupiah" value="${escapeHtml(
              g.unit || ''
            )}" />
          </div>
        </div>

        ${
          !isEdit
            ? `
          <div class="form-group">
            <label class="form-label" for="gf-milestones">Milestone Awal (1 baris per milestone, opsional)</label>
            <textarea class="form-textarea" id="gf-milestones" rows="3" placeholder="Selesaikan 100 halaman pertama&#10;Tulis ringkasan inti&#10;Tuntaskan seluruh bab"></textarea>
          </div>`
            : ''
        }

        <div class="modal-footer">
          <button type="button" class="btn btn-soft" id="gf-cancel">Batal</button>
          <button type="submit" class="btn btn-primary">${isEdit ? 'Simpan Perubahan' : 'Buat Target'}</button>
        </div>
      </form>
    `,
    (body, close) => {
      body.querySelector('#gf-cancel').addEventListener('click', close);
      body.querySelector('#goal-modal-form').addEventListener('submit', async (e) => {
        e.preventDefault();
        const targetValRaw = body.querySelector('#gf-target').value;
        const payload = {
          title: body.querySelector('#gf-title').value.trim(),
          description: body.querySelector('#gf-desc').value.trim() || null,
          category: body.querySelector('#gf-category').value,
          target_value: targetValRaw !== '' ? Number(targetValRaw) : null,
          unit: body.querySelector('#gf-unit').value.trim() || null,
          deadline: body.querySelector('#gf-deadline').value || null,
        };

        if (!isEdit) {
          const rawMs = body.querySelector('#gf-milestones').value;
          payload.milestones = rawMs
            .split('\n')
            .map((s) => s.trim())
            .filter(Boolean);
        }

        try {
          if (isEdit) {
            await apiRequest(`/goals/${g.id}`, { method: 'PUT', body: payload });
            showToast('Target berhasil diperbarui.');
          } else {
            await apiRequest('/goals', { method: 'POST', body: payload });
            showToast(`Target "${payload.title}" berhasil dibuat!`);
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
