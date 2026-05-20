# 部署到 GitHub Pages（一行版费用：$0）

## 架构

```
┌───────────────┐       ┌──────────────┐       ┌──────────────┐
│   浏览器 PWA   │ ◄──► │ GitHub Pages │       │   Supabase   │
│  (任何设备)    │       │  (静态托管)   │ ◄──► │   (数据库)   │
└───────┬───────┘       └──────────────┘       └──────┬───────┘
        │                                              │
        │   油猴脚本（B站/油管页面）── REST ──────────►│
        └──────────────────────────────────────────────┘
```

费用：
- GitHub Pages：免费（公开仓库）
- Supabase：免费层 500MB 数据库，对个人完全够用
- Gemini API：免费层每分钟 15 次（足够个人用）

---

## Step 1 — 准备 Supabase 项目

如果你已经有 Supabase 项目（比如 fitness-trainer 在用的），可以**直接复用**——表名不冲突。

否则：
1. 注册 [supabase.com](https://supabase.com)
2. New Project，区域选 **Southeast Asia (Singapore)**（离国内最近）
3. 记下：
   - Project URL：`https://xxxxx.supabase.co`
   - `anon` `public` API key（Project Settings → API → 复制 `anon` 那一栏）

### 建表

打开项目的 **SQL Editor**，粘贴 [`supabase-schema.sql`](./supabase-schema.sql) 的全部内容并 Run。

可以验证：Table Editor 里出现了 `courses` 和 `study_sessions` 两个表。

---

## Step 2 — 推到 GitHub

```bash
cd f:\BaiduSyncdisk\个人开发\learning-tracker
git init
git add .
git commit -m "init: learning tracker"

# 在 https://github.com/new 建一个仓库，叫 learning-tracker
git remote add origin git@github.com:YOUR-USERNAME/learning-tracker.git
git branch -M main
git push -u origin main
```

---

## Step 3 — 开启 GitHub Pages

仓库页面 → **Settings** → **Pages**：
- Source：**Deploy from a branch**
- Branch：`main` / `/ (root)`
- Save

等 1-2 分钟，会显示 `https://YOUR-USERNAME.github.io/learning-tracker/`。

---

## Step 4 — 首次配置

打开 `https://YOUR-USERNAME.github.io/learning-tracker/`，会自动跳到 `app/index.html`。

点右上角 **⚙️ 设置**，填：
- **Supabase URL**：`https://xxxxx.supabase.co`
- **Supabase anon key**：第一步抄的那个 `eyJhbGciOi…`
- **Gemini API key**：[去 Google AI Studio 拿](https://aistudio.google.com/apikey)，可选
- **Device ID**：默认 `user_default`，多个人用就改一下

保存 → 自动同步云端 → 立刻可以用。

---

## Step 5 — 油猴脚本（可选，强烈推荐）

油猴脚本能解决两个痛点：
1. **B站元数据 CORS 问题**：网页端用免费代理抓 B站 API 有时失败，油猴脚本在 B站页面本身跑，100% 拿得到数据
2. **一键标记进度**：在 B站/油管视频页右下角有一个 📚 浮动按钮，点开就能看到「添加到追踪」「记录进度」

### 安装

1. Chrome 装 [Tampermonkey](https://www.tampermonkey.net/)
2. 打开 `userscript/learning-tracker.user.js`（或 `https://YOUR-USERNAME.github.io/learning-tracker/userscript/learning-tracker.user.js`），Tampermonkey 会自动识别并问你要不要安装
3. 安装后，点 Tampermonkey 图标 → **⚙️ 配置 Learning Tracker**，填同样的 Supabase URL/key/Device ID

之后在 B站/油管视频页面就会有 📚 按钮，点一下就能添加/同步进度。

---

## 常见问题

### Q: B站抓不到元数据？

**原因**：B站 API 有 CORS 限制，网页端走的是免费 CORS 代理，有时不稳定。

**对策**：
1. 推荐：装油猴脚本，在 B站页面直接抓（100% 成功）
2. 备用：手动填标题/时长（添加对话框里所有字段都可编辑）
3. 进阶：自建 Cloudflare Worker 做代理（免费 100k 请求/天）

### Q: 我想用同一个 Supabase 跑多个项目（比如 fitness-trainer + learning-tracker）

完全可以。两个项目的表名不冲突，只是共用 anon key。

### Q: 数据会丢吗？

localStorage 是本地浏览器存的，清缓存就没了。但只要 Supabase 配了，所有变更都会同步到云端，换浏览器或者清缓存后打开网址自动恢复。

设置里还有「导出全部数据」可以下载 JSON 备份。

### Q: Gemini key 是必须的吗？

不是。没配 Gemini key，添加课程时分类一栏会空着，你可以手填。配了就自动分类（按 18 个内置领域 + 自定义）。

---

## 进阶：自定义

### 添加新平台

修改 `app/js/platforms.js`：
1. 在 `detectPlatform` 加一个解析函数
2. 在 `PLATFORM_LABELS` / `PLATFORM_COLORS` 加显示名/颜色

### 修改默认分类

修改 `app/js/ai.js` 的 `DEFAULT_CATEGORIES` 数组。

### 修改主题色

修改 `app/style.css` 顶部的 `:root` CSS 变量。
