# Mu-mirror-F

「AI 日记镜子」系统的前端。用户随手记录日常，AI 自动拆分、分类、打标签，用户审核确认后数据进入 RAG，最终生成用户画像（"镜子"）帮助认识自己。

Vue 3 + Vite，纯 JavaScript。**零 UI 库、零图表库**——所有组件与图表手写，运行时依赖只有 4 个。

## 在系统中的位置

```
本仓（Vue 3）──HTTP(/api, JWT)──> Mu-mirror-B（Spring Boot）──SQL──> PostgreSQL + pgvector
                                            └──gRPC──> Mu-mirror-AI（Python，纯推理）
```

前端只与后端 REST 契约打交道，不直接接触 gRPC。

## 技术栈

| 包 | 版本 | 说明 |
|---|---|---|
| vue | ^3.5.40 | |
| vue-router | ^5.2.0 | |
| pinia | ^4.0.2 | 状态管理，12 个 store |
| axios | ^1.19.0 | HTTP（导出功能用原生 `fetch`，见下） |
| vite | ^8.1.5 | 构建（devDependency） |
| @vitejs/plugin-vue | ^6.0.8 | |

Node 要求：`^22.18.0 || >=24.12.0`

## 页面

| 路由 | 页面 | 说明 |
|---|---|---|
| `/records/:date?` | 记录 | 落地页，按日期分组瀑布流 + 侧栏 |
| `/calendar` | 日历 | 月历、选中日的记录与账目、今日自律 |
| `/mirror` | 镜子 | 画像快照、历史轨迹、快照对比、漂移增量、4 张图表 |
| `/chat` | 对话 | RAG 对话：SSE 流式、思考面板、工具轨迹、来源引用、文件卡 |
| `/vault` | 我的资产 | 文件资产管理，5 态消化徽标、确认门禁、删除三重保护 |
| `/settings` | 设置 | AI 模型（加密）、Embedding（1024 维约束）、审核、词典、镜子引擎、数据导出 |
| `/auth/login` | 登录 | 登录/注册一体（Tab 切换） |

## 目录结构

```
src/
├── api/            axios 封装 + 各业务模块（auth/records/chat/mirror/vault/glossary/summary/todo/settings/export）
├── stores/         12 个 Pinia store（composition API 风格）
├── views/          6 个页面 + auth/
├── components/
│   ├── atoms/      最小单元（按钮、图标、下拉）
│   ├── molecules/  组合单元（记录卡、词典卡、工具轨迹、思考面板…）
│   ├── organisms/  复杂区块（审核面板、侧栏、写记录弹窗…）
│   ├── charts/     手写图表（活动带/节律分布/关键词条/待办环）
│   └── templates/  布局（MainLayout / AuthLayout）
├── composables/    轮询（记录 2.5s / 待办 15s，标签页隐藏时跳过）
├── constants/      内容类型、情绪配色、文件类型白名单
├── utils/          时间（Asia/Shanghai）、localStorage、Markdown 预览
└── assets/styles/  设计令牌 + 全局样式
```

## 快速开始

```bash
npm install      # 安装依赖
npm run dev      # 开发（默认 5173）
npm test         # 前端 Node 测试
npm run build    # 生产构建
npm run preview  # 预览构建产物
```

### 后端地址

开发代理目标读取 `VITE_API_TARGET`，默认 `http://127.0.0.1:9050`。代理到本机 HTTP 后端时保留浏览器访问的主机名，`localhost` 和 `127.0.0.1` 都可通过前端访问 `/api`。

每台机器复制示例后按本机端口修改。

```bash
cp .env.example .env.local
# 编辑 .env.local：VITE_API_TARGET=http://127.0.0.1:9050
```

`.env.local` 已被 gitignore，不要改 `vite.config.js` 里的默认值。生产构建走同源 `/api`。完整双机开发约定见 [LOCAL-ENV](../Mu-mirror-B/docs/LOCAL-ENV.md)。

开发环境可在 `.env.local` 设置 `VITE_DIARY_RECALL_DIAGNOSTICS=true`，显示对话回复的回忆诊断入口。后端诊断开关见 [参考文档](../Mu-mirror-B/docs/REFERENCE.md#日记回忆开发诊断)。

### Android 内测 APK

使用 Capacitor 内置 Vue 构建产物。安卓构建将 API 连接到指定的生产 HTTPS 地址，H5 默认继续通过同源 `/api` 访问服务。模拟接口和演示数据仅在独立的预览构建中加载。

应用名为 Mirror。桌面图标和启动图标以 H5 侧栏的 `public/mirror-app-icon.png` 为源，Android 适配资源位于 `android/app/src/main/res/mipmap-*`。

1. 准备 Android SDK 36 和 JDK 21，设置 `ANDROID_HOME` 与 `JAVA_HOME`。
2. 将 `VITE_API_BASE_URL` 设为实际后端的 HTTPS 地址，以 `/api` 结尾，或写入本地 `.env.android.local`。
3. 执行 `npm run build:android`，在 `android/` 中运行 `gradlew.bat assembleDebug`。
4. 安装 `android/app/build/outputs/apk/debug/app-debug.apk`，用生产账号验证登录、读写和对话。

## 设计语言：Blue hour

2026-10-16 按项目所有者要求，采用 Persona 3 Reload 美术方向重新设计。

- 深蓝水面舞台、青色选中态、锐利白色阅读面，搭配少量玫红。
- 本地 Barlow Condensed 用于倾斜标题和数字；中文正文保留系统无衬线字体。
- 镜子页围绕近 30 天记录、成长、情绪和待办组织内容；历史快照与实时统计分别标明口径。
- P3R 官方角色图与生成的水面背景均在 `public/art/`，本地加载。
- 桌面侧栏、手机底部导航，保留原有业务接口和交互；支持键盘焦点与减少动画偏好。
- 设计令牌：`src/assets/styles/variables.css`；共享主题：`src/assets/styles/p3r.css`。
- 素材出处、生成提示词和阶段说明见 [UI 改版说明](docs/ui-redesign.md)。

## 几个实现要点

**SSE 流式对话**（`src/stores/chat.js`）用 `fetch` + `ReadableStream` 而非原生 `EventSource`——因为请求是 POST（要带 body 和 Bearer 头）。事件类型：`meta` / `thinking`（思考增量）/ `delta`（回答增量）/ `sources`（引用，按 `n` 定位而非数组下标，编号可能稀疏）/ `vault_refs` / `done` / `error`。

**响应拦截器的键名转换**（`src/api/request.js`）：后端返回 `{code, message, data, timestamp}`，**没有 `success` 字段**，所以错误检测靠 `code !== 200`（即使 HTTP 状态是 200）。拦截器会把响应键递归转成 snake_case，但对 chunk 的 `metadata` 业务 JSON 键（`contentType` / `taskStatus`）有豁免。

**图表零依赖**：`ActivityBand`（30 天记录量+情绪构成融合带）、`RhythmDist`（24 小时 + 7 星期分布）、`TodoRing`（SVG `stroke-dasharray` 叠环）、`KeywordBars`（CSS 条），全部手写。

**导出用原生 fetch**（`src/api/export.js`）：axios 的 JSON 拦截器会破坏二进制流，所以 blob 下载走原生 fetch 并自己解析 `Content-Disposition` 文件名。只导出不导入。

## 部署

- `.github/workflows/deploy.yml` — 推 `main` 时构建（Node 22），打包 `dist` 发到 GitHub Release，再 POST 通知部署钩子
- `Jenkinsfile` — 单并发流水线，`NODE_OPTIONS=--max-old-space-size=384`（服务器 2C2G），通过 `deploy/frontend-release.sh` 做时间戳目录 + 原子 `current` 符号链接切换，保留 5 个版本，零停机

`.gitattributes` 强制 `deploy/**`、`Jenkinsfile`、`*.sh` 用 LF，避免 `/bin/bash^M`。

## 相关仓库

| 仓库 | 说明 |
|---|---|
| `Mu-mirror-B` | Java Spring Boot 后端（REST 契约源头） |
| `Mu-mirror-AI` | Python gRPC AI 服务 |
| `coordination/`（仓库外） | 三仓共享的协作文档与协议登记 |

## 文档

- [文档索引](docs/README.md) — 当前文档、归档与维护规则
- [历史摘要](docs/HISTORY.md) — 塔罗首版、验收、原型与旧交接
- [记录流程](docs/record-workflow.md) — 记录、整理、审核与记忆授权
- [UI 改版](docs/ui-redesign.md) — Blue hour / P3R 视觉规范

### 塔罗

现行 78 张牌、逆位、收藏与历史行为见 [塔罗 v2 前端](docs/tarot-v2-frontend.md)，素材见 [塔罗 v2 美术](docs/tarot-v2-art.md)。首版 12 张牌的验收记录已归档，摘要见 [历史摘要](docs/HISTORY.md)。


提交信息含 `[skip deploy]` 时，发布脚本在创建发布目录、执行迁移、同步代码或重启服务之前退出。用于只推送代码的同步提交。需要发布该版本时，后续提交不带此标记再走正常发布流程。
