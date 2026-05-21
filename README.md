# 学了吖 · Xueleia

> 散落的网课，一统的学习

一个专门给「散落在 B站 / 油管 / 微博 / 小红书 等平台的碎片化网课」做的个人学习管理工具 + 公开课程库 + 分享打卡传播器。**对标"饿了么"的命名玩法，"学了吖" = 「学了呀」的口语化变形。**

仓库前身是 `网课追踪 / Learning Tracker`，已升级为社区半开放形态。完整方案见 [`docs/PLAN-xueleia.md`](docs/PLAN-xueleia.md)。

不是 Coursera 那种系统课程平台，而是当你在不同平台收藏了三维动画教程、调色教程、写作课、剪辑课、摄影课……需要一个统一的地方：
- **收集**：粘贴链接 → 自动抓取标题/UP主/时长/封面/简介
- **分类**：AI（Gemini）自动判定学习领域并打标签
- **追进度**：手动更新 + 油猴脚本一键同步当前播放进度
- **看全局**：今日学习时长、累计时长、领域分布饼图、最近 7 天柱状图

## 截图

```
┌─────────────────────────────────────────────────────────────────┐
│ 学! 学了吖                                     [⟳] [⚙] [+ 添加] │
├─────────────────────────────────────────────────────────────────┤
│ ┌──────┐ ┌──────┐ ┌──────┐ ┌──────┐                              │
│ │ 今日 │ │ 累计 │ │学习中│ │ 待看 │                              │
│ │  2h  │ │ 47h  │ │  6   │ │  12  │                              │
│ └──────┘ └──────┘ └──────┘ └──────┘                              │
│                                                                  │
│ ┌─ 最近 7 天 ─────────────────┐ ┌─ 领域分布 ────────────┐        │
│ │ ▆ ▂ ▆ █ ▃ █ ▆               │ │  ╭──╮  三维动画 12h  │        │
│ └─────────────────────────────┘ │  │ ◯│  调色      8h  │        │
│                                  │  ╰──╯  剪辑      6h  │        │
│                                  └─────────────────────┘        │
│                                                                  │
│ [全部] [学习中] [待看] [完成]    🔍 搜索       [三维] [调色]...  │
│                                                                  │
│ ┌─────────┐ ┌─────────┐ ┌─────────┐ ┌─────────┐                  │
│ │  课程1  │ │  课程2  │ │  课程3  │ │  课程4  │                  │
│ │ ▓▓▓▓░░  │ │ ▓░░░░░  │ │ ░░░░░░  │ │ ▓▓▓▓▓▓  │                  │
│ └─────────┘ └─────────┘ └─────────┘ └─────────┘                  │
└─────────────────────────────────────────────────────────────────┘
```

## 技术栈

- 纯静态前端：HTML + CSS + ES Module（不引框架）
- 数据库：Supabase（REST API 直连）
- 本地缓存：localStorage（每个设备一份，云端同步合并）
- AI 分类：Gemini 2.0 Flash
- 部署：GitHub Pages（免费，推一下就上线）
- 油猴脚本：在 B站/油管页面注入面板，跨域上报播放进度

## 目录结构

```
learning-tracker/
├── index.html              # GitHub Pages 入口（重定向到 app/）
├── app/
│   ├── index.html
│   ├── style.css
│   ├── manifest.json
│   ├── icons/
│   └── js/
│       ├── app.js          # 主逻辑：渲染 / 路由 / 事件
│       ├── store.js        # Supabase REST + localStorage 双写
│       ├── platforms.js    # B站/油管/微博/小红书 链接解析
│       ├── ai.js           # Gemini 自动分类
│       └── utils.js
├── userscript/
│   └── learning-tracker.user.js   # 油猴脚本（B站/油管 进度同步）
├── docs/
│   ├── supabase-schema.sql        # 建表 SQL
│   └── DEPLOY.md                  # 部署详细文档
├── serve.py                # 本地开发服务器
└── README.md
```

## 快速开始（本地）

```bash
cd learning-tracker
py serve.py
# 浏览器自动打开 http://localhost:8767/app/index.html
```

第一次访问会提示在「设置」里填：
- Supabase URL + anon key（建表 SQL 见 `docs/supabase-schema.sql`）
- Gemini API key（可选，留空就手动分类）

## 部署到 GitHub Pages

详见 [`docs/DEPLOY.md`](docs/DEPLOY.md)。一行版：

```bash
git init && git add . && git commit -m "init"
git remote add origin git@github.com:YOUR/learning-tracker.git
git push -u origin main
# 然后 GitHub 仓库 → Settings → Pages → Source: main / root
```

## 已支持的平台

| 平台 | 链接解析 | 自动抓取元数据 | 油猴进度同步 |
|------|---------|----------------|--------------|
| B站  | ✅ BV/av | ✅ 标题/UP主/时长/封面/简介 | ✅ |
| 油管 | ✅      | ⚠️ 仅标题/作者/封面（无时长）| ✅ |
| 微博 | ✅      | ⚠️ 仅 Open Graph              | ❌ |
| 小红书 | ✅    | ⚠️ 仅 Open Graph              | ❌ |
| 其他 | ✅      | ⚠️ Open Graph 抓取            | ❌ |

抓不到的字段可以在添加对话框里手动填。

## 隐私

- 所有数据存在你自己的 Supabase 项目里
- anon key 暴露在前端是设计如此（Supabase 的设计：anon key 配合 RLS 是安全的；本项目个人使用，RLS 设为 `allow_all`）
- Gemini key 存浏览器 localStorage，仅你自己用
- 没有任何第三方分析、追踪

## 路线图

仓库正在演进为：**网页版 + 微信小程序 双端**，但**主体验在小程序**。

### 小程序版（进行中，主要发力点）
- 技术栈：**uni-app (Vue 3)**，编译目标主端是微信小程序
- 完整阶段化方案见 [`docs/PLAN-mp.md`](docs/PLAN-mp.md)（约 8-10 周）
- 代码在 `mp/` 目录（尚未初始化，MP-W1 进行中）

### 网页版（冻结）
- `app/` 主应用：W1 阶段完成（改名为「学了吖」+ 公共课程库 + 关联机制），**之后不再迭代**
- `c/index.html` 公开课程详情页：**继续维护**，作为小程序分享出去后的"非微信场景"兜底页
- 原网页版计划见 [`docs/PLAN-xueleia.md`](docs/PLAN-xueleia.md)（W2-W6 大部分迁移到小程序）

### Supabase 后端（复用）
- `docs/supabase-schema-v2.sql` 三张共享表（public_courses / course_ratings / user_profiles）小程序版直接复用
- `device_id` 字段在小程序里含义升级为 `openid`

## License

个人项目，随意 fork。
