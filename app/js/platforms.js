// Platform detection + metadata fetching for course URLs.
// Tries to extract title / author / duration / cover / description
// from Bilibili, YouTube, Weibo, Xiaohongshu and generic web pages.
//
// Browsers cannot call most of these APIs directly because of CORS,
// so we route requests through a list of free public CORS proxies and
// fall back gracefully. The userscript companion bypasses this entirely
// by using GM_xmlhttpRequest from the original site.

const CORS_PROXIES = [
  // Each entry: function that takes a URL and returns the proxied URL.
  (u) => `https://corsproxy.io/?${encodeURIComponent(u)}`,
  (u) => `https://api.codetabs.com/v1/proxy?quest=${encodeURIComponent(u)}`,
  (u) => `https://cors.lol/?url=${encodeURIComponent(u)}`,
];

async function fetchViaProxy(url, opts = {}) {
  let lastErr;
  for (const wrap of CORS_PROXIES) {
    try {
      const res = await fetch(wrap(url), { ...opts, mode: 'cors' });
      if (res.ok) return res;
      lastErr = new Error(`Proxy ${wrap.name || ''} returned ${res.status}`);
    } catch (e) {
      lastErr = e;
    }
  }
  throw lastErr || new Error('All CORS proxies failed');
}

// ============================================================
// Bilibili
// ============================================================
const BILI_BV_RE = /BV([0-9A-Za-z]+)/;
const BILI_AV_RE = /av(\d+)/i;

function parseBilibili(url) {
  const m = url.match(BILI_BV_RE);
  if (m) return { platform: 'bilibili', external_id: 'BV' + m[1] };
  const m2 = url.match(BILI_AV_RE);
  if (m2) return { platform: 'bilibili', external_id: 'av' + m2[1] };
  return null;
}

async function fetchBilibiliMeta(externalId) {
  let apiUrl;
  if (externalId.startsWith('BV')) {
    apiUrl = `https://api.bilibili.com/x/web-interface/view?bvid=${externalId}`;
  } else if (externalId.startsWith('av')) {
    apiUrl = `https://api.bilibili.com/x/web-interface/view?aid=${externalId.slice(2)}`;
  } else {
    return null;
  }
  const res = await fetchViaProxy(apiUrl);
  const json = await res.json();
  if (json.code !== 0 || !json.data) {
    throw new Error('Bilibili API error: ' + (json.message || 'unknown'));
  }
  const d = json.data;
  return {
    title: d.title,
    author: d.owner?.name || '',
    cover_url: (d.pic || '').replace(/^http:/, 'https:'),
    description: d.desc || '',
    duration_seconds: d.duration || 0,
    episode_count: Array.isArray(d.pages) ? d.pages.length : 1,
  };
}

// ============================================================
// YouTube
// ============================================================
const YT_HOSTS = ['youtube.com', 'youtu.be', 'm.youtube.com'];

function parseYouTube(url) {
  try {
    const u = new URL(url);
    const host = u.hostname.replace(/^www\./, '');
    if (!YT_HOSTS.includes(host)) return null;
    if (host === 'youtu.be') {
      return { platform: 'youtube', external_id: u.pathname.replace(/^\//, '').split('/')[0] };
    }
    const v = u.searchParams.get('v');
    if (v) return { platform: 'youtube', external_id: v };
    // Playlist
    const list = u.searchParams.get('list');
    if (list) return { platform: 'youtube', external_id: 'list:' + list };
    return { platform: 'youtube', external_id: '' };
  } catch {
    return null;
  }
}

async function fetchYouTubeMeta(url) {
  // oEmbed gives title + author + thumbnail; duration is NOT included.
  const oembed = `https://www.youtube.com/oembed?url=${encodeURIComponent(url)}&format=json`;
  try {
    const res = await fetch(oembed);
    if (res.ok) {
      const j = await res.json();
      return {
        title: j.title || '',
        author: j.author_name || '',
        cover_url: j.thumbnail_url || '',
        description: '',
        duration_seconds: 0,
      };
    }
  } catch {}
  // Fallback via proxy
  try {
    const res2 = await fetchViaProxy(oembed);
    const j = await res2.json();
    return {
      title: j.title || '',
      author: j.author_name || '',
      cover_url: j.thumbnail_url || '',
      description: '',
      duration_seconds: 0,
    };
  } catch (e) {
    return null;
  }
}

// ============================================================
// Weibo
// ============================================================
function parseWeibo(url) {
  try {
    const u = new URL(url);
    if (!u.hostname.includes('weibo.com') && !u.hostname.includes('weibo.cn')) return null;
    // Try to grab the trailing ID
    const m = u.pathname.match(/\/([A-Za-z0-9]+)$/);
    return { platform: 'weibo', external_id: m ? m[1] : '' };
  } catch {
    return null;
  }
}

// ============================================================
// Xiaohongshu
// ============================================================
function parseXhs(url) {
  try {
    const u = new URL(url);
    if (!u.hostname.includes('xiaohongshu.com') && !u.hostname.includes('xhslink.com')) return null;
    const m = u.pathname.match(/\/(?:explore|discovery\/item)\/([A-Za-z0-9]+)/);
    return { platform: 'xiaohongshu', external_id: m ? m[1] : '' };
  } catch {
    return null;
  }
}

// ============================================================
// Generic page fallback (Open Graph)
// ============================================================
async function fetchOpenGraph(url) {
  try {
    const res = await fetchViaProxy(url);
    const html = await res.text();
    const get = (prop) => {
      const r = new RegExp(
        `<meta[^>]+(?:property|name)=["']${prop}["'][^>]*content=["']([^"']+)["']`,
        'i'
      );
      const m = html.match(r);
      return m ? m[1] : '';
    };
    const get2 = (prop) => {
      const r = new RegExp(
        `<meta[^>]+content=["']([^"']+)["'][^>]+(?:property|name)=["']${prop}["']`,
        'i'
      );
      const m = html.match(r);
      return m ? m[1] : '';
    };
    const pick = (...props) => {
      for (const p of props) {
        const v = get(p) || get2(p);
        if (v) return v;
      }
      return '';
    };
    return {
      title:
        pick('og:title', 'twitter:title') ||
        (html.match(/<title[^>]*>([^<]+)<\/title>/i)?.[1] || '').trim(),
      author: pick('og:site_name', 'author'),
      cover_url: pick('og:image', 'twitter:image'),
      description: pick('og:description', 'description', 'twitter:description'),
      duration_seconds: 0,
    };
  } catch {
    return null;
  }
}

// ============================================================
// Public API
// ============================================================
export function detectPlatform(url) {
  return (
    parseBilibili(url) ||
    parseYouTube(url) ||
    parseWeibo(url) ||
    parseXhs(url) ||
    { platform: 'other', external_id: '' }
  );
}

export async function fetchMeta(url) {
  const det = detectPlatform(url);
  let meta = null;
  try {
    if (det.platform === 'bilibili' && det.external_id) {
      meta = await fetchBilibiliMeta(det.external_id);
    } else if (det.platform === 'youtube' && det.external_id && !det.external_id.startsWith('list:')) {
      meta = await fetchYouTubeMeta(url);
    } else {
      meta = await fetchOpenGraph(url);
    }
  } catch (e) {
    console.warn('[platforms] meta fetch failed:', e);
  }
  if (!meta) meta = { title: '', author: '', cover_url: '', description: '', duration_seconds: 0 };
  return {
    ...det,
    url,
    ...meta,
  };
}

export const PLATFORM_LABELS = {
  bilibili: 'B站',
  youtube: 'YouTube',
  weibo: '微博',
  xiaohongshu: '小红书',
  other: '其他',
};

export const PLATFORM_COLORS = {
  bilibili: '#fb7299',
  youtube: '#ff0000',
  weibo: '#e6162d',
  xiaohongshu: '#ff2442',
  other: '#888888',
};
