// Public layer: public_courses / course_ratings / user_profiles.
// Talks to Supabase via the existing REST + anon-key plumbing in
// store.js (we import the low-level fetcher). Used by both the
// main app (to dedup / link courses, to write ratings, to maintain
// public profile) and by the standalone /c/{id}.html detail page.

import { uuid } from './utils.js';

// ============================================================
// Supabase config (mirrors store.js — kept in sync via localStorage)
// ============================================================
const SB_URL_KEY = 'lt_supabase_url';
const SB_KEY_KEY = 'lt_supabase_anon_key';

function sbCfg() {
  return {
    url: (localStorage.getItem(SB_URL_KEY) || '').replace(/\/$/, ''),
    key: localStorage.getItem(SB_KEY_KEY) || '',
  };
}

function sbHeaders(extra = {}) {
  const { key } = sbCfg();
  return {
    apikey: key,
    Authorization: `Bearer ${key}`,
    'Content-Type': 'application/json',
    Accept: 'application/json',
    ...extra,
  };
}

async function sb(path, opts = {}) {
  const { url, key } = sbCfg();
  if (!url || !key) return null;
  try {
    const res = await fetch(`${url}/rest/v1${path}`, {
      ...opts,
      headers: { ...sbHeaders(opts.headersExtra || {}), ...(opts.headers || {}) },
    });
    if (!res.ok && res.status !== 204) {
      console.warn('[public]', res.status, path, await res.text().catch(() => ''));
      return null;
    }
    return res;
  } catch (e) {
    console.warn('[public] fetch failed', e);
    return null;
  }
}

// ============================================================
// URL canonicalization
// ============================================================
// Reduce different links pointing at the same video to a single key
// so that the public_courses table truly deduplicates.
// Strategy: prefer `{platform}://{external_id}`; fall back to a
// cleaned URL with tracking params stripped.
const TRACK_PARAMS = [
  'utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content',
  'spm_id_from', 'from_source', 'from', 'msource', 'share_source', 'share_from',
  'share_medium', 'plat_id', 'unique_k', 'session_id', 'buvid', 'is_story_h5',
  'mid', 'bbid', 'ts', 'tdsourcetag', 'noTitleBar', 'feature',
];

export function canonicalizeUrl(url, platform, externalId) {
  if (platform && externalId) {
    return `${platform}://${String(externalId).toLowerCase()}`;
  }
  if (!url) return '';
  try {
    const u = new URL(url);
    // Drop tracking params
    for (const p of TRACK_PARAMS) u.searchParams.delete(p);
    // Normalize host: lowercase + drop www
    u.hostname = u.hostname.toLowerCase().replace(/^www\./, '');
    // Drop trailing slash
    let s = u.toString().replace(/[?#]$/, '');
    if (s.endsWith('/')) s = s.slice(0, -1);
    return s.toLowerCase();
  } catch {
    return String(url).toLowerCase().trim();
  }
}

// ============================================================
// public_courses
// ============================================================
function publicCourseRow(meta) {
  return {
    url_canonical: canonicalizeUrl(meta.url, meta.platform, meta.external_id),
    platform: meta.platform || 'other',
    title: meta.title || '(未命名)',
    author: meta.author || null,
    cover_url: meta.cover_url || null,
    description: meta.description || null,
    duration_seconds: meta.duration_seconds || 0,
    episode_count: meta.episode_count || 1,
    category: meta.category || null,
    category_label: meta.category_label || null,
    tags: Array.isArray(meta.tags) && meta.tags.length ? meta.tags : null,
    institution: meta.institution || null,
    field: meta.field || null,
    teachers: Array.isArray(meta.teachers) && meta.teachers.length ? meta.teachers : null,
  };
}

/** Find an existing public course by canonical URL. */
export async function findPublicCourseByUrl(url, platform, externalId) {
  const canon = canonicalizeUrl(url, platform, externalId);
  if (!canon) return null;
  const res = await sb(
    `/public_courses?url_canonical=eq.${encodeURIComponent(canon)}&select=*&limit=1`
  );
  if (!res) return null;
  const arr = await res.json();
  return arr[0] || null;
}

/**
 * Find or create a public course from the given metadata.
 * Returns the public_courses row (with id) or null on failure.
 */
export async function findOrCreatePublicCourse(meta) {
  if (!meta || !meta.url) return null;
  const existing = await findPublicCourseByUrl(meta.url, meta.platform, meta.external_id);
  if (existing) return existing;

  const row = publicCourseRow(meta);
  if (!row.url_canonical) return null;

  // Try insert with on-conflict merge (race-safe)
  const res = await sb('/public_courses', {
    method: 'POST',
    headers: { Prefer: 'resolution=merge-duplicates,return=representation' },
    body: JSON.stringify(row),
  });
  if (!res) return null;
  const arr = await res.json().catch(() => null);
  if (arr && arr[0]) return arr[0];

  // Fall back to fetch by canonical (insert may have returned minimal)
  return await findPublicCourseByUrl(meta.url, meta.platform, meta.external_id);
}

/** Patch enriched metadata on a public course (institution, field, etc). */
export async function patchPublicCourse(publicCourseId, patch) {
  if (!publicCourseId) return null;
  const res = await sb(`/public_courses?id=eq.${publicCourseId}`, {
    method: 'PATCH',
    headers: { Prefer: 'return=representation' },
    body: JSON.stringify(patch),
  });
  if (!res) return null;
  const arr = await res.json().catch(() => null);
  return arr && arr[0];
}

/** Fetch a public course by id (used by /c/{id}.html). */
export async function getPublicCourse(id) {
  if (!id) return null;
  const res = await sb(`/public_courses?id=eq.${id}&select=*&limit=1`);
  if (!res) return null;
  const arr = await res.json();
  return arr[0] || null;
}

// ============================================================
// course_ratings
// ============================================================
/** List ratings for a public course (newest first). */
export async function listRatings(publicCourseId, { limit = 50 } = {}) {
  if (!publicCourseId) return [];
  const res = await sb(
    `/course_ratings?public_course_id=eq.${publicCourseId}&select=*&order=created_at.desc&limit=${limit}`
  );
  if (!res) return [];
  return res.json();
}

/** Get the current user's rating for a course (if any). */
export async function getMyRating(publicCourseId, userId) {
  if (!publicCourseId || !userId) return null;
  const res = await sb(
    `/course_ratings?public_course_id=eq.${publicCourseId}&user_id=eq.${encodeURIComponent(userId)}&select=*&limit=1`
  );
  if (!res) return null;
  const arr = await res.json();
  return arr[0] || null;
}

/** Upsert (insert or update) the user's rating for a course. */
export async function upsertRating({ publicCourseId, userId, rating, comment, isCompleted }) {
  if (!publicCourseId || !userId) return null;
  const body = {
    public_course_id: publicCourseId,
    user_id: userId,
    rating: rating ?? null,
    comment: comment || null,
    is_completed: !!isCompleted,
  };
  // Use upsert via Prefer resolution=merge-duplicates and the unique constraint
  const res = await sb('/course_ratings', {
    method: 'POST',
    headers: {
      Prefer: 'resolution=merge-duplicates,return=representation',
      // PostgREST needs to know which columns to use for conflict resolution
      // via the unique constraint name or the columns. We rely on the
      // (public_course_id, user_id) UNIQUE index.
    },
    body: JSON.stringify(body),
  });
  if (!res) return null;
  const arr = await res.json().catch(() => null);
  return arr && arr[0];
}

/** Delete the user's rating. */
export async function deleteRating(publicCourseId, userId) {
  if (!publicCourseId || !userId) return false;
  const res = await sb(
    `/course_ratings?public_course_id=eq.${publicCourseId}&user_id=eq.${encodeURIComponent(userId)}`,
    { method: 'DELETE' }
  );
  return !!res;
}

// ============================================================
// user_profiles
// ============================================================
/** Get a user profile by id. */
export async function getUserProfile(userId) {
  if (!userId) return null;
  const res = await sb(`/user_profiles?user_id=eq.${encodeURIComponent(userId)}&select=*&limit=1`);
  if (!res) return null;
  const arr = await res.json();
  return arr[0] || null;
}

/** Upsert the user's own profile. */
export async function upsertUserProfile({ userId, nickname, avatarUrl, bio, isPublic }) {
  if (!userId) return null;
  const body = {
    user_id: userId,
    nickname: nickname || null,
    avatar_url: avatarUrl || null,
    bio: bio || null,
    is_public: !!isPublic,
  };
  const res = await sb('/user_profiles', {
    method: 'POST',
    headers: { Prefer: 'resolution=merge-duplicates,return=representation' },
    body: JSON.stringify(body),
  });
  if (!res) return null;
  const arr = await res.json().catch(() => null);
  return arr && arr[0];
}

// ============================================================
// Helpers exposed for the static detail / profile pages
// ============================================================
/** Format a default anonymous nickname from a user_id. */
export function defaultNickname(userId) {
  if (!userId) return '学了吖用户';
  const short = String(userId).replace(/[^a-zA-Z0-9]/g, '').slice(-8) || 'anon';
  return `学了吖用户#${short}`;
}
