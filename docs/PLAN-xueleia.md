# 学了吖 · 升级计划

> 把 `learning-tracker`（网课追踪）从纯个人工具升级为：**个人学习管理 + 公共课程库 + 分享打卡传播器**。
> 对标"饿了么"的命名玩法，"学了吖"=「学了呀」的口语化变形。
>
> 状态：B 方案（公共课程库 + 半社区化），分阶段实施。

---

## 一、产品定位

- **现在**：网课追踪 = 个人工具（每个用户私有 Supabase + 单设备主导）
- **升级后**：学了吖 = 个人学习管理 + 公共课程库（公开评分评语）+ 分享打卡传播器
- **类比**：碎片网课版「小豆瓣 + 百词斩打卡」

### 核心循环

```
收集课程 → 学习记录进度 → 学完打分写评语 → 生成打卡卡片
   ↑                                              ↓
   ←  其他用户扫二维码到课程详情页，被种草来学  ←
```

---

## 二、数据架构

现状只有 `courses`（私有）+ `study_sessions`（私有）。升级后引入**两层结构**。

### 共享层（任何人可读/可写）

```sql
-- 公共课程库（去重，所有人共享）
public_courses (
  id UUID PK,
  url_canonical TEXT UNIQUE,          -- 规范化后的链接，去重 key
  platform, title, author, cover_url, description,
  duration_seconds, episode_count,
  category, category_label, tags TEXT[],

  -- 由 AI/抓取补全的元信息
  institution TEXT,                    -- 院校/机构（如"中国传媒大学"/"混沌大学"）
  field TEXT,                          -- 领域大类
  teachers TEXT[],                     -- 老师列表

  -- 聚合指标（由 trigger / 定时任务维护）
  learner_count INT DEFAULT 0,
  completed_count INT DEFAULT 0,
  rating_avg NUMERIC(3,2),
  rating_count INT DEFAULT 0,

  created_at, updated_at
)

-- 评分评语（多人可写，所有人可读）
course_ratings (
  id UUID PK,
  public_course_id UUID FK,
  user_id TEXT NOT NULL,
  rating INT,                          -- 1-5 星
  comment TEXT,
  is_completed BOOLEAN,
  created_at,
  UNIQUE(public_course_id, user_id)
)

-- 用户公开档案（可选，用户编辑后才公开）
user_profiles (
  user_id TEXT PK,                     -- 由 device_id 演化而来
  nickname TEXT,
  avatar_url TEXT,
  bio TEXT,
  is_public BOOLEAN DEFAULT false,
  created_at
)
```

### 私有层（每个用户自己的学习记录）

```sql
ALTER TABLE courses
  ADD COLUMN public_course_id UUID REFERENCES public_courses(id);

-- study_sessions 表结构不变
```

### 关键设计点

- `public_course_id` 是**可选外键**：用户加课时如果在公共库找到同 URL 课程就关联；找不到则**默认入库**（写入新的 public_course）
- `user_id` **不引入正式登录系统**，从 `device_id` 演化：用户在「个人主页」里填昵称 → `device_id` 提升为 `user_id`
- 评分写在 `course_ratings`，**评语不会污染私有数据**

---

## 三、URL 路由设计

GitHub Pages 静态站点 → **混合策略**：核心展示页面用独立 HTML（SEO + 微信内打开预览友好），交互逻辑用 hash 路由。

| URL | 谁能看 | 内容 | 实现 |
|-----|-------|------|------|
| `/app/` | 自己 | 主应用（现有界面） | 现有 |
| `/c/{public_course_id}.html` | 所有人 | **课程公开详情页**（二维码目标） | 独立静态 HTML，JS 异步拉数据 |
| `/u/{user_short}.html` | 所有人 | 用户公开主页（学习足迹） | 独立静态 HTML |
| `/share/` | 所有人 | 分享卡片生成器（H5） | 独立 HTML |

---

## 四、分享卡片设计（三种）

### A. 月历卡（仿记艺 art-memory.com）

- **触发**：手动 / 月底推送
- **样式**：深色背景 + 7×N 网格 + 当天学过的课程封面缩略
- **数据**：本月所有有 study_session 的日期 + 当天主要课程
- **底部**：本月统计（X 小时 / Y 门课 / Z 个领域）+ 二维码 → 用户主页

### B. 结业卡

- **触发**：状态变为 `done` 时弹出「要分享吗？」
- **样式**：大封面 + 课程名 + 老师/院校 + 总时长 + 我打的分（5 星）+ 我的评语摘要
- **底部**：二维码 → 课程详情页

### C. 里程碑卡

- **触发**：连续打卡 N 天 / 累计 N 小时 / 第 N 门完成
- **样式**：数据可视化 + 勋章 + 鼓励文案
- **底部**：二维码 → 用户主页

### 技术实现

```
HTML/CSS 写卡片 DOM (固定尺寸 750x1334 等)
  → html2canvas 截图 → blob 下载
辅助：qrcode-generator（生成二维码 SVG，避开依赖外部 API）
```

---

## 五、分享渠道适配

| 渠道 | 移动端 | PC 端 |
|------|-------|-------|
| 微信好友 | 长按图保存 → 打开微信发送（引导浮层） | 显示二维码扫码 |
| 朋友圈 | 同上 | 提示扫码到手机 |
| 微博 | `service.weibo.com/share/share.php` 直跳 | 同左 |
| 小红书 | 保存图 + 自动复制文案 → 提示去 App 粘贴 | 同左 |
| 下载图片 | 直接下载 PNG | 同左 |

**主按钮"保存图片"**，下面 4 个小图标都是"复制文案 + 保存图片 + 弹引导浮层"。

⚠️ **重要**：iOS 和安卓**都没法直接调起微信分享面板**（微信封了 schema 唤起），行业惯例是引导用户手动操作。

---

## 六、改名清单

| 位置 | 现在 | 改后 |
|------|------|------|
| README 标题 | 网课追踪 · Learning Tracker | 学了吖 · Xueleia |
| `index.html` title | 网课追踪 · Learning Tracker | 学了吖 |
| brand-mark | `L/T` | `学!` |
| manifest.json name | 网课追踪 Learning Tracker | 学了吖 |
| manifest.json short_name | L/T | 学了吖 |
| Slogan | (无) | 散落的网课，一统的学习 |
| 仓库名 | learning-tracker | **保留**（避免破坏现有 URL/克隆） |
| 颜色调性 | 极简黑白 | 保留主调，加暖色作"打卡完成"强调色 |

---

## 七、分阶段实施计划

| 周次 | 工作内容 | 交付物 |
|-----|---------|-------|
| **W1** | 改名 + Supabase 加新表 + 公共课程库写入逻辑 + 课程详情页静态路由 | 改完名能跑、`/c/{id}.html` 能打开 |
| **W2** | 评分评语模块（打分 + 写评语 UI）+ 详情页展示评分聚合 | 用户能给学完的课打分 |
| **W3** | 月历卡（仿记艺）+ html2canvas 接入 + 下载图片 + 二维码生成 | 月底能出一张能晒的图 |
| **W4** | 结业卡 + 里程碑卡 + 分享渠道按钮（微博直跳 + 其他引导） | 三种卡都能用 |
| **W5** | 用户公开主页 `/u/{user_short}.html` + 头像昵称编辑 | 二维码扫进去能看「我学了什么」 |
| **W6** | 数据补全（AI 推院校/老师）+ 移动端体验优化 + 部署上线 | MVP 完整版 |

---

## 八、已拍板的细节

1. **公共课程库 vs 个人私有**：用户加课时**默认入库**（不带评语），评语单独发到 `course_ratings`
2. **昵称冲突**：URL 用 `user_id` 短码（前 8 位），昵称只用于显示，避免抢注
3. **谁来抓"院校/老师"信息**：B 站/油管 不一定有结构化字段 → 用 Gemini 从描述里推断 + 用户可手动改
4. **匿名评分**：评分挂 `user_id` 但展示昵称（默认昵称 `学了吖用户#{8位短码}`），用户在设置里能改

---

## 九、风险与未决

- **CORS 抓取**：现在依赖公共 CORS 代理，可能不稳。长期可能要部署自己的代理
- **数据膨胀**：所有人共用一个 Supabase（你的）→ 免费额度 500MB，公共课程库 + 评论加起来要监控
- **公共库滥用**：anon key 可写 → 需要简单的 spam 防护（评论长度限制 / 频率限制 / 后期可加 captcha）
- **隐私**：默认 `user_profiles.is_public = false`，用户主动开放才出现在 `/u/` 路由

---

## 附录：相关参考

- 记艺月历页：https://art-memory.com/pc/monthly （UI 借鉴）
- 百词斩打卡：分享卡片传播玩法
- 小豆瓣：评分评语 + 公共条目库的数据模型
