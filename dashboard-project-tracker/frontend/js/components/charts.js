import { escapeHtml, getCategoryColor } from '../config.js';

/**
 * Cincin Progres Harian (SVG Progress Ring) pada Dashboard "Hari Ini".
 */
export function renderProgressRing(percent, completed, total) {
  const clamped = Math.max(0, Math.min(100, Number(percent || 0)));
  const radius = 52;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference - (clamped / 100) * circumference;

  return `
    <div class="progress-ring-wrap" aria-label="Progres harian ${clamped}%">
      <svg class="progress-ring-svg" width="132" height="132" viewBox="0 0 132 132">
        <circle class="progress-ring-track" cx="66" cy="66" r="${radius}"></circle>
        <circle
          class="progress-ring-fill"
          cx="66"
          cy="66"
          r="${radius}"
          stroke-dasharray="${circumference.toFixed(2)}"
          stroke-dashoffset="${dashOffset.toFixed(2)}"
        ></circle>
      </svg>
      <div class="progress-ring-center">
        <div class="progress-ring-pct tabular">${clamped}%</div>
        <div class="progress-ring-sub tabular">${completed}/${total} selesai</div>
      </div>
    </div>
  `;
}

/**
 * Heatmap Konsistensi Tahunan (gaya GitHub Contribution Graph) dengan skala pastel sage.
 */
export function renderYearlyHeatmap(days = []) {
  if (!days || days.length === 0) {
    return '<p class="page-subtitle">Belum ada data aktivitas untuk ditampilkan.</p>';
  }

  const cellSize = 12;
  const gap = 3;
  const step = cellSize + gap;
  const leftPad = 32;
  const topPad = 20;

  // Hitung offset baris (Senin=0 .. Minggu=6) dari hari pertama
  const firstParts = days[0].date.split('-').map(Number);
  const firstDowRaw = new Date(Date.UTC(firstParts[0], firstParts[1] - 1, firstParts[2])).getUTCDay();
  const firstRow = firstDowRaw === 0 ? 6 : firstDowRaw - 1;

  const totalCells = firstRow + days.length;
  const totalWeeks = Math.ceil(totalCells / 7);
  const svgWidth = leftPad + totalWeeks * step + 8;
  const svgHeight = topPad + 7 * step + 6;

  const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  const monthLabels = [];
  let lastMonth = -1;

  const rects = days.map((day, idx) => {
    const pos = firstRow + idx;
    const col = Math.floor(pos / 7);
    const row = pos % 7;
    const x = leftPad + col * step;
    const y = topPad + row * step;

    const [, mStr, dStr] = day.date.split('-');
    const mIdx = Number(mStr) - 1;
    if (mIdx !== lastMonth && (Number(dStr) <= 7 || idx === 0)) {
      const prevLabel = monthLabels[monthLabels.length - 1];
      if (!prevLabel) {
        // Lewati label pertama jika hari awal sudah mendekati akhir bulan (kurang dari 12 hari tersisa)
        if (Number(dStr) <= 18) {
          monthLabels.push({ x, label: monthNames[mIdx] });
        }
      } else if (x - prevLabel.x >= 32) {
        monthLabels.push({ x, label: monthNames[mIdx] });
      }
      lastMonth = mIdx;
    }

    const level = Math.max(0, Math.min(4, Number(day.level || 0)));
    const tip = `${day.date}: ${day.completed}/${day.scheduled || 0} kebiasaan selesai${
      day.frozen ? ' (Streak Freeze)' : ''
    }`;

    return `<rect
      x="${x}" y="${y}" width="${cellSize}" height="${cellSize}" rx="3"
      fill="var(--heat-${level})"
      data-tooltip="${escapeHtml(tip)}"
      class="heatmap-cell"
    ></rect>`;
  });

  const monthTexts = monthLabels
    .map(
      (m) =>
        `<text x="${m.x}" y="12" fill="var(--text-muted)" font-size="10" font-weight="600">${m.label}</text>`
    )
    .join('');

  const dayLabels = [
    { row: 0, text: 'Sen' },
    { row: 2, text: 'Rab' },
    { row: 4, text: 'Jum' },
  ]
    .map(
      (d) =>
        `<text x="0" y="${topPad + d.row * step + 10}" fill="var(--text-muted)" font-size="10" font-weight="600">${d.text}</text>`
    )
    .join('');

  return `
    <div class="heatmap-scroll">
      <svg width="${svgWidth}" height="${svgHeight}" viewBox="0 0 ${svgWidth} ${svgHeight}" role="img" aria-label="Heatmap konsistensi tahunan">
        ${monthTexts}
        ${dayLabels}
        ${rects.join('')}
      </svg>
    </div>
  `;
}

/**
 * Grafik Tren Mingguan / Bulanan (SVG batang pastel + garis tren lembut).
 */
export function renderTrendChart(points = [], period = 'weekly') {
  if (!points || points.length === 0) {
    return '<p class="page-subtitle">Belum ada data tren.</p>';
  }

  const width = 620;
  const height = 220;
  const padLeft = 38;
  const padRight = 18;
  const padTop = 20;
  const padBottom = 34;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const slotW = plotW / points.length;
  const barW = Math.min(44, Math.max(18, slotW * 0.52));

  const gridLines = [0, 50, 100]
    .map((val) => {
      const y = padTop + plotH - (val / 100) * plotH;
      return `
        <line x1="${padLeft}" y1="${y}" x2="${width - padRight}" y2="${y}" stroke="var(--border-soft)" stroke-dasharray="${
        val === 0 ? '' : '4 4'
      }" />
        <text x="${padLeft - 8}" y="${y + 4}" text-anchor="end" fill="var(--text-muted)" font-size="11">${val}%</text>
      `;
    })
    .join('');

  const polyCoords = [];
  const bars = points
    .map((p, idx) => {
      const rate = Math.max(0, Math.min(100, Number(p.rate || 0)));
      const barH = Math.max(4, (rate / 100) * plotH);
      const cx = padLeft + idx * slotW + slotW / 2;
      const x = cx - barW / 2;
      const y = padTop + plotH - barH;
      polyCoords.push(`${cx.toFixed(1)},${y.toFixed(1)}`);

      const tip = `${p.label} (${period === 'monthly' ? 'Bulanan' : 'Mingguan'}): ${rate}% (${p.completed} selesai)`;
      return `
        <g class="trend-bar-group" data-tooltip="${escapeHtml(tip)}">
          <rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${barW.toFixed(1)}" height="${barH.toFixed(1)}" rx="8" fill="var(--pastel-sky)" opacity="0.88" />
          <text x="${cx.toFixed(1)}" y="${(y - 6).toFixed(1)}" text-anchor="middle" fill="var(--text-secondary)" font-size="10.5" font-weight="700">${rate}%</text>
          <text x="${cx.toFixed(1)}" y="${height - 10}" text-anchor="middle" fill="var(--text-muted)" font-size="11" font-weight="600">${escapeHtml(
        p.label
      )}</text>
        </g>
      `;
    })
    .join('');

  const trendLine =
    polyCoords.length > 1
      ? `<polyline fill="none" stroke="var(--pastel-sage-strong)" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" points="${polyCoords.join(
          ' '
        )}" />`
      : '';

  const dots = polyCoords
    .map((pt) => {
      const [cx, cy] = pt.split(',');
      return `<circle cx="${cx}" cy="${cy}" r="3.8" fill="var(--bg-surface)" stroke="var(--pastel-sage-strong)" stroke-width="2.2" />`;
    })
    .join('');

  return `
    <svg viewBox="0 0 ${width} ${height}" style="width:100%;height:auto;max-height:240px;" role="img" aria-label="Grafik tren konsistensi">
      ${gridLines}
      ${bars}
      ${trendLine}
      ${dots}
    </svg>
  `;
}

/**
 * Grafik Batang Horizontal Pastel per Kategori.
 */
export function renderCategoryBars(categories = []) {
  if (!categories || categories.length === 0) {
    return '<p class="page-subtitle">Belum ada kebiasaan aktif untuk diukur per kategori.</p>';
  }

  return `
    <div class="category-list">
      ${categories
        .map((c) => {
          const color = getCategoryColor(c.category);
          return `
            <div class="category-row">
              <div class="category-row-top">
                <span>${escapeHtml(c.category)} <span style="color:var(--text-muted);font-weight:500;">(${c.habits_count} kebiasaan)</span></span>
                <span class="tabular">${c.rate}%</span>
              </div>
              <div class="mini-progress-track" style="height:10px;">
                <div class="mini-progress-fill" style="width:${c.rate}%;background:var(--pastel-${color});"></div>
              </div>
            </div>
          `;
        })
        .join('')}
    </div>
  `;
}

/**
 * Mengaktifkan tooltip interaktif untuk semua elemen [data-tooltip] di dalam container.
 */
export function bindChartTooltips(container) {
  const tooltip = document.getElementById('chart-tooltip');
  if (!tooltip || !container) return;

  container.addEventListener('mouseover', (e) => {
    const target = e.target.closest('[data-tooltip]');
    if (!target) return;
    tooltip.textContent = target.getAttribute('data-tooltip');
    tooltip.classList.remove('hidden');
  });

  container.addEventListener('mousemove', (e) => {
    if (tooltip.classList.contains('hidden')) return;
    tooltip.style.left = `${Math.min(window.innerWidth - 220, e.clientX + 14)}px`;
    tooltip.style.top = `${Math.max(12, e.clientY - 36)}px`;
  });

  container.addEventListener('mouseout', (e) => {
    if (e.target.closest('[data-tooltip]')) {
      tooltip.classList.add('hidden');
    }
  });
}
