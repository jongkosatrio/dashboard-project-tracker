import { ICONS, escapeHtml, getCategoryColor } from '../config.js';
import { apiRequest } from '../api.js';
import { state } from '../state.js';
import {
  renderYearlyHeatmap,
  renderTrendChart,
  renderCategoryBars,
} from '../components/charts.js';

function getBadgeIconSvg(iconName) {
  switch (iconName) {
    case 'flame':
      return ICONS.flame;
    case 'trophy':
      return ICONS.trophy;
    case 'book':
      return ICONS.note;
    default:
      return ICONS.spark;
  }
}

/**
 * Merender Halaman 3: Statistik (Insights — Heatmap Tahunan, Grafik Tren, Kategori, Streak, Lencana & Weekly Review).
 */
export async function renderInsightsView(container) {
  const [overview, heatmap, trends, weeklyReview] = await Promise.all([
    apiRequest('/insights/overview', { cacheKey: 'insights_overview' }),
    apiRequest('/insights/heatmap?days=365', { cacheKey: 'insights_heatmap' }),
    apiRequest(`/insights/trends?period=${state.trendPeriod}`, {
      cacheKey: `insights_trends_${state.trendPeriod}`,
    }),
    apiRequest('/insights/weekly-review', { cacheKey: 'weekly_review' }),
  ]);

  state.insightsOverview = overview;
  state.heatmapData = heatmap;
  state.trendsData = trends;
  state.weeklyReview = weeklyReview;

  const kpis = overview.kpis || {};
  const badges = overview.badges || [];
  const unlockedCount = badges.filter((b) => b.unlocked).length;

  container.innerHTML = `
    <div class="page-header">
      <div>
        <h1 class="page-title">Statistik &amp; Analitik Konsistensi</h1>
        <p class="page-subtitle">Pantau kepadatan aktivitas tahunan, tren pencapaian, dan lencana gamifikasi Anda.</p>
      </div>
    </div>

    <!-- 4 Kartu KPI Pastel -->
    <section class="kpi-grid" aria-label="Ringkasan statistik utama">
      <div class="card kpi-card kpi-sage">
        <span class="kpi-label">Konsistensi 30 Hari</span>
        <span class="kpi-value tabular">${kpis.consistency_30d || 0}%</span>
        <span class="kpi-sub">Rata-rata seluruh kategori</span>
      </div>
      <div class="card kpi-card kpi-peach">
        <span class="kpi-label">Streak Terpanjang</span>
        <span class="kpi-value tabular">${kpis.best_streak || 0} hari</span>
        <span class="kpi-sub">Rekor konsistensi terbaik</span>
      </div>
      <div class="card kpi-card kpi-sky">
        <span class="kpi-label">Total Check-in</span>
        <span class="kpi-value tabular">${(kpis.total_checkins || 0).toLocaleString('id-ID')}</span>
        <span class="kpi-sub">${kpis.completed_goals || 0} target telah tercapai</span>
      </div>
      <div class="card kpi-card kpi-butter">
        <span class="kpi-label">Poin &amp; Lencana</span>
        <span class="kpi-value tabular">${(kpis.points || 0).toLocaleString('id-ID')}</span>
        <span class="kpi-sub">${unlockedCount}/${badges.length} lencana terbuka</span>
      </div>
    </section>

    <div class="insights-stack">
      <!-- Heatmap Tahunan -->
      <section class="card" aria-label="Heatmap konsistensi tahunan">
        <div class="card-head">
          <div>
            <h2 class="card-title">Heatmap Konsistensi 1 Tahun</h2>
            <p class="page-subtitle" style="font-size:0.83rem;">Arahkan kursor pada kotak tanggal untuk melihat rincian check-in harian.</p>
          </div>
          <div class="heatmap-legend">
            <span>Rendah</span>
            <span class="heat-swatch" style="background:var(--heat-0);"></span>
            <span class="heat-swatch" style="background:var(--heat-1);"></span>
            <span class="heat-swatch" style="background:var(--heat-2);"></span>
            <span class="heat-swatch" style="background:var(--heat-3);"></span>
            <span class="heat-swatch" style="background:var(--heat-4);"></span>
            <span>Tinggi</span>
          </div>
        </div>
        ${renderYearlyHeatmap(heatmap.days)}
      </section>

      <!-- Grafik Tren Mingguan / Bulanan -->
      <section class="card" aria-label="Grafik tren penyelesaian">
        <div class="card-head">
          <div>
            <h2 class="card-title">Grafik Tren Tingkat Penyelesaian</h2>
            <p class="page-subtitle" style="font-size:0.83rem;">Perbandingan persentase penyelesaian kebiasaan dari waktu ke waktu.</p>
          </div>
          <div class="segmented-tabs">
            <button type="button" class="segmented-tab ${state.trendPeriod === 'weekly' ? 'active' : ''}" data-trend-period="weekly" id="btn-trend-weekly">Mingguan</button>
            <button type="button" class="segmented-tab ${state.trendPeriod === 'monthly' ? 'active' : ''}" data-trend-period="monthly" id="btn-trend-monthly">Bulanan</button>
          </div>
        </div>
        ${renderTrendChart(trends.points, state.trendPeriod)}
      </section>

      <!-- Performa per Kategori & Daftar Streak Terpanjang -->
      <div class="insights-two-col">
        <section class="card" aria-label="Performa per kategori">
          <div class="card-head">
            <h2 class="card-title">Keberhasilan per Kategori (30 Hari)</h2>
          </div>
          ${renderCategoryBars(overview.category_performance)}
        </section>

        <section class="card" aria-label="Daftar streak terpanjang">
          <div class="card-head">
            <h2 class="card-title">Daftar Streak Terpanjang</h2>
          </div>
          <div class="streak-list">
            ${
              (overview.top_streaks || []).length === 0
                ? '<p class="page-subtitle">Mulai check-in harian untuk membangun streak pertama Anda.</p>'
                : overview.top_streaks
                    .map((s) => {
                      const color = getCategoryColor(s.category);
                      return `
                        <div class="streak-row">
                          <div style="min-width:0;">
                            <div style="font-weight:700;font-size:0.9rem;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escapeHtml(
                              s.title
                            )}</div>
                            <span class="pill pill-${color}" style="margin-top:4px;">${escapeHtml(s.category)}</span>
                          </div>
                          <div style="text-align:right;flex-shrink:0;">
                            <div class="pill pill-peach tabular">${ICONS.flame} ${s.longest_streak} hr rekor</div>
                            <div style="font-size:0.74rem;color:var(--text-muted);margin-top:3px;" class="tabular">Aktif: ${s.current_streak} hr</div>
                          </div>
                        </div>
                      `;
                    })
                    .join('')
            }
          </div>
        </section>
      </div>

      <!-- Panel Evaluasi Mingguan -->
      <section class="card weekly-review-banner" aria-label="Ringkasan evaluasi mingguan">
        <div class="card-head">
          <div>
            <h2 class="card-title">Evaluasi Mingguan (${weeklyReview.start_date} – ${weeklyReview.end_date})</h2>
            <p class="page-subtitle" style="font-size:0.84rem;">Ringkasan ritme 7 hari terakhir untuk persiapan minggu depan.</p>
          </div>
          <span class="pill pill-sage tabular" style="font-size:0.95rem;padding:6px 14px;">
            Skor ${weeklyReview.consistency_score || 0}%
          </span>
        </div>
        <div class="form-row">
          <div class="card" style="padding:14px;">
            <span class="pill pill-sage" style="margin-bottom:6px;">Kebiasaan Terbaik</span>
            <div style="font-weight:700;">${
              weeklyReview.best_habit ? escapeHtml(weeklyReview.best_habit.title) : 'Belum ada data'
            }</div>
            ${
              weeklyReview.best_habit
                ? `<div style="font-size:0.82rem;color:var(--text-secondary);margin-top:3px;" class="tabular">${weeklyReview.best_habit.rate}% (${weeklyReview.best_habit.completed}/${weeklyReview.best_habit.scheduled} selesai)</div>`
                : ''
            }
          </div>
          <div class="card" style="padding:14px;">
            <span class="pill pill-peach" style="margin-bottom:6px;">Fokus Perbaikan Minggu Depan</span>
            <div style="font-weight:700;">${
              weeklyReview.needs_improvement
                ? escapeHtml(weeklyReview.needs_improvement.title)
                : 'Semua berjalan optimal'
            }</div>
            ${
              weeklyReview.needs_improvement
                ? `<div style="font-size:0.82rem;color:var(--text-secondary);margin-top:3px;" class="tabular">${weeklyReview.needs_improvement.rate}% (${weeklyReview.needs_improvement.completed}/${weeklyReview.needs_improvement.scheduled} selesai)</div>`
                : ''
            }
          </div>
        </div>
      </section>

      <!-- Galeri Lencana (Badges) -->
      <section class="card" aria-label="Galeri lencana gamifikasi">
        <div class="card-head">
          <div>
            <h2 class="card-title">Lencana Pencapaian (Badges)</h2>
            <p class="page-subtitle" style="font-size:0.83rem;">Diraih otomatis saat Anda mencapai tonggak konsistensi &amp; target.</p>
          </div>
          <span class="pill pill-butter tabular">${unlockedCount} / ${badges.length} terbuka</span>
        </div>
        <div class="badges-grid">
          ${badges
            .map(
              (b) => `
            <div class="badge-card ${b.unlocked ? 'unlocked' : 'locked'}">
              <div class="badge-icon pill-${b.color || 'sage'}">
                ${getBadgeIconSvg(b.icon)}
              </div>
              <div style="min-width:0;">
                <div style="font-family:var(--font-display);font-weight:700;font-size:0.9rem;">${escapeHtml(b.title)}</div>
                <div style="font-size:0.78rem;color:var(--text-secondary);margin-top:2px;">${escapeHtml(b.description)}</div>
                <div style="margin-top:6px;">
                  <span class="pill ${b.unlocked ? 'pill-sage' : 'pill-neutral'}">
                    ${b.unlocked ? `Terbuka (+${b.bonus_points} pt)` : `Terkunci (+${b.bonus_points} pt)`}
                  </span>
                </div>
              </div>
            </div>`
            )
            .join('')}
        </div>
      </section>
    </div>
  `;

  container.querySelectorAll('[data-trend-period]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.trendPeriod = btn.getAttribute('data-trend-period');
      renderInsightsView(container);
    });
  });
}
