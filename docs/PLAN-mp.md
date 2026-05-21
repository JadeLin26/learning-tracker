# 学了吖 小程序版 · 开发计划（PLAN-mp）

> 学了吖的主体验从网页版迁移到**微信小程序**。
> 现有网页版（`app/`）冻结现状，不删不迭代，只保留 `c/?id=xxx` 详情页作为"被分享的目标页"。
> 技术栈：**uni-app (Vue 3)**，编译目标主端是微信小程序，保留多端能力。

---

## 一、为什么做小程序

| 痛点（网页版） | 小程序方案 |
|--------------|-----------|
| 二维码扫到网页会跳浏览器，体验割裂 | 微信扫小程序码直接进小程序，不跳浏览器 |
| 分享到微信好友/朋友圈是个 URL，像广告 | 分享卡片：封面 + 标题 + 跳转，原生体验 |
| html2canvas 在不同手机上字体不一致、绘制慢 | wx.createCanvasContext / Skyline canvas 一致稳定 |
| 没有用户体系，每个人都要自己配 Supabase | 小程序 `wx.login → openid` 直接当用户 id |
| 抓 B 站/油管要 CORS 代理，公共代理不稳 | 小程序后台合法域名 + 自建 Edge Function 代理 |

## 二、产品定位（不变）

- **学了吖** = 散落在 B 站/油管/微博/小红书 的网课，统一管理 + 评分评语 + 打卡分享
- **目标用户**：自学党、内容工作者、设计/动画/编剧/调色等创意领域
- **核心循环**：加课 → 学 → 记进度 → 写评语 → 生成卡片 → 朋友扫码进小程序看 → 被种草加入自己的清单

## 三、技术栈

- **uni-app** (Vue 3 + Vite)，主端是微信小程序
- **状态管理**：Pinia（轻量，比 Vuex 简单）
- **UI**：自己写 + 少量 uni-ui（form/datepicker 等组件复用）
- **后端**：复用现有 Supabase（`public_courses` / `course_ratings` / `user_profiles` 三张表）
- **后端代理**：Supabase Edge Functions（写 Deno）做 B 站/油管 抓取、Gemini 分类
- **图片生成**：wx canvas 2d（不用旧版 wx.createCanvasContext）

## 四、仓库结构

继续放在 `learning-tracker/` 仓库下，加 `mp/` 子目录：

```
learning-tracker/
├── app/                  # 网页版（冻结）
├── c/                    # 网页详情页（分享目标，继续维护）
├── docs/
│   ├── PLAN-xueleia.md   # 网页版计划（已部分完成 W1）
│   ├── PLAN-mp.md        # 本文档：小程序计划
│   └── supabase-schema-v2.sql
├── mp/                   # ★ 新增：uni-app 项目根
│   ├── pages/
│   │   ├── home/         # 首页（课程列表 + 统计）
│   │   ├── detail/       # 课程详情
│   │   ├── add/          # 加课
│   │   ├── share/        # 分享卡片生成
│   │   ├── profile/      # 我的（用户主页/设置）
│   │   ├── course-public/# 公开课程页（其他用户分享给你时打开的）
│   │   └── user-public/  # 公开用户主页
│   ├── components/       # 复用组件（CourseCard / StarRating / Calendar 等）
│   ├── store/            # Pinia store
│   ├── utils/            # api / supabase / platforms / canvas / share
│   ├── static/           # 静态资源
│   ├── App.vue
│   ├── main.js
│   ├── manifest.json     # uni-app 配置
│   ├── pages.json        # 页面路由
│   └── uni.scss
├── functions/            # ★ 新增：Supabase Edge Functions
│   ├── fetch-bilibili/
│   ├── fetch-youtube/
│   ├── fetch-meta/       # 通用 Open Graph 抓取
│   └── classify-course/  # 代理 Gemini
└── README.md
```

## 五、页面结构与路由

| 页面 | 路径 | 内容 |
|------|------|------|
| 首页 | `/pages/home/index` | 4 个 stat 卡片 + 课程列表 + 筛选 |
| 加课 | `/pages/add/index` | 粘贴 URL → 抓取元数据 → 保存 |
| 课程详情 | `/pages/detail/index?id=xxx` | 课程信息 + 我的进度 + 评分评语 |
| 公开课程 | `/pages/course-public/index?id=xxx` | 别人分享给你的：课程信息 + 评分聚合 |
| 分享生成 | `/pages/share/index?type=xxx&...` | 月历卡 / 结业卡 / 里程碑卡 |
| 用户主页 | `/pages/profile/index` | 我的学习数据 + 设置 |
| 别人主页 | `/pages/user-public/index?uid=xxx` | 别人的学习足迹（is_public=true 时） |

**深链 / 二维码方案**：
- 小程序码：`pages/course-public/index?id=xxx` 或 `pages/user-public/index?uid=xxx`
- 朋友圈/聊天分享：分享小程序卡片，path 同上
- 网页版的 `/c/?id=xxx` 仍保留，作为"非微信场景"的兜底

## 六、数据层

**完全复用现有 Supabase**：
- `courses` / `study_sessions`（私有数据，原 device_id 升级为 openid）
- `public_courses` / `course_ratings` / `user_profiles`（公共数据，schema v2 已就绪）

**变化点**：
- `device_id` 列含义升级为 `user_id`（小程序里就是 `openid`，wx.login 拿到）
- 现有数据迁移：网页版用户的 `device_id='user_default'` 数据继续存在，与小程序数据并存
- 写数据用 Supabase 的 REST anon key（小程序后台白名单配 `*.supabase.co`）

## 七、必须搞的微信合规事项

| 事项 | 说明 |
|------|------|
| 小程序后台 → 开发管理 → 服务器域名 → request 合法域名 | 配 Supabase URL + 你的 Edge Functions 域名 |
| 小程序类目 | 选「教育 - 在线教育」或「工具」 |
| 隐私协议 | 必须有，要写清楚收集哪些数据（openid、设备信息等） |
| 用户协议 | 必须有 |
| 内容审核 | UGC（评语）要做关键词过滤（用微信安全 API：security.msgSecCheck） |
| 备案 | 个人主体小程序需要 ICP 备案（2024 年起新政策），如果只用 Supabase 不挂自己服务器或许可绕过，需查证 |
| 名称 | 「学了吖」如果重名要改，提前在 MP 后台搜索 |
| 图标 | 144×144 PNG，跟现在的 brand 风格保持一致 |

## 八、后端代理（Supabase Edge Functions）

小程序里**绝对不能直连** B 站/油管 API（域名不在白名单），所以这些抓取必须搬到 Edge Function：

```
mp 小程序  →  https://{project}.supabase.co/functions/v1/fetch-bilibili?bv=xxx
                                ↓
                          Edge Function (Deno)
                                ↓
                          api.bilibili.com/x/web-interface/view?bvid=xxx
                                ↓
                          回传 { title, author, cover_url, duration_seconds }
```

需要写的 Edge Functions（4 个）：

1. **fetch-bilibili**：BV/av → 元数据
2. **fetch-youtube**：YouTube oEmbed → 元数据
3. **fetch-meta**：通用 Open Graph 抓取（微博/小红书等）
4. **classify-course**：调 Gemini 自动分类（key 存 Edge Function 环境变量，**不暴露给前端**）

## 九、分享卡片实现

| 卡片 | 触发 | 二维码目标 |
|------|------|----------|
| 月历卡 | 手动生成 / 月底推送 | `pages/user-public/index?uid={openid}` |
| 结业卡 | 状态变 done 时弹出 | `pages/course-public/index?id={pc_id}` |
| 里程碑卡 | 连续 N 天 / 累计 N 小时 | `pages/user-public/index?uid={openid}` |

**技术实现**：
- wx.createOffscreenCanvas + 2d context 绘制
- 调 wx.getImageInfo 加载封面（要走域名白名单）
- 生成小程序码：服务端调 `wxacode.getUnlimited`（需要 access_token），通过 Edge Function 代理
- 保存图片：wx.canvasToTempFilePath + wx.saveImageToPhotosAlbum

## 十、分阶段实施计划

| 阶段 | 内容 | 工时 |
|-----|------|-----|
| **MP-W1** | uni-app 项目脚手架 + 微信开发者工具配置 + 路由 + 基础布局 | 1 周 |
| **MP-W2** | 数据层移植：utils/supabase.js + store/courses.js + store/public.js（复用网页版逻辑） | 1 周 |
| **MP-W3** | 核心页面：首页 + 课程详情 + 加课 + 设置；用 wx.login 拿 openid 作为 user_id | 2 周 |
| **MP-W4** | Edge Functions：fetch-bilibili + fetch-youtube + fetch-meta；加课页接入 | 1 周 |
| **MP-W5** | 评分评语 UI + 公开课程页 / 用户主页 | 1 周 |
| **MP-W6** | 分享卡片：月历卡（最难）+ 结业卡 + 里程碑卡 + 小程序码生成 | 2 周 |
| **MP-W7** | 内容安全 API 接入 + 隐私协议 / 用户协议 / 关于页 + 真机测试 + 提审 | 1 周 |
| **MP-W8** | 审核反馈修改 + 上线 + 监控 + 用户反馈渠道 | 1 周 |

**总工时**：约 **8-10 周**（2-2.5 个月），考虑审核可能反复。

## 十一、跟现有网页版的关系

| 模块 | 网页版状态 | 小程序版动作 |
|-----|----------|-----------|
| `app/`（主应用） | **冻结**，不删不迭代 | 不动 |
| `c/index.html`（公开课程详情） | **继续维护**（W2 评分聚合等改进时同步） | 小程序 share 时**二维码同时指向小程序码 + 网页 URL**，兜底 |
| `u/`（用户主页，W5 计划） | 取消 | 改在小程序里做 |
| Supabase schema | **不变** | 复用 |
| 油猴脚本 | 保留 | 给网页版用户用，小程序场景无关 |

## 十二、风险与未决

1. **个人主体 ICP 备案**：2024 年新规要求小程序备案，但「只调用境外 API（Supabase）」是否需要备案需查证。**最坏情况**：要在腾讯云/阿里云挂一个 1 元/月的轻量服务器并备案，否则审核会卡
2. **Supabase 在国内的访问速度**：境外服务，国内访问 200-800ms 延迟，可能需要在 Edge Function 层做缓存
3. **Gemini 不能在国内访问**：Edge Function 部署在 Supabase 上（境外），所以可以调 Gemini；但 Edge Function 的冷启动 + Gemini 调用，加起来 2-5 秒，需要 loading 体感
4. **审核合规**：「评分评语」是 UGC，必须有 security.msgSecCheck，否则审核被拒
5. **小程序名称**：「学了吖」可能撞名，提前在 MP 后台查
6. **uni-app 编译产物大小**：小程序总包 2MB 限制，初版可能要做分包

## 十三、立刻要做的 3 件事（你的事）

1. 登录 [微信公众平台 mp.weixin.qq.com](https://mp.weixin.qq.com)，确认小程序账号在手 + 拿到 AppID
2. 搜索「学了吖」确认能注册（如果撞名，备选名想 2-3 个：`学习吖` / `学了哒` / `课了吖`）
3. 把 Supabase 的 URL 复制好，待会儿要加进小程序后台的「服务器域名」白名单

## 十四、立刻要做的 3 件事（我的事 = MP-W1）

1. 在 `mp/` 目录下 `npm create vite@latest` + uni-app preset 初始化项目
2. 配置 `pages.json`、`manifest.json`、tab bar、navigation bar
3. 跑通"首页能在微信开发者工具里打开 + 显示一句 hello"的最小骨架

---

## 附录：技术选型对比补记

| 维度 | 原生小程序 | uni-app | Taro |
|-----|----------|---------|------|
| 学习成本 | 低 | 中（要会 Vue） | 中（要会 React） |
| 多端能力 | ✗ | ✓ 全端 | ✓ 全端 |
| 性能 | ★★★★★ | ★★★★ | ★★★★ |
| 调试 | 微信开发者工具直接调 | uni-app 编译后调，多一层 | 同 uni-app |
| 社区 | 官方 | DCloud + 庞大社区 | 京东 + 较小社区 |
| 我们选 uni-app 的理由 | — | **多端能力 + Vue 简洁** | — |
