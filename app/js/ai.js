// Gemini-powered auto-categorization for incoming courses.
// The user pastes their Gemini API key once into localStorage and we use it
// directly from the browser. Personal-use only, so key exposure is acceptable.

const GEMINI_KEY = 'lt_gemini_key';
const GEMINI_MODEL = 'gemini-2.0-flash';
const GEMINI_URL = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent`;

// Canonical category buckets — AI is asked to use one of these labels when
// possible. New labels are allowed to grow naturally if the content doesn't
// fit anywhere existing.
export const DEFAULT_CATEGORIES = [
  { id: '3d-animation', label: '三维动画' },
  { id: '3d-rigging',   label: '三维绑定' },
  { id: '3d-modeling',  label: '三维建模' },
  { id: '3d-rendering', label: '三维渲染' },
  { id: 'post-vfx',     label: '后期/特效' },
  { id: 'color',        label: '调色' },
  { id: 'cinematography', label: '摄影/镜头' },
  { id: 'editing',      label: '剪辑' },
  { id: 'scriptwriting', label: '编剧/分镜' },
  { id: 'writing',      label: '写作/小说' },
  { id: 'design',       label: '设计/UI' },
  { id: 'aigc',         label: 'AI/AIGC' },
  { id: 'coding',       label: '编程' },
  { id: 'business',     label: '商业/营销' },
  { id: 'fitness',      label: '健身/养生' },
  { id: 'language',     label: '语言学习' },
  { id: 'finance',      label: '理财/投资' },
  { id: 'other',        label: '其他' },
];

const LABEL_TO_ID = Object.fromEntries(DEFAULT_CATEGORIES.map(c => [c.label, c.id]));

export function getCategoryById(id) {
  return DEFAULT_CATEGORIES.find(c => c.id === id) || { id, label: id };
}

export function getCategoryByLabel(label) {
  const id = LABEL_TO_ID[label];
  if (id) return { id, label };
  return null;
}

export function getApiKey() {
  return localStorage.getItem(GEMINI_KEY) || '';
}

export function setApiKey(key) {
  localStorage.setItem(GEMINI_KEY, (key || '').trim());
}

export function hasApiKey() {
  return !!getApiKey();
}

function buildPrompt({ title, author, description, platform }) {
  const cats = DEFAULT_CATEGORIES.map(c => `- ${c.label}`).join('\n');
  return `你是一个网课内容分类助手。下面是用户收藏的一个视频教程的元数据，请判断它属于哪个学习领域，并给它打 1-3 个细分标签。

【视频信息】
平台: ${platform || '未知'}
标题: ${title || ''}
作者/UP主: ${author || ''}
简介: ${(description || '').slice(0, 500)}

【可用主分类】（请优先从中选一个；如果都不合适，再自定义一个简短的中文分类名）
${cats}

请严格返回 JSON，不要任何解释，不要 markdown 代码块包裹：
{"category_label":"主分类的中文名","tags":["细分标签1","细分标签2"],"summary":"一句话内容概括(20字内)"}`;
}

function extractJson(text) {
  if (!text) return null;
  // Strip markdown code fences if Gemini added them
  const cleaned = text
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```\s*$/i, '')
    .trim();
  try {
    return JSON.parse(cleaned);
  } catch {}
  // Try to find a JSON object inside
  const m = cleaned.match(/\{[\s\S]*\}/);
  if (m) {
    try { return JSON.parse(m[0]); } catch {}
  }
  return null;
}

export async function classifyCourse(meta) {
  const key = getApiKey();
  if (!key) return null;
  if (!meta.title && !meta.description) return null;

  const body = {
    contents: [{ parts: [{ text: buildPrompt(meta) }] }],
    generationConfig: {
      temperature: 0.2,
      maxOutputTokens: 200,
      responseMimeType: 'application/json',
    },
  };

  try {
    const res = await fetch(`${GEMINI_URL}?key=${encodeURIComponent(key)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    if (!res.ok) {
      const t = await res.text();
      console.warn('[ai] Gemini error', res.status, t);
      return null;
    }
    const j = await res.json();
    const text = j.candidates?.[0]?.content?.parts?.[0]?.text || '';
    const parsed = extractJson(text);
    if (!parsed) return null;

    const label = parsed.category_label || '其他';
    const existing = getCategoryByLabel(label);
    const id = existing ? existing.id : `custom-${label}`;
    return {
      category: id,
      category_label: label,
      tags: Array.isArray(parsed.tags) ? parsed.tags.filter(Boolean).slice(0, 5) : [],
      summary: (parsed.summary || '').toString().slice(0, 60),
    };
  } catch (e) {
    console.warn('[ai] classify failed:', e);
    return null;
  }
}
