// Application entry point: wires up DOM events, renders the dashboard
// and modals, and orchestrates the store + platforms + ai layers.

import {
  listCourses,
  getCourse,
  findCourseByUrl,
  addCourse,
  updateCourse,
  deleteCourse,
  recordSession,
  listSessions,
  syncFromCloud,
  hasSupabaseConfig,
  setSupabaseConfig,
  getSupabaseConfig,
  getDeviceId,
  getUserId,
  statsToday,
  statsOverall,
  statsLastNDays,
  statsByCategory,
  backfillPublicLinks,
} from './store.js';
import { findOrCreatePublicCourse } from './public.js';
import {
  detectPlatform,
  fetchMeta,
  PLATFORM_LABELS,
  PLATFORM_COLORS,
} from './platforms.js';
import {
  classifyCourse,
  hasApiKey as hasGeminiKey,
  setApiKey as setGeminiKey,
  getApiKey as getGeminiKey,
  DEFAULT_CATEGORIES,
} from './ai.js';
import {
  fmtDuration,
  fmtDurationFull,
  fmtRelTime,
  parseTimeInput,
  escapeHtml,
  pct,
  debounce,
  todayStr,
} from './utils.js';

// ============================================================
// State (in-memory view filters)
// ============================================================
const view = {
  status: 'all',
  category: 'all',
  search: '',
};

let pendingMeta = null;       // staged metadata while user is in Add modal

// ============================================================
// Toast
// ============================================================
let toastTimer = null;
function toast(msg, ms = 2500) {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.hidden = true; }, ms);
}

// ============================================================
// Init
// ============================================================
export async function init() {
  wireTopbar();
  wireAddModal();
  wireSettingsModal();
  wireDetailModal();
  wireFilters();

  // Initial render from local first (instant)
  render();

  // Then pull cloud and re-render
  if (hasSupabaseConfig()) {
    try {
      const r = await syncFromCloud();
      if (r.courses || r.sessions) {
        toast(`已同步：${r.courses} 课程 / ${r.sessions} 记录`);
        render();
      }
    } catch (e) {
      console.warn('cloud sync failed', e);
    }
  } else {
    // No Supabase config yet — gently prompt user
    setTimeout(() => {
      toast('未配置 Supabase，点击右上角设置以启用云同步', 5000);
    }, 600);
  }

  // Listen for changes from other tabs / userscript
  window.addEventListener('storage', (e) => {
    if (e.key && (e.key.startsWith('lt_'))) render();
  });
}

// ============================================================
// Top bar
// ============================================================
function wireTopbar() {
  document.getElementById('btn-add').addEventListener('click', openAddModal);
  document.getElementById('btn-settings').addEventListener('click', openSettingsModal);
  document.getElementById('btn-sync').addEventListener('click', async () => {
    if (!hasSupabaseConfig()) { toast('请先在设置里填 Supabase 配置'); return; }
    toast('正在同步…');
    const r = await syncFromCloud();
    toast(`同步完成：${r.courses} 课程 / ${r.sessions} 记录`);
    render();
  });
}

// ============================================================
// Filters
// ============================================================
function wireFilters() {
  document.getElementById('filter-status').addEventListener('click', (e) => {
    const btn = e.target.closest('.filter-chip');
    if (!btn) return;
    view.status = btn.dataset.status;
    render();
  });

  document.getElementById('filter-category').addEventListener('click', (e) => {
    const btn = e.target.closest('.filter-chip');
    if (!btn) return;
    view.category = btn.dataset.category;
    render();
  });

  const searchInput = document.getElementById('search-input');
  searchInput.addEventListener('input', debounce(() => {
    view.search = searchInput.value.trim().toLowerCase();
    render();
  }, 200));
}

// ============================================================
// Render orchestrator
// ============================================================
function render() {
  renderStats();
  renderCharts();
  renderFilters();
  renderCourseList();
}

// ----- Stats -----
function renderStats() {
  const t = statsToday();
  const ov = statsOverall();
  document.getElementById('stat-today').textContent = fmtDuration(t.total_seconds) || '0m';
  document.getElementById('stat-today-sub').textContent =
    t.session_count ? `${t.session_count} 次学习` : '今天还没开始';

  document.getElementById('stat-total').textContent = fmtDuration(ov.watchedSeconds) || '0m';
  document.getElementById('stat-total-sub').textContent =
    `${ov.studyDays} 个学习日 · 库存 ${fmtDuration(ov.libraryHours)}`;

  document.getElementById('stat-learning').textContent = ov.learning;
  document.getElementById('stat-learning-sub').textContent = '个课程';

  document.getElementById('stat-wishlist').textContent = ov.wishlist;
  document.getElementById('stat-wishlist-sub').textContent = '个课程';
}

// ----- Charts -----
function renderCharts() {
  renderWeekChart();
  renderPieChart();
}

function renderWeekChart() {
  const canvas = document.getElementById('chart-week');
  if (!canvas) return;
  const dpr = window.devicePixelRatio || 1;
  const rect = canvas.getBoundingClientRect();
  const W = rect.width || 600;
  const H = 120;
  canvas.width = W * dpr;
  canvas.height = H * dpr;
  canvas.style.height = `${H}px`;
  const ctx = canvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, W, H);

  const data = statsLastNDays(7);
  const maxSec = Math.max(60, ...data.map(d => d.total_seconds));
  const barW = (W - 40) / data.length;
  const padL = 24;
  const baseY = H - 22;
  const chartH = baseY - 10;

  // Grid line
  ctx.strokeStyle = '#e5e7eb';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(padL, baseY);
  ctx.lineTo(W - 8, baseY);
  ctx.stroke();

  for (let i = 0; i < data.length; i++) {
    const d = data[i];
    const h = Math.max(2, (d.total_seconds / maxSec) * chartH);
    const x = padL + i * barW + 4;
    const y = baseY - h;
    const bw = barW - 10;
    // bar
    ctx.fillStyle = d.total_seconds > 0 ? '#111' : '#e5e7eb';
    roundRect(ctx, x, y, bw, h, 4);
    ctx.fill();

    // day label
    const dt = new Date(d.day);
    const lbl = ['日', '一', '二', '三', '四', '五', '六'][dt.getDay()];
    ctx.fillStyle = '#9ca3af';
    ctx.font = '11px -apple-system, BlinkMacSystemFont, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(lbl, x + bw / 2, H - 6);

    // value if has data
    if (d.total_seconds > 0) {
      ctx.fillStyle = '#111';
      ctx.font = '10px -apple-system, sans-serif';
      ctx.fillText(fmtDuration(d.total_seconds), x + bw / 2, y - 4);
    }
  }
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h);
  ctx.lineTo(x, y + h);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

const PIE_COLORS = [
  '#111111', '#2563eb', '#10b981', '#f59e0b',
  '#ef4444', '#ec4899', '#8b5cf6', '#14b8a6',
  '#f97316', '#06b6d4', '#84cc16', '#a855f7',
];

function renderPieChart() {
  const canvas = document.getElementById('chart-pie');
  const legend = document.getElementById('pie-legend');
  const stats = statsByCategory().filter(c => c.watched_seconds > 0 || c.count > 0);
  if (!stats.length) {
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    legend.innerHTML = '<div class="legend-item"><span class="legend-label">暂无数据</span></div>';
    drawEmptyDonut(canvas);
    return;
  }
  const useWatched = stats.some(c => c.watched_seconds > 0);
  const totalKey = useWatched ? 'watched_seconds' : 'count';
  const total = stats.reduce((s, c) => s + (c[totalKey] || 0), 0);
  if (!total) {
    drawEmptyDonut(canvas);
    return;
  }

  const ctx = canvas.getContext('2d');
  const dpr = window.devicePixelRatio || 1;
  const SIZE = 160;
  canvas.width = SIZE * dpr;
  canvas.height = SIZE * dpr;
  canvas.style.width = `${SIZE}px`;
  canvas.style.height = `${SIZE}px`;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, SIZE, SIZE);

  const cx = SIZE / 2;
  const cy = SIZE / 2;
  const rOuter = 70;
  const rInner = 42;

  let acc = -Math.PI / 2;
  stats.forEach((c, i) => {
    const val = c[totalKey] || 0;
    if (!val) return;
    const angle = (val / total) * Math.PI * 2;
    ctx.beginPath();
    ctx.fillStyle = PIE_COLORS[i % PIE_COLORS.length];
    ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, rOuter, acc, acc + angle);
    ctx.closePath();
    ctx.fill();
    acc += angle;
  });

  // donut hole
  ctx.fillStyle = '#fff';
  ctx.beginPath();
  ctx.arc(cx, cy, rInner, 0, Math.PI * 2);
  ctx.fill();

  // center text
  ctx.fillStyle = '#111';
  ctx.font = '600 16px -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(useWatched ? fmtDuration(total) : `${total} 课`, cx, cy - 4);
  ctx.fillStyle = '#9ca3af';
  ctx.font = '10px -apple-system, sans-serif';
  ctx.fillText(useWatched ? '已观看' : '总数', cx, cy + 12);

  // legend
  legend.innerHTML = stats.slice(0, 8).map((c, i) => `
    <div class="legend-item">
      <span class="legend-dot" style="background:${PIE_COLORS[i % PIE_COLORS.length]}"></span>
      <span class="legend-label">${escapeHtml(c.label)}</span>
      <span class="legend-value">${useWatched ? fmtDuration(c.watched_seconds) : (c.count + ' 课')}</span>
    </div>
  `).join('');
}

function drawEmptyDonut(canvas) {
  const ctx = canvas.getContext('2d');
  const dpr = window.devicePixelRatio || 1;
  const SIZE = 160;
  canvas.width = SIZE * dpr;
  canvas.height = SIZE * dpr;
  canvas.style.width = `${SIZE}px`;
  canvas.style.height = `${SIZE}px`;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, SIZE, SIZE);
  ctx.strokeStyle = '#e5e7eb';
  ctx.lineWidth = 28;
  ctx.beginPath();
  ctx.arc(SIZE / 2, SIZE / 2, 56, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#9ca3af';
  ctx.font = '12px -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('暂无数据', SIZE / 2, SIZE / 2);
}

// ----- Filters -----
function renderFilters() {
  const list = listCourses();
  const counts = {
    all: list.length,
    learning: list.filter(c => c.status === 'learning').length,
    wishlist: list.filter(c => c.status === 'wishlist').length,
    done: list.filter(c => c.status === 'done').length,
    archived: list.filter(c => c.status === 'archived').length,
  };
  document.querySelector('[data-count-all]').textContent = counts.all;
  document.querySelector('[data-count-learning]').textContent = counts.learning;
  document.querySelector('[data-count-wishlist]').textContent = counts.wishlist;
  document.querySelector('[data-count-done]').textContent = counts.done;
  document.querySelector('[data-count-archived]').textContent = counts.archived;

  document.querySelectorAll('#filter-status .filter-chip').forEach(b => {
    b.classList.toggle('active', b.dataset.status === view.status);
  });

  // Category filter — show categories that actually have courses
  const catCounts = new Map();
  for (const c of list) {
    const label = c.category_label || c.category || '未分类';
    catCounts.set(label, (catCounts.get(label) || 0) + 1);
  }
  const sorted = [...catCounts.entries()].sort((a, b) => b[1] - a[1]);
  const catEl = document.getElementById('filter-category');
  catEl.innerHTML = [
    `<button class="filter-chip ${view.category === 'all' ? 'active' : ''}" data-category="all">所有领域</button>`,
    ...sorted.map(([label, count]) => `
      <button class="filter-chip ${view.category === label ? 'active' : ''}" data-category="${escapeHtml(label)}">${escapeHtml(label)} <span class="count">${count}</span></button>
    `),
  ].join('');
}

// ----- Course cards -----
function renderCourseList() {
  let list = listCourses();
  if (view.status !== 'all') list = list.filter(c => c.status === view.status);
  if (view.category !== 'all') {
    list = list.filter(c => (c.category_label || c.category || '未分类') === view.category);
  }
  if (view.search) {
    const q = view.search;
    list = list.filter(c =>
      (c.title || '').toLowerCase().includes(q) ||
      (c.author || '').toLowerCase().includes(q) ||
      (c.category_label || '').toLowerCase().includes(q) ||
      (c.tags || []).some(t => (t || '').toLowerCase().includes(q))
    );
  }

  const grid = document.getElementById('course-list');
  const empty = document.getElementById('empty-state');
  if (!list.length) {
    grid.innerHTML = '';
    empty.hidden = false;
    return;
  }
  empty.hidden = true;
  grid.innerHTML = list.map(courseCardHtml).join('');
  grid.querySelectorAll('.course-card').forEach(card => {
    card.addEventListener('click', () => openDetail(card.dataset.id));
  });
}

function courseCardHtml(c) {
  const platformLabel = PLATFORM_LABELS[c.platform] || c.platform;
  const platformColor = PLATFORM_COLORS[c.platform] || '#888';
  const cover = c.cover_url
    ? `<img src="${escapeHtml(c.cover_url)}" loading="lazy" referrerpolicy="no-referrer" onerror="this.parentElement.innerHTML='<div class=\\'course-cover-fallback\\'>📺</div>'">`
    : `<div class="course-cover-fallback">📺</div>`;
  const dur = c.duration_seconds ? fmtDuration(c.duration_seconds) : '时长未知';
  const progressPct = pct(c.progress_seconds, c.duration_seconds);
  const statusBadge = c.status !== 'wishlist'
    ? `<span class="course-badge status-${c.status}">${{ learning: '学习中', done: '完成', archived: '归档' }[c.status]}</span>`
    : '';
  const cat = c.category_label || c.category;
  return `
    <div class="course-card" data-id="${c.id}">
      <div class="course-cover">
        ${cover}
        ${statusBadge}
        <span class="course-duration">${escapeHtml(dur)}</span>
      </div>
      <div class="course-body">
        <div class="course-title">${escapeHtml(c.title)}</div>
        <div class="course-meta">
          <span class="platform-tag" style="background:${platformColor}">${escapeHtml(platformLabel)}</span>
          <span class="author">${escapeHtml(c.author || '')}</span>
          <span>${fmtRelTime(c.last_watched_at || c.added_at)}</span>
        </div>
        <div class="course-category-row">
          ${cat ? `<span class="tag primary">${escapeHtml(cat)}</span>` : ''}
          ${(c.tags || []).slice(0, 2).map(t => `<span class="tag">${escapeHtml(t)}</span>`).join('')}
        </div>
        <div class="progress-bar">
          <div class="progress-fill ${progressPct >= 100 ? 'complete' : ''}" style="width:${progressPct}%"></div>
        </div>
        <div class="progress-text">
          <span>${fmtDuration(c.progress_seconds)} / ${fmtDuration(c.duration_seconds)}</span>
          <span>${progressPct}%</span>
        </div>
      </div>
    </div>
  `;
}

// ============================================================
// Add modal
// ============================================================
function wireAddModal() {
  const modal = document.getElementById('modal-add');
  modal.querySelectorAll('[data-close]').forEach(b => b.addEventListener('click', closeAddModal));

  document.getElementById('add-fetch').addEventListener('click', tryFetchMeta);
  document.getElementById('add-url').addEventListener('paste', (e) => {
    setTimeout(tryFetchMeta, 50);
  });
  document.getElementById('add-url').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { e.preventDefault(); tryFetchMeta(); }
  });

  document.getElementById('add-save').addEventListener('click', saveCourse);

  document.getElementById('prev-status').addEventListener('click', (e) => {
    const btn = e.target.closest('button');
    if (!btn) return;
    document.querySelectorAll('#prev-status button').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
  });
}

function openAddModal() {
  document.getElementById('modal-add').hidden = false;
  document.getElementById('add-url').value = '';
  document.getElementById('add-hint').textContent = '';
  document.getElementById('add-preview').hidden = true;
  document.getElementById('add-save').disabled = true;
  pendingMeta = null;
  setTimeout(() => document.getElementById('add-url').focus(), 100);
}
function closeAddModal() {
  document.getElementById('modal-add').hidden = true;
}

async function tryFetchMeta() {
  const url = document.getElementById('add-url').value.trim();
  if (!url) return;

  // Prevent dupes
  const existing = findCourseByUrl(url);
  if (existing) {
    document.getElementById('add-hint').textContent = '⚠️ 已经添加过这个链接';
    document.getElementById('add-save').disabled = true;
    return;
  }

  const det = detectPlatform(url);
  document.getElementById('add-hint').textContent = `检测到平台：${PLATFORM_LABELS[det.platform] || '未知'}，正在抓取元数据…`;

  const meta = await fetchMeta(url);
  pendingMeta = meta;

  // Fill preview
  document.getElementById('add-preview').hidden = false;
  document.getElementById('prev-cover').src = meta.cover_url || '';
  document.getElementById('prev-cover').style.opacity = meta.cover_url ? 1 : 0.2;
  document.getElementById('prev-title').value = meta.title || '';
  document.getElementById('prev-author').value = meta.author || '';
  document.getElementById('prev-duration').value = meta.duration_seconds
    ? fmtDurationFull(meta.duration_seconds)
    : '';
  document.getElementById('prev-platform').value = PLATFORM_LABELS[meta.platform] || meta.platform;
  document.getElementById('prev-category').value = '';
  document.getElementById('prev-description').value = meta.description || '';

  document.getElementById('add-save').disabled = false;

  // Try AI classification in background
  if (hasGeminiKey() && (meta.title || meta.description)) {
    document.getElementById('add-hint').textContent = '元数据已抓取，AI 正在分类…';
    try {
      const cls = await classifyCourse(meta);
      if (cls) {
        document.getElementById('prev-category').value = cls.category_label;
        pendingMeta._ai = cls;
        document.getElementById('add-hint').textContent = `已分类为「${cls.category_label}」${cls.summary ? '：' + cls.summary : ''}`;
      } else {
        document.getElementById('add-hint').textContent = '元数据已抓取，AI 分类失败（请手填）';
      }
    } catch (e) {
      document.getElementById('add-hint').textContent = '元数据已抓取（AI 分类失败）';
    }
  } else if (!meta.title) {
    document.getElementById('add-hint').textContent = '⚠️ 元数据抓取失败，请手动填写（B站需 CORS 代理，可改用油猴脚本）';
  } else {
    const tip = hasGeminiKey() ? '' : '（提示：在设置里填 Gemini key 可自动分类）';
    document.getElementById('add-hint').textContent = '元数据已抓取 ' + tip;
  }
}

function saveCourse() {
  if (!pendingMeta) return;
  const status = document.querySelector('#prev-status button.active')?.dataset.status || 'wishlist';
  const cat = document.getElementById('prev-category').value.trim();
  const known = DEFAULT_CATEGORIES.find(c => c.label === cat);

  const course = addCourse({
    ...pendingMeta,
    title: document.getElementById('prev-title').value.trim() || pendingMeta.title || '(未命名)',
    author: document.getElementById('prev-author').value.trim(),
    duration_seconds: parseTimeInput(document.getElementById('prev-duration').value) || pendingMeta.duration_seconds || 0,
    description: document.getElementById('prev-description').value.trim(),
    category: known ? known.id : (cat ? `custom-${cat}` : ''),
    category_label: cat,
    tags: pendingMeta._ai?.tags || [],
    status,
  });

  closeAddModal();
  toast('已添加：' + course.title);
  render();
}

// ============================================================
// Detail modal
// ============================================================
function wireDetailModal() {
  const modal = document.getElementById('modal-detail');
  modal.querySelectorAll('[data-close]').forEach(b => b.addEventListener('click', closeDetail));
}
function closeDetail() {
  document.getElementById('modal-detail').hidden = true;
}

function openDetail(id) {
  const c = getCourse(id);
  if (!c) return;
  const modal = document.getElementById('modal-detail');
  document.getElementById('detail-title').textContent = c.title;

  const sessions = listSessions(id).sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
  const progressPct = pct(c.progress_seconds, c.duration_seconds);
  const platformLabel = PLATFORM_LABELS[c.platform] || c.platform;
  const platformColor = PLATFORM_COLORS[c.platform] || '#888';
  const cat = c.category_label || c.category;

  document.getElementById('detail-content').innerHTML = `
    <div class="detail-hero">
      ${c.cover_url
        ? `<img class="detail-cover" src="${escapeHtml(c.cover_url)}" referrerpolicy="no-referrer">`
        : `<div class="detail-cover course-cover-fallback">📺</div>`}
      <div class="detail-info">
        <div class="detail-meta">
          <span class="platform-tag" style="background:${platformColor};color:#fff;padding:1px 7px;border-radius:4px;font-size:11px">${escapeHtml(platformLabel)}</span>
          <span>${escapeHtml(c.author || '')}</span>
          ${cat ? `<span class="tag primary">${escapeHtml(cat)}</span>` : ''}
          ${(c.tags || []).map(t => `<span class="tag">${escapeHtml(t)}</span>`).join('')}
        </div>
        <div class="detail-meta">
          <a href="${escapeHtml(c.url)}" target="_blank">${escapeHtml(c.url)}</a>
        </div>
        <div class="detail-meta">
          <span>总时长 ${fmtDuration(c.duration_seconds) || '未知'}</span>
          ${c.episode_count > 1 ? `<span>· ${c.episode_count} 集（当前 ${c.current_episode}）</span>` : ''}
          <span>· 添加于 ${fmtRelTime(c.added_at)}</span>
        </div>
        ${c.description ? `<div class="detail-description">${escapeHtml(c.description)}</div>` : ''}
      </div>
    </div>

    <div class="detail-progress-block">
      <div class="detail-progress-header">
        <div>
          <div style="font-size:12px;color:var(--text-muted);text-transform:uppercase;letter-spacing:.4px">观看进度</div>
          <div class="detail-progress-percent">${progressPct}%</div>
        </div>
        <div style="text-align:right">
          <div style="font-size:14px;color:var(--text)">${fmtDuration(c.progress_seconds)} / ${fmtDuration(c.duration_seconds) || '未知'}</div>
          <div style="font-size:12px;color:var(--text-faint)">最后学习：${fmtRelTime(c.last_watched_at) || '还没开始'}</div>
        </div>
      </div>
      <div class="detail-progress-bar">
        <div class="detail-progress-fill ${progressPct >= 100 ? 'complete' : ''}" style="width:${progressPct}%"></div>
      </div>

      <div class="detail-progress-controls">
        <div>
          <label style="font-size:11px;color:var(--text-muted);display:block;margin-bottom:4px">当前进度 (HH:MM:SS 或秒数)</label>
          <input type="text" id="dp-progress" value="${fmtDurationFull(c.progress_seconds)}">
        </div>
        <div>
          <label style="font-size:11px;color:var(--text-muted);display:block;margin-bottom:4px">本次学习时长 (分钟)</label>
          <input type="number" id="dp-duration" placeholder="可选" min="0">
        </div>
        <button class="btn-primary" id="dp-save">记录</button>
      </div>
    </div>

    <div class="detail-actions">
      <button class="btn-secondary" data-act="status" data-value="wishlist" ${c.status === 'wishlist' ? 'disabled' : ''}>设为待看</button>
      <button class="btn-secondary" data-act="status" data-value="learning" ${c.status === 'learning' ? 'disabled' : ''}>设为学习中</button>
      <button class="btn-secondary" data-act="status" data-value="done" ${c.status === 'done' ? 'disabled' : ''}>标记完成</button>
      <button class="btn-secondary" data-act="status" data-value="archived" ${c.status === 'archived' ? 'disabled' : ''}>归档</button>
      <div style="flex:1"></div>
      ${c.public_course_id
        ? `<a class="btn-secondary" href="../c/?id=${c.public_course_id}" target="_blank" rel="noopener" title="跳转到这门课的公开详情页（评分/评语聚合）">公开页 ↗</a>`
        : `<button class="btn-secondary" data-act="link-public" title="把这门课加入公共课程库">关联公共库</button>`}
      <button class="btn-secondary" data-act="edit">编辑</button>
      <button class="btn-secondary" data-act="open">打开链接</button>
      <button class="btn-danger" data-act="delete">删除</button>
    </div>

    <div class="detail-sessions">
      <h3>学习记录（${sessions.length}）</h3>
      ${sessions.length
        ? sessions.map(s => `
          <div class="session-row">
            <div>
              <div>${fmtDuration(s.duration_seconds)}</div>
              <div class="meta">${s.study_day}${s.progress_after != null ? ` · 进度到 ${fmtDurationFull(s.progress_after)}` : ''}</div>
            </div>
            <div class="meta">${fmtRelTime(s.created_at)}</div>
          </div>
        `).join('')
        : '<div class="session-empty">还没有学习记录</div>'
      }
    </div>
  `;

  modal.hidden = false;

  // Wire up controls
  document.getElementById('dp-save').addEventListener('click', () => {
    const newProgress = parseTimeInput(document.getElementById('dp-progress').value);
    const durMin = Number(document.getElementById('dp-duration').value) || 0;
    const durationSec = durMin * 60 || Math.max(0, newProgress - (c.progress_seconds || 0));
    if (newProgress < 0) { toast('进度不能为负'); return; }
    recordSession({
      courseId: c.id,
      durationSeconds: durationSec,
      progressBefore: c.progress_seconds || 0,
      progressAfter: newProgress,
    });
    toast(`已记录 +${fmtDuration(durationSec)}`);
    openDetail(c.id);
    render();
  });

  modal.querySelectorAll('[data-act]').forEach(b => {
    b.addEventListener('click', () => handleDetailAction(c.id, b.dataset.act, b.dataset.value));
  });
}

function handleDetailAction(id, act, value) {
  const c = getCourse(id);
  if (!c) return;
  if (act === 'status') {
    updateCourse(id, { status: value });
    openDetail(id);
    render();
  } else if (act === 'open') {
    window.open(c.url, '_blank');
  } else if (act === 'delete') {
    if (!confirm(`确认删除「${c.title}」及所有学习记录？`)) return;
    deleteCourse(id);
    closeDetail();
    render();
  } else if (act === 'edit') {
    openEditInline(id);
  } else if (act === 'link-public') {
    linkCourseToPublicNow(id);
  }
}

async function linkCourseToPublicNow(id) {
  const c = getCourse(id);
  if (!c) return;
  if (!hasSupabaseConfig()) { toast('请先在设置里配置 Supabase'); return; }
  toast('正在写入公共课程库…');
  try {
    const pc = await findOrCreatePublicCourse({
      url: c.url,
      platform: c.platform,
      external_id: c.external_id,
      title: c.title,
      author: c.author,
      cover_url: c.cover_url,
      description: c.description,
      duration_seconds: c.duration_seconds,
      episode_count: c.episode_count,
      category: c.category,
      category_label: c.category_label,
      tags: c.tags,
    });
    if (pc && pc.id) {
      updateCourse(id, { public_course_id: pc.id });
      toast('已关联到公共库');
      openDetail(id);
    } else {
      toast('关联失败，请稍后重试');
    }
  } catch (e) {
    toast('关联失败：' + (e.message || e));
  }
}

function openEditInline(id) {
  const c = getCourse(id);
  if (!c) return;
  const newTitle = prompt('编辑标题', c.title);
  if (newTitle === null) return;
  const newCat = prompt('编辑分类', c.category_label || '');
  if (newCat === null) return;
  const newDur = prompt('总时长 (HH:MM:SS 或秒数)', fmtDurationFull(c.duration_seconds));
  if (newDur === null) return;
  const newAuthor = prompt('UP主/作者', c.author || '');
  if (newAuthor === null) return;
  updateCourse(id, {
    title: newTitle || c.title,
    category_label: newCat,
    duration_seconds: parseTimeInput(newDur) || c.duration_seconds,
    author: newAuthor || c.author,
  });
  openDetail(id);
  render();
}

// ============================================================
// Settings modal
// ============================================================
function wireSettingsModal() {
  const modal = document.getElementById('modal-settings');
  modal.querySelectorAll('[data-close]').forEach(b => b.addEventListener('click', () => modal.hidden = true));

  document.getElementById('settings-save').addEventListener('click', async () => {
    const url = document.getElementById('set-sb-url').value.trim();
    const key = document.getElementById('set-sb-key').value.trim();
    const gKey = document.getElementById('set-gemini-key').value.trim();
    const dev = document.getElementById('set-device-id').value.trim() || 'user_default';
    setSupabaseConfig({ url, key });
    setGeminiKey(gKey);
    localStorage.setItem('lt_device_id', dev);
    toast('设置已保存');
    modal.hidden = true;
    if (hasSupabaseConfig()) {
      const r = await syncFromCloud();
      toast(`同步完成：${r.courses} 课程 / ${r.sessions} 记录`);
      render();
    }
  });

  document.getElementById('btn-export-json').addEventListener('click', exportAll);
  document.getElementById('btn-import-json').addEventListener('click', () => {
    document.getElementById('import-file').click();
  });
  document.getElementById('import-file').addEventListener('change', importAll);
  document.getElementById('btn-show-schema').addEventListener('click', () => {
    window.open('../docs/supabase-schema.sql', '_blank');
  });
}

function openSettingsModal() {
  const cfg = getSupabaseConfig();
  document.getElementById('set-sb-url').value = cfg.url || '';
  document.getElementById('set-sb-key').value = cfg.key || '';
  document.getElementById('set-gemini-key').value = getGeminiKey();
  document.getElementById('set-device-id').value = getDeviceId();
  document.getElementById('modal-settings').hidden = false;
}

function exportAll() {
  const data = {
    courses: JSON.parse(localStorage.getItem('lt_courses') || '[]'),
    sessions: JSON.parse(localStorage.getItem('lt_sessions') || '[]'),
    exported_at: new Date().toISOString(),
  };
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `learning-tracker-${todayStr()}.json`;
  a.click();
}

async function importAll(e) {
  const file = e.target.files?.[0];
  if (!file) return;
  try {
    const text = await file.text();
    const data = JSON.parse(text);
    if (Array.isArray(data.courses)) {
      const existing = JSON.parse(localStorage.getItem('lt_courses') || '[]');
      const ids = new Set(existing.map(c => c.id));
      const merged = existing.concat(data.courses.filter(c => !ids.has(c.id)));
      localStorage.setItem('lt_courses', JSON.stringify(merged));
    }
    if (Array.isArray(data.sessions)) {
      const existing = JSON.parse(localStorage.getItem('lt_sessions') || '[]');
      const ids = new Set(existing.map(s => s.id));
      const merged = existing.concat(data.sessions.filter(s => !ids.has(s.id)));
      localStorage.setItem('lt_sessions', JSON.stringify(merged));
    }
    toast('导入成功');
    render();
  } catch (err) {
    toast('导入失败：' + err.message);
  }
  e.target.value = '';
}
