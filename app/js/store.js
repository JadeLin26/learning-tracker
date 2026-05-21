// Data layer: localStorage as the source of truth on each device,
// Supabase REST as the cloud mirror that lets the user open the site
// from any browser and see the same library. The model is identical
// to the fitness-trainer project.
//
// Xueleia (学了吖) upgrade: when a course is added, we also async-link
// it to the shared `public_courses` library via app/js/public.js so
// other users can see/rate the course at /c/{public_course_id}.html.

import { uuid, todayStr } from './utils.js';
import { findOrCreatePublicCourse } from './public.js';

// --- Configuration: stored in localStorage so the user fills it in once
// after deploying to GitHub Pages. ---
const SB_URL_KEY = 'lt_supabase_url';
const SB_KEY_KEY = 'lt_supabase_anon_key';
const DEVICE_ID_KEY = 'lt_device_id';

export function getSupabaseConfig() {
  return {
    url: (localStorage.getItem(SB_URL_KEY) || '').replace(/\/$/, ''),
    key: localStorage.getItem(SB_KEY_KEY) || '',
  };
}

export function setSupabaseConfig({ url, key }) {
  localStorage.setItem(SB_URL_KEY, (url || '').trim());
  localStorage.setItem(SB_KEY_KEY, (key || '').trim());
}

export function hasSupabaseConfig() {
  const c = getSupabaseConfig();
  return !!c.url && !!c.key;
}

export function getDeviceId() {
  let id = localStorage.getItem(DEVICE_ID_KEY);
  if (!id) {
    id = 'user_default';
    localStorage.setItem(DEVICE_ID_KEY, id);
  }
  return id;
}

// In Xueleia, `user_id` is just the public-facing identifier we use
// when writing to shared tables (course_ratings / user_profiles).
// For now it's a 1:1 alias of device_id; later we may let the user
// adopt a stable handle that survives reinstalls.
export function getUserId() {
  return getDeviceId();
}

function sbHeaders() {
  const { key } = getSupabaseConfig();
  return {
    apikey: key,
    Authorization: `Bearer ${key}`,
    'Content-Type': 'application/json',
    Prefer: 'return=minimal',
  };
}

async function sbFetch(path, opts = {}) {
  if (!hasSupabaseConfig()) return null;
  const { url } = getSupabaseConfig();
  try {
    const res = await fetch(`${url}/rest/v1${path}`, {
      ...opts,
      headers: { ...sbHeaders(), ...(opts.headers || {}) },
    });
    if (!res.ok && res.status !== 204) {
      const t = await res.text().catch(() => '');
      console.warn('[supabase]', res.status, path, t);
      return null;
    }
    return res;
  } catch (e) {
    console.warn('[supabase] fetch failed', e);
    return null;
  }
}

// ============================================================
// Local storage for courses + sessions
// ============================================================
const COURSES_KEY = 'lt_courses';
const SESSIONS_KEY = 'lt_sessions';

function loadCourses() {
  try { return JSON.parse(localStorage.getItem(COURSES_KEY)) || []; }
  catch { return []; }
}
function saveCourses(list) {
  localStorage.setItem(COURSES_KEY, JSON.stringify(list));
}
function loadSessions() {
  try { return JSON.parse(localStorage.getItem(SESSIONS_KEY)) || []; }
  catch { return []; }
}
function saveSessions(list) {
  localStorage.setItem(SESSIONS_KEY, JSON.stringify(list));
}

// ============================================================
// Courses CRUD
// ============================================================
export function listCourses() {
  return loadCourses().sort((a, b) => {
    // status priority first: learning > wishlist > done > archived
    const order = { learning: 0, wishlist: 1, done: 2, archived: 3 };
    const oa = order[a.status] ?? 9;
    const ob = order[b.status] ?? 9;
    if (oa !== ob) return oa - ob;
    return new Date(b.added_at || 0) - new Date(a.added_at || 0);
  });
}

export function getCourse(id) {
  return loadCourses().find(c => c.id === id) || null;
}

export function findCourseByUrl(url) {
  return loadCourses().find(c => c.url === url) || null;
}

export function addCourse(data) {
  const list = loadCourses();
  const now = new Date().toISOString();
  const course = {
    id: uuid(),
    device_id: getDeviceId(),
    platform: data.platform || 'other',
    url: data.url,
    external_id: data.external_id || '',
    title: data.title || '(未命名)',
    author: data.author || '',
    cover_url: data.cover_url || '',
    description: data.description || '',
    duration_seconds: data.duration_seconds || 0,
    episode_count: data.episode_count || 1,
    category: data.category || '',
    category_label: data.category_label || '',
    tags: data.tags || [],
    status: data.status || 'wishlist',
    priority: data.priority || 0,
    progress_seconds: 0,
    current_episode: 1,
    notes: data.notes || '',
    public_course_id: data.public_course_id || null,
    added_at: now,
    started_at: null,
    completed_at: null,
    last_watched_at: null,
    created_at: now,
    updated_at: now,
  };
  list.push(course);
  saveCourses(list);
  syncCourseToCloud(course, 'insert');

  if (!course.public_course_id) {
    linkCourseToPublicAsync(course).catch(e => console.warn('[store] link public failed', e));
  }
  return course;
}

// Asynchronously associate a freshly-added private course row with
// the shared public_courses entry (creating it on demand). On success
// the course is updated locally + in the cloud with public_course_id.
async function linkCourseToPublicAsync(course) {
  if (!course || !course.url) return;
  const meta = {
    url: course.url,
    platform: course.platform,
    external_id: course.external_id,
    title: course.title,
    author: course.author,
    cover_url: course.cover_url,
    description: course.description,
    duration_seconds: course.duration_seconds,
    episode_count: course.episode_count,
    category: course.category,
    category_label: course.category_label,
    tags: course.tags,
  };
  const pc = await findOrCreatePublicCourse(meta);
  if (pc && pc.id) {
    updateCourse(course.id, { public_course_id: pc.id });
  }
}

// One-shot batch backfill: scan every local course without a
// public_course_id and link them. Useful right after the v2 schema
// is applied. Returns counts so the UI can toast progress.
export async function backfillPublicLinks() {
  const list = loadCourses().filter(c => !c.public_course_id);
  let ok = 0, fail = 0;
  for (const c of list) {
    try {
      await linkCourseToPublicAsync(c);
      ok++;
    } catch {
      fail++;
    }
  }
  return { total: list.length, ok, fail };
}

export function updateCourse(id, patch) {
  const list = loadCourses();
  const idx = list.findIndex(c => c.id === id);
  if (idx < 0) return null;
  const before = list[idx];
  const merged = { ...before, ...patch, updated_at: new Date().toISOString() };

  // Auto-transitions based on status changes
  if (patch.status === 'learning' && !before.started_at) {
    merged.started_at = new Date().toISOString();
  }
  if (patch.status === 'done' && !before.completed_at) {
    merged.completed_at = new Date().toISOString();
    if (merged.duration_seconds > 0 && merged.progress_seconds < merged.duration_seconds) {
      merged.progress_seconds = merged.duration_seconds;
    }
  }

  list[idx] = merged;
  saveCourses(list);
  syncCourseToCloud(merged, 'update');
  return merged;
}

export function deleteCourse(id) {
  const list = loadCourses().filter(c => c.id !== id);
  saveCourses(list);
  const sessions = loadSessions().filter(s => s.course_id !== id);
  saveSessions(sessions);
  sbFetch(`/courses?id=eq.${id}`, { method: 'DELETE' });
}

// ============================================================
// Progress / sessions
// ============================================================
export function recordSession({ courseId, durationSeconds, progressBefore, progressAfter, episode, notes }) {
  const list = loadSessions();
  const now = new Date().toISOString();
  const session = {
    id: uuid(),
    device_id: getDeviceId(),
    course_id: courseId,
    study_day: todayStr(),
    duration_seconds: Math.max(0, Math.round(durationSeconds || 0)),
    progress_before: progressBefore ?? null,
    progress_after: progressAfter ?? null,
    episode: episode ?? null,
    notes: notes || '',
    created_at: now,
  };
  list.push(session);
  saveSessions(list);

  // Update course aggregate
  const c = getCourse(courseId);
  if (c) {
    const patch = {
      progress_seconds: Math.max(c.progress_seconds || 0, progressAfter ?? (c.progress_seconds || 0)),
      last_watched_at: now,
    };
    if (c.status === 'wishlist') patch.status = 'learning';
    if (episode != null) patch.current_episode = episode;
    if (c.duration_seconds > 0 && patch.progress_seconds >= c.duration_seconds) {
      patch.status = 'done';
      patch.progress_seconds = c.duration_seconds;
    }
    updateCourse(courseId, patch);
  }

  syncSessionToCloud(session);
  return session;
}

export function listSessions(courseId) {
  const all = loadSessions();
  return courseId ? all.filter(s => s.course_id === courseId) : all;
}

export function deleteSession(id) {
  const list = loadSessions().filter(s => s.id !== id);
  saveSessions(list);
  sbFetch(`/study_sessions?id=eq.${id}`, { method: 'DELETE' });
}

// ============================================================
// Cloud sync
// ============================================================
function courseRow(c) {
  return {
    id: c.id,
    device_id: c.device_id,
    platform: c.platform,
    url: c.url,
    external_id: c.external_id || null,
    title: c.title,
    author: c.author || null,
    cover_url: c.cover_url || null,
    description: c.description || null,
    duration_seconds: c.duration_seconds || 0,
    episode_count: c.episode_count || 1,
    category: c.category || null,
    category_label: c.category_label || null,
    tags: c.tags || null,
    status: c.status,
    priority: c.priority || 0,
    progress_seconds: c.progress_seconds || 0,
    current_episode: c.current_episode || 1,
    notes: c.notes || null,
    public_course_id: c.public_course_id || null,
    added_at: c.added_at,
    started_at: c.started_at,
    completed_at: c.completed_at,
    last_watched_at: c.last_watched_at,
    created_at: c.created_at,
    updated_at: c.updated_at,
  };
}

async function syncCourseToCloud(course, action) {
  if (!hasSupabaseConfig()) return;
  if (action === 'insert') {
    await sbFetch('/courses', {
      method: 'POST',
      headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
      body: JSON.stringify(courseRow(course)),
    });
  } else {
    await sbFetch(`/courses?id=eq.${course.id}`, {
      method: 'PATCH',
      body: JSON.stringify(courseRow(course)),
    });
  }
}

async function syncSessionToCloud(s) {
  if (!hasSupabaseConfig()) return;
  await sbFetch('/study_sessions', {
    method: 'POST',
    body: JSON.stringify({
      id: s.id,
      device_id: s.device_id,
      course_id: s.course_id,
      study_day: s.study_day,
      duration_seconds: s.duration_seconds,
      progress_before: s.progress_before,
      progress_after: s.progress_after,
      episode: s.episode,
      notes: s.notes || null,
      created_at: s.created_at,
    }),
  });
}

export async function syncFromCloud() {
  if (!hasSupabaseConfig()) return { courses: 0, sessions: 0 };
  const did = getDeviceId();
  const cRes = await sbFetch(`/courses?device_id=eq.${did}&order=added_at.desc`);
  const sRes = await sbFetch(`/study_sessions?device_id=eq.${did}&order=created_at.desc`);
  let nC = 0, nS = 0;
  if (cRes) {
    const cloud = await cRes.json();
    const localById = new Map(loadCourses().map(c => [c.id, c]));
    for (const r of cloud) {
      const local = localById.get(r.id);
      // Cloud is authoritative if its updated_at is newer
      if (!local || new Date(r.updated_at || r.created_at || 0) >= new Date(local.updated_at || local.created_at || 0)) {
        localById.set(r.id, {
          ...r,
          tags: r.tags || [],
        });
        nC++;
      }
    }
    saveCourses([...localById.values()]);
  }
  if (sRes) {
    const cloud = await sRes.json();
    const localIds = new Set(loadSessions().map(s => s.id));
    const merged = loadSessions();
    for (const r of cloud) {
      if (!localIds.has(r.id)) {
        merged.push(r);
        nS++;
      }
    }
    saveSessions(merged);
  }
  return { courses: nC, sessions: nS };
}

// ============================================================
// Analytics
// ============================================================
export function statsToday() {
  const today = todayStr();
  const sessions = loadSessions().filter(s => s.study_day === today);
  return {
    total_seconds: sessions.reduce((s, r) => s + (r.duration_seconds || 0), 0),
    session_count: sessions.length,
  };
}

export function statsLastNDays(n = 7) {
  const out = [];
  const today = new Date();
  for (let i = n - 1; i >= 0; i--) {
    const d = new Date(today);
    d.setDate(d.getDate() - i);
    const day = todayStr(d);
    const sessions = loadSessions().filter(s => s.study_day === day);
    out.push({
      day,
      total_seconds: sessions.reduce((acc, r) => acc + (r.duration_seconds || 0), 0),
    });
  }
  return out;
}

export function statsByCategory() {
  const courses = loadCourses();
  const sessions = loadSessions();
  const byCat = new Map();
  for (const c of courses) {
    const k = c.category_label || c.category || '未分类';
    if (!byCat.has(k)) byCat.set(k, { label: k, count: 0, total_seconds: 0, watched_seconds: 0 });
    const e = byCat.get(k);
    e.count += 1;
    e.total_seconds += c.duration_seconds || 0;
    e.watched_seconds += c.progress_seconds || 0;
  }
  for (const s of sessions) {
    const c = courses.find(x => x.id === s.course_id);
    const k = c?.category_label || c?.category || '未分类';
    if (!byCat.has(k)) byCat.set(k, { label: k, count: 0, total_seconds: 0, watched_seconds: 0 });
    const e = byCat.get(k);
    e.watched_seconds = Math.max(e.watched_seconds, (e.watched_seconds || 0));
  }
  // Sort by watched_seconds desc, then count
  return [...byCat.values()].sort((a, b) => (b.watched_seconds - a.watched_seconds) || (b.count - a.count));
}

export function statsOverall() {
  const courses = loadCourses();
  const sessions = loadSessions();
  const totalCourses = courses.length;
  const learning = courses.filter(c => c.status === 'learning').length;
  const wishlist = courses.filter(c => c.status === 'wishlist').length;
  const done = courses.filter(c => c.status === 'done').length;
  const watchedSeconds = sessions.reduce((s, r) => s + (r.duration_seconds || 0), 0);
  const libraryHours = courses.reduce((s, c) => s + (c.duration_seconds || 0), 0);
  const studyDays = new Set(sessions.map(s => s.study_day)).size;
  return { totalCourses, learning, wishlist, done, watchedSeconds, libraryHours, studyDays };
}
