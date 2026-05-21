# 学了吖 · 小程序版（uni-app）

> 主端微信小程序，留 H5 多端能力。完整路线图见 [`../docs/PLAN-mp.md`](../docs/PLAN-mp.md)。

## 当前阶段

**MP-W1** · 项目脚手架。可以编译能在微信开发者工具里打开，4 个 tab 页能切换，但数据层和真实抓取还没接上。

```
mp/
├── App.vue
├── main.js
├── index.html              # H5 入口
├── manifest.json           # uni-app 应用配置
├── pages.json              # 页面路由 + tabBar
├── uni.scss                # 全局设计 token
├── vite.config.js
├── package.json
├── pages/
│   ├── home/               # 首页（课程列表 + stat）
│   ├── add/                # 加课
│   ├── profile/            # 我的
│   ├── detail/             # 课程详情（私有）
│   ├── course-public/      # 公开课程页（被分享给你的目标页）
│   ├── user-public/        # 公开用户主页
│   └── share/              # 分享卡片生成
└── static/                 # ★ tabBar 图标先放占位 PNG（见下）
```

## 启动步骤

### 1. 装依赖

```bash
cd mp
npm install
```

（首次安装会下不少东西，预估 2-3 分钟。）

### 2. 准备 tabBar 图标

`pages.json` 引用了 6 张 PNG，但 `static/` 目录还没图标。先放占位：

```bash
mkdir -p static
# 用任意 81x81 PNG（24x24 @ 3x），命名为：
# tab-home.png / tab-home-active.png
# tab-add.png  / tab-add-active.png
# tab-profile.png / tab-profile-active.png
```

或者临时把 `pages.json` 里 tabBar 那段全删掉，先不要 tabBar，直接用 `uni.switchTab` / `uni.navigateTo` 切页。

### 3. 拿到微信小程序 AppID

1. 登录 [微信公众平台](https://mp.weixin.qq.com)
2. 「开发」→「开发管理」→「开发设置」→ 复制 AppID
3. 把 `manifest.json` 里的 `REPLACE_WITH_YOUR_WECHAT_APPID` 改成真实 AppID

### 4. 编译微信小程序

```bash
npm run dev:mp-weixin
```

会在 `mp/unpackage/dist/dev/mp-weixin/` 生成编译产物。

### 5. 微信开发者工具导入

1. 打开 [微信开发者工具](https://developers.weixin.qq.com/miniprogram/dev/devtools/download.html)
2. 「导入项目」→ 目录选 `mp/unpackage/dist/dev/mp-weixin/`
3. AppID 填你的真实 AppID
4. 项目就会在工具里跑起来

之后每次改代码，`npm run dev:mp-weixin` 会自动 watch，工具里也自动刷新。

### 6.（可选）跑 H5 预览

```bash
npm run dev:h5
```

会启个 vite 本地服务器，可以在浏览器里看到一样的页面（不带小程序专属能力，比如 `wx.login`）。

## 部署相关待办（用户自己）

| 事项 | 说明 | 状态 |
|------|------|------|
| 拿到 AppID | 微信公众平台 | ⬜ |
| 名称「学了吖」注册 | 公众平台搜一下，避免撞名 | ⬜ |
| Supabase URL 加白名单 | 公众平台 → 开发管理 → 服务器域名 → request 合法域名 | ⬜ |
| 类目选择 | 教育-在线教育 或 工具 | ⬜ |
| 隐私协议 + 用户协议 | 必须有（MP-W7 提交审核前） | ⬜ |
| ICP 备案 | 个人小程序新规可能要求，需查证 | ⬜ |

## 设计 token

`uni.scss` 定义了全局变量：

- 主色：极简黑白（`$bg #f5f5f5` / `$text #111`）
- 强调色：`$warm #f59e0b`（用于"打卡完成"场景）
- 平台色：`$platform-bilibili` 等

跟网页版 `app/style.css` 保持一致，方便未来视觉对齐。

## 后续阶段

| 阶段 | 内容 |
|-----|------|
| MP-W2 | 数据层移植：utils/supabase.js + store/courses.js + store/public.js |
| MP-W3 | 核心页面真实化 + wx.login 拿 openid |
| MP-W4 | Edge Functions（fetch-bilibili/youtube/meta/classify-course） |
| MP-W5 | 评分评语 + 公开课程页 / 用户主页 |
| MP-W6 | 分享卡片（月历 + 结业 + 里程碑）+ 小程序码 |
| MP-W7 | 内容安全 + 协议页 + 真机测试 + 提审 |
| MP-W8 | 审核反馈 + 上线 |
