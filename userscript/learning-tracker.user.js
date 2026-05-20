// ==UserScript==
// @name         网课追踪 · Learning Tracker
// @namespace    https://github.com/jadelin26/learning-tracker
// @version      0.1.0
// @description  在 B站 / 油管视频页注入一个面板：一键添加到 Learning Tracker 学习追踪器，并实时同步播放进度。
// @author       Jade
// @match        *://www.bilibili.com/video/*
// @match        *://www.bilibili.com/list/*
// @match        *://m.bilibili.com/video/*
// @match        *://www.youtube.com/watch*
// @match        *://www.youtube.com/playlist*
// @grant        GM_xmlhttpRequest
// @grant        GM_setValue
// @grant        GM_getValue
// @grant        GM_addStyle
// @grant        GM_registerMenuCommand
// @connect      *
// @run-at       document-idle
// ==/UserScript==

(function () {
  'use strict';

  // ============================================================
  // Storage helpers (GM_setValue / GM_getValue)
  // ============================================================
  const GM = typeof GM_setValue !== 'undefined';
  function gset(k, v) { GM ? GM_setValue(k, v) : localStorage.setItem('lt_' + k, JSON.stringify(v)); }
  function gget(k, d) {
    if (GM) {
      const v = GM_getValue(k, undefined);
      return v === undefined ? d : v;
    }
    try { return JSON.parse(localStorage.getItem('lt_' + k)) ?? d; } catch { return d; }
  }

  // ============================================================
  // Config menu (Tampermonkey menu commands)
  // ============================================================
  function promptConfig() {
    const url = prompt('Supabase URL (例如 https://xxxxx.supabase.co)', gget('sb_url', '') || '');
    if (url === null) return;
    const key = prompt('Supabase anon key', gget('sb_key', '') || '');
    if (key === null) return;
    const dev = prompt('Device ID', gget('device_id', 'user_default') || 'user_default');
    if (dev === null) return;
    gset('sb_url', (url || '').trim().replace(/\/$/, ''));
    gset('sb_key', (key || '').trim());
    gset('device_id', (dev || 'user_default').trim());
    alert('已保存 Learning Tracker 配置');
  }
  if (typeof GM_registerMenuCommand !== 'undefined') {
    GM_registerMenuCommand('⚙️ 配置 Learning Tracker', promptConfig);
  }

  // ============================================================
  // Supabase REST request via GM_xmlhttpRequest (bypasses CORS)
  // ============================================================
  function sbRequest({ method = 'GET', path, body, prefer }) {
    const url = gget('sb_url', '');
    const key = gget('sb_key', '');
    if (!url || !key) {
      return Promise.reject(new Error('Learning Tracker 未配置 Supabase，请先点 Tampermonkey 菜单配置'));
    }
    return new Promise((resolve, reject) => {
      const headers = {
        apikey: key,
        Authorization: `Bearer ${key}`,
        'Content-Type': 'application/json',
        Prefer: prefer || 'return=representation',
      };
      GM_xmlhttpRequest({
        method,
        url: `${url}/rest/v1${path}`,
        headers,
        data: body ? JSON.stringify(body) : undefined,
        onload: (res) => {
          if (res.status >= 200 && res.status < 300) {
            try {
              resolve(res.responseText ? JSON.parse(res.responseText) : null);
            } catch {
              resolve(res.responseText);
            }
          } else {
            reject(new Error(`HTTP ${res.status}: ${res.responseText}`));
          }
        },
        onerror: (err) => reject(err),
        ontimeout: () => reject(new Error('timeout')),
      });
    });
  }

  function uuid() {
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => {
      const r = (Math.random() * 16) | 0;
      return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16);
    });
  }

  // ============================================================
  // Site adapters: detect current video and extract metadata
  // ============================================================
  function detectSite() {
    const host = location.hostname;
    if (host.includes('bilibili.com')) return 'bilibili';
    if (host.includes('youtube.com')) return 'youtube';
    return null;
  }

  function findVideoEl() {
    // Prefer the largest visible <video>
    const vids = Array.from(document.querySelectorAll('video')).filter(v => v.offsetParent !== null);
    if (vids.length) {
      return vids.sort((a, b) => (b.videoWidth * b.videoHeight) - (a.videoWidth * a.videoHeight))[0];
    }
    return document.querySelector('video');
  }

  function getBiliMeta() {
    const m = location.pathname.match(/\/(BV[0-9A-Za-z]+)/);
    const bvid = m ? m[1] : '';
    const url = `https://www.bilibili.com/video/${bvid}/`;
    const titleEl = document.querySelector('h1.video-title, h1.title, .video-info-title');
    const title = (titleEl?.textContent || document.title || '').trim().replace(/_哔哩哔哩_bilibili$/, '');
    const upEl = document.querySelector('.up-name, .name a, .up-detail .up-name');
    const author = (upEl?.textContent || '').trim();
    const v = findVideoEl();
    const duration = v?.duration && isFinite(v.duration) ? Math.round(v.duration) : 0;
    const currentTime = v?.currentTime ? Math.round(v.currentTime) : 0;
    return {
      platform: 'bilibili',
      external_id: bvid,
      url,
      title,
      author,
      duration_seconds: duration,
      current_seconds: currentTime,
    };
  }

  function getYoutubeMeta() {
    const url = location.href.split('&')[0];
    const v = new URLSearchParams(location.search).get('v') || '';
    const title = (document.querySelector('h1.style-scope.ytd-watch-metadata, h1.title')?.textContent || document.title || '').trim().replace(/ - YouTube$/, '');
    const author = (document.querySelector('#owner #channel-name a, #channel-name a')?.textContent || '').trim();
    const vid = findVideoEl();
    const duration = vid?.duration && isFinite(vid.duration) ? Math.round(vid.duration) : 0;
    const currentTime = vid?.currentTime ? Math.round(vid.currentTime) : 0;
    return {
      platform: 'youtube',
      external_id: v,
      url,
      title,
      author,
      duration_seconds: duration,
      current_seconds: currentTime,
    };
  }

  function getCurrentMeta() {
    const site = detectSite();
    if (site === 'bilibili') return getBiliMeta();
    if (site === 'youtube') return getYoutubeMeta();
    return null;
  }

  // ============================================================
  // Floating panel UI
  // ============================================================
  const PANEL_HTML = `
    <div id="lt-fab" title="网课追踪">📚</div>
    <div id="lt-panel" hidden>
      <div class="lt-head">
        <span>📚 网课追踪</span>
        <button id="lt-close">×</button>
      </div>
      <div class="lt-body">
        <div class="lt-row" id="lt-title-row">
          <div class="lt-label">标题</div>
          <div class="lt-value" id="lt-title">—</div>
        </div>
        <div class="lt-row">
          <div class="lt-label">UP主</div>
          <div class="lt-value" id="lt-author">—</div>
        </div>
        <div class="lt-row">
          <div class="lt-label">进度</div>
          <div class="lt-value" id="lt-progress">— / —</div>
        </div>
        <div class="lt-status">
          <div class="lt-status-text" id="lt-status">未追踪</div>
        </div>
        <div class="lt-actions">
          <button id="lt-add">添加到追踪</button>
          <button id="lt-mark">记录进度</button>
          <button id="lt-open">打开网站</button>
        </div>
      </div>
    </div>
  `;

  const PANEL_CSS = `
    #lt-fab {
      position: fixed;
      bottom: 86px;
      right: 18px;
      width: 44px;
      height: 44px;
      background: #0a0a0a;
      color: #fff;
      border-radius: 50%;
      display: flex;
      align-items: center;
      justify-content: center;
      cursor: pointer;
      z-index: 999999;
      font-size: 20px;
      box-shadow: 0 4px 14px rgba(0,0,0,0.3);
      transition: transform .15s ease;
      user-select: none;
    }
    #lt-fab:hover { transform: scale(1.08); }
    #lt-panel {
      position: fixed;
      bottom: 140px;
      right: 18px;
      width: 280px;
      background: #fff;
      border-radius: 12px;
      box-shadow: 0 12px 32px rgba(0,0,0,0.18);
      z-index: 999999;
      font-family: -apple-system, BlinkMacSystemFont, "PingFang SC", "Microsoft YaHei", sans-serif;
      font-size: 13px;
      color: #111;
      overflow: hidden;
    }
    #lt-panel[hidden] { display: none; }
    .lt-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 10px 14px;
      background: #0a0a0a;
      color: #fff;
      font-weight: 600;
    }
    #lt-close {
      background: transparent;
      border: 0;
      color: #fff;
      font-size: 18px;
      cursor: pointer;
      line-height: 1;
    }
    .lt-body { padding: 12px 14px; }
    .lt-row {
      display: flex;
      gap: 8px;
      margin-bottom: 8px;
      font-size: 12px;
    }
    .lt-label { color: #999; min-width: 36px; }
    .lt-value { color: #111; flex: 1; word-break: break-word; }
    #lt-title { font-weight: 500; }
    .lt-status {
      padding: 8px 10px;
      background: #f5f5f5;
      border-radius: 6px;
      margin: 8px 0;
      font-size: 12px;
      color: #6b7280;
    }
    .lt-status.tracked { background: #dbeafe; color: #1d4ed8; }
    .lt-status.done { background: #d1fae5; color: #047857; }
    .lt-actions {
      display: flex;
      flex-direction: column;
      gap: 6px;
      margin-top: 4px;
    }
    .lt-actions button {
      width: 100%;
      padding: 7px;
      border: 1px solid #d4d4d4;
      background: #fff;
      border-radius: 6px;
      font-size: 13px;
      color: #111;
      cursor: pointer;
      font-family: inherit;
      transition: background .12s;
    }
    .lt-actions button:hover { background: #fafafa; }
    .lt-actions button:disabled { opacity: 0.4; cursor: not-allowed; }
    #lt-add { background: #0a0a0a; color: #fff; border-color: #0a0a0a; }
    #lt-add:hover { background: #222; }
    .lt-toast {
      position: fixed;
      bottom: 30px;
      right: 18px;
      background: #0a0a0a;
      color: #fff;
      padding: 8px 14px;
      border-radius: 6px;
      font-size: 13px;
      z-index: 1000000;
      box-shadow: 0 6px 16px rgba(0,0,0,0.25);
    }
  `;

  function mountUI() {
    if (typeof GM_addStyle !== 'undefined') GM_addStyle(PANEL_CSS);
    else {
      const s = document.createElement('style'); s.textContent = PANEL_CSS; document.head.appendChild(s);
    }
    const wrap = document.createElement('div');
    wrap.innerHTML = PANEL_HTML;
    document.body.appendChild(wrap);

    document.getElementById('lt-fab').addEventListener('click', togglePanel);
    document.getElementById('lt-close').addEventListener('click', () => {
      document.getElementById('lt-panel').hidden = true;
    });
    document.getElementById('lt-add').addEventListener('click', addCourse);
    document.getElementById('lt-mark').addEventListener('click', markProgress);
    document.getElementById('lt-open').addEventListener('click', () => {
      const site = gget('site_url', '');
      if (site) window.open(site, '_blank');
      else alert('未在 Tampermonkey 菜单中配置 Learning Tracker 网站地址。');
    });
  }

  function ltToast(msg, ms = 2500) {
    const old = document.querySelector('.lt-toast');
    if (old) old.remove();
    const d = document.createElement('div');
    d.className = 'lt-toast';
    d.textContent = msg;
    document.body.appendChild(d);
    setTimeout(() => d.remove(), ms);
  }

  let currentCourse = null;       // matching course row from Supabase, if any

  async function refreshPanel() {
    const meta = getCurrentMeta();
    if (!meta) return;
    document.getElementById('lt-title').textContent = meta.title || '—';
    document.getElementById('lt-author').textContent = meta.author || '—';
    document.getElementById('lt-progress').textContent =
      fmt(meta.current_seconds) + ' / ' + fmt(meta.duration_seconds);

    const statusEl = document.getElementById('lt-status');
    const addBtn = document.getElementById('lt-add');
    const markBtn = document.getElementById('lt-mark');

    try {
      const rows = await sbRequest({
        method: 'GET',
        path: `/courses?device_id=eq.${gget('device_id', 'user_default')}&external_id=eq.${meta.external_id}&select=id,title,status,progress_seconds,duration_seconds&limit=1`,
      });
      currentCourse = rows?.[0] || null;
    } catch (e) {
      console.warn('[LT] cloud check failed', e);
      currentCourse = null;
    }

    if (currentCourse) {
      statusEl.className = `lt-status tracked ${currentCourse.status === 'done' ? 'done' : ''}`;
      const map = { wishlist: '在待看清单', learning: '学习中', done: '已完成', archived: '已归档' };
      statusEl.textContent = map[currentCourse.status] || '已追踪';
      addBtn.textContent = '更新元数据';
      markBtn.disabled = false;
    } else {
      statusEl.className = 'lt-status';
      statusEl.textContent = '未追踪';
      addBtn.textContent = '添加到追踪';
      markBtn.disabled = true;
    }
  }

  function togglePanel() {
    const p = document.getElementById('lt-panel');
    p.hidden = !p.hidden;
    if (!p.hidden) refreshPanel();
  }

  function fmt(sec) {
    sec = Math.max(0, Math.floor(sec || 0));
    const h = Math.floor(sec / 3600);
    const m = Math.floor((sec % 3600) / 60);
    const s = sec % 60;
    if (h) return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
    return `${m}:${String(s).padStart(2, '0')}`;
  }

  async function addCourse() {
    const meta = getCurrentMeta();
    if (!meta) return ltToast('无法获取视频信息');
    if (!meta.title || !meta.duration_seconds) {
      ltToast('请先播放几秒以确保拿到时长');
      return;
    }
    try {
      const did = gget('device_id', 'user_default');
      const now = new Date().toISOString();
      if (currentCourse) {
        await sbRequest({
          method: 'PATCH',
          path: `/courses?id=eq.${currentCourse.id}`,
          prefer: 'return=minimal',
          body: {
            title: meta.title,
            author: meta.author,
            duration_seconds: meta.duration_seconds,
            updated_at: now,
          },
        });
        ltToast('已更新元数据');
      } else {
        const row = {
          id: uuid(),
          device_id: did,
          platform: meta.platform,
          url: meta.url,
          external_id: meta.external_id,
          title: meta.title,
          author: meta.author,
          duration_seconds: meta.duration_seconds,
          status: 'learning',
          progress_seconds: meta.current_seconds || 0,
          added_at: now,
          started_at: now,
          last_watched_at: now,
          created_at: now,
          updated_at: now,
        };
        await sbRequest({
          method: 'POST',
          path: '/courses',
          prefer: 'return=minimal',
          body: row,
        });
        ltToast('已添加到学习追踪');
      }
      await refreshPanel();
    } catch (e) {
      console.error(e);
      ltToast('保存失败：' + e.message);
    }
  }

  async function markProgress() {
    if (!currentCourse) return ltToast('请先添加到追踪');
    const meta = getCurrentMeta();
    if (!meta) return;
    const did = gget('device_id', 'user_default');
    const now = new Date();
    const studyDay = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    const before = currentCourse.progress_seconds || 0;
    const after = Math.max(before, meta.current_seconds || 0);
    const delta = after - before;
    if (delta <= 0) {
      ltToast('进度未推进');
      return;
    }
    try {
      await sbRequest({
        method: 'POST',
        path: '/study_sessions',
        prefer: 'return=minimal',
        body: {
          id: uuid(),
          device_id: did,
          course_id: currentCourse.id,
          study_day: studyDay,
          duration_seconds: delta,
          progress_before: before,
          progress_after: after,
          created_at: now.toISOString(),
        },
      });
      const newStatus = (meta.duration_seconds && after >= meta.duration_seconds) ? 'done' : 'learning';
      await sbRequest({
        method: 'PATCH',
        path: `/courses?id=eq.${currentCourse.id}`,
        prefer: 'return=minimal',
        body: {
          progress_seconds: after,
          last_watched_at: now.toISOString(),
          status: newStatus,
          ...(newStatus === 'done' ? { completed_at: now.toISOString() } : {}),
          updated_at: now.toISOString(),
        },
      });
      ltToast(`+ ${fmt(delta)} (${fmt(after)} / ${fmt(meta.duration_seconds)})`);
      await refreshPanel();
    } catch (e) {
      console.error(e);
      ltToast('记录失败：' + e.message);
    }
  }

  // ============================================================
  // Bootstrap: wait for video element to appear, then mount.
  // SPA navigation aware (YouTube + Bilibili are SPAs).
  // ============================================================
  function bootstrap() {
    if (!detectSite()) return;
    if (!document.getElementById('lt-fab')) mountUI();
    refreshPanel();
  }

  // Observe SPA URL changes
  let lastUrl = location.href;
  setInterval(() => {
    if (location.href !== lastUrl) {
      lastUrl = location.href;
      setTimeout(refreshPanel, 1200);
    }
  }, 1500);

  // Wait for video to load on first mount
  function tryBoot(retries = 30) {
    if (findVideoEl()) {
      bootstrap();
    } else if (retries > 0) {
      setTimeout(() => tryBoot(retries - 1), 500);
    } else {
      bootstrap();
    }
  }
  tryBoot();
})();
