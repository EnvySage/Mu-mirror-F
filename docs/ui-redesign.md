# Mirror · Blue hour UI

2026-10-16. User-approved direction: Persona 3 Reload inspired UI, using P3R characters, freely generated supporting art, and a Git checkpoint after each module. Continue Vue 3 / Pinia / existing API contracts.

## Design

- Midnight `#06123f`, ocean `#0737bb`, electric blue `#1762ff`, cyan `#50edfa`, pink `#ee246a`, paper `#f8fbff`.
- Barlow Condensed for large, slanted English display type and numbers; system Chinese sans serif for reading.
- A blue water stage, a compact dark navigation rail, sharp cyan selection shapes, and white reading surfaces. Character art carries the composition; content remains live HTML.
- Mirror focuses on recent accomplishments, progress, emotional state, and unfinished tasks. Historical snapshots remain distinct from the rolling 30-day statistics.
- Responsive desktop/mobile layouts, keyboard focus, reduced-motion support, visible loading/error/empty states. Preserve review, snapshot comparison, streaming chat, upload confirmation, and delete protection.

## Dialogue reading density — 2026-11-13

- Chat body text uses 13px on desktop and 14px in the mobile layout, with a 1.6 line height. Markdown paragraphs use a .45em gap; lists and headings follow the same compact rhythm.
- Message bubbles use 10–12px vertical padding, with 12–14px between messages. Sender labels, retrieval references, and the full-reply control use smaller gaps so short replies occupy less of the viewport.
- Long-reply excerpts inherit the bubble typography. The full-reply reader uses 14px text with a 1.65 line height.
- Live chat appends each question and its reply together and updates the same reply during streaming. History follows the saved message sequence, using the response order for older histories without sequence IDs.
- The composer starts at one line, grows with wrapped text or Shift+Enter, and scrolls internally after reaching 110px on desktop or 112px on mobile. Deleting text or sending a message restores the compact height; mobile action buttons retain 44px touch targets.

## 日记审核与五维成长 — 2026-11-26

- 日记审核使用斜切顶栏和连续浅色编辑面。片段节点在桌面沿左侧排列，在手机沿横向滑动，正文、成长和待办之间通过文字标签切换。次要字段逐项展开。固定顶栏用莓色标记「放弃整理」，用荧光黄绿标记「确认保存」。
- 片段分类采用斜角单选标签，联想检索采用显示当前状态的斜轨开关，原因从旁边的说明按钮查看。标题、摘要、情绪使用独立的小工具入口，共用一块就地编辑区。
- 五维审核沿一条分数轨迹显示菱形节点，选中维度的分数步进器和依据输入共占一行，依据随文字增高。五维总览只在选中行使用斜切色块，成长账本按时间排列积分节点，长依据与定义版本点开查看。
- 本地 Graph 联调覆盖 1440px 桌面、390px 手机和 481×461 矮屏，检查了分段审核、分类和细节编辑、联想索引、成长分数与依据保存、账本展开及放弃确认。整理输出使用本地测试模型。

## 登录反馈

用户名或密码错误时，保留用户名和登录前的访问目标。密码框清空并聚焦，短暂震动，同时显示错误文字和粉色边框。开启系统减少动态效果时，使用文字和边框反馈。

## 侧栏音乐

桌面侧栏底部和手机「探索」共用一台折角唱机。收起时展示封面、唱盘与唱臂。展开时唱臂抬起，唱盘滑到左侧，曲名、艺人、播放控件和进度条依次显现。列表向上浮出，可直接点歌。播放时唱盘转动；启用系统减少动态效果时各状态直接切换。

手机「探索」首排展示塔罗和展览馆的大图入口，使用塔罗 v1 牌背、愚者，以及 M-01、R-01 蚀刻成就章的 WebP 缩略图（`public/art/explore/`）。悬停或键盘聚焦时，图案轻微错开。其他入口在下方紧凑排布，抽屉高度最多半屏，矮屏可滚动入口区域。曲目浮窗不占用抽屉布局高度。

「设置 → 本地音乐」负责导入和移除，每个账号在当前浏览器可保存三首。按需加载 `music-metadata` 读取文件中的曲名、艺人、专辑和封面，空标题回退为文件名，缺少封面时显示几何图案。曲库通过 IndexedDB 按账号保存，刷新后恢复并停在暂停态。演示环境首次提供一首试听音，首次导入时让出位置。播放状态、进度和静音复用 VueUse 的 `useMediaControls`，切换页面与布局时继续播放。

## 塔罗与展览馆图片

塔罗牌桌、收藏和历史用 520px 宽的 WebP，收藏列表按需加载。放大欣赏先显示原尺寸 WebP，当前卡牌的原 PNG 解码后再换图，保留缩放、位移和正逆位。Android 从生产站点获取 PNG，加载失败时继续显示包内 WebP。成就展览用带透明通道的 WebP 图集。新增或替换素材时，同步生成对应 WebP 并检查牌面和成就文字。

Android 和触屏端的「问一问」先让钟面旋转入场，确认后钟面旋转收拢。抽牌时保持同一张牌背，牌面 WebP 解码后，卡牌抬起、翻转再落定。玻璃碎片作为静态背景，原图预览使用深蓝底。启用系统减少动态效果时，牌面就绪后直接显示。

## Achievement notification batches — 2026-11-13

- One pending award keeps the existing detail reveal. Multiple pending awards share one compact dialog, at most 640px wide: three columns on desktop, two on mobile. The list scrolls vertically when needed; the accept-all footer stays visible.
- The opened batch is a snapshot. Closing it acknowledges exactly those `(code, kind)` identities in one API request; awards arriving afterward stay pending for the next batch. Ordinary medals and plating remain distinct, with the ordinary medal showing its base finish.
- Single-award and multi-award dismissal share the store's `acknowledgeBatch` path and the API's `acknowledgeNotifications` method; unused single-award aliases have been removed. The backend still accepts legacy `{codes}` requests.
- Existing dialog deferral, keyboard focus containment, Escape dismissal, reduced motion, account isolation, and server persistence on acknowledgement failures remain in use.

## Ledger receipts and motion — 2026-11-13

- Ledger dialogs explicitly use viewport positioning and automatic margins, overriding the global margin reset. Desktop and mobile stay centered at a maximum width of 650px; short screens scroll inside the dialog while the header and form actions remain visible. Native focus containment, Escape, return focus and busy-state dismissal guards remain in use.
- The main page uses an angled live receipt for today's figures, an offset seven-day chart, and dated paper rows. Filters and exports start collapsed. Pure-income rows show their actual income as the main amount; mixed cashflows retain the backend's net-expense value and separate income/recovery labels.
- Wish cards use offset placement, visible percentages and distinct active/achieved/future surfaces. Receipt settling, chart growth, row arrival and tab changes provide motion; dialog entry reuses `useOverlayMotion`. Both CSS and shared motion handling respect reduced-motion preferences.
- Validation: 103 Node tests and production build pass. Actual local-browser checks cover centered desktop/mobile dialogs, a 390×480 short viewport with internal scrolling and visible actions, Escape/return focus, and no horizontal overflow. The complete isolated Chrome preview smoke also passes: mobile capture/save, wish creation, calendar deep links, receipt review/confirmation, desktop layout and the new centering/short-screen assertions. The preview used its own service and synthetic data; the live local account was not changed by that run.

## AI 用量桌宠 — 2026-11-14

桌宠旁使用 300px 无遮罩速览；完整汇总、筛选与明细放在 `/ai-usage` 独立页面，沿用 Blue hour 深色布局。角色、交互、路由和验证约定统一维护在 [AI 用量与桌宠界面](ai-usage-pet-ui.md)，素材见 [角色图集](pet-assets.md)。

## Assets

P3R character images are original ATLUS / SEGA assets from the [official site](https://p3re.jp/en/), included at the user's request. Provenance is retained here; these are not represented as original Mirror characters.

- `public/art/p3r/protagonist.webp`: `/en/resources/img/top/character_modal/img_character1_f234d553552dd807c323dfecb0663805.webp`
- `public/art/p3r/protagonist-battle.webp`: `/en/resources/img/top/character_modal/img_character1_battle_a100337e6e24dd2f2e97b63e3de283f3.webp`
- `public/art/p3r/aigis.webp`: `/en/resources/img/top/character_modal/img_character8_73249c3f489f16fab594b3beb77a330e.webp`
- `public/art/p3r/yukari.webp`: `/en/resources/img/top/character_modal/img_character2_b7a5d0380d83442589cd0fdb356577aa.webp`

`public/art/water-surface.webp` was generated with built-in imagegen, then encoded as WebP. The exact generation prompt is preserved in [art-prompts.md](art-prompts.md).

Barlow Condensed fonts are locally served, sourced through Google Fonts, under the SIL Open Font License in `public/art/fonts/OFL.txt`.

## Checkpoints

1. Shared theme, navigation, fonts, and visual assets.
2. Mirror stage, recent progress, statistics, and snapshot history.
3. Records and calendar.
4. Dialogue, archive, settings, authentication, and interaction polish.

Build with `npm run build`. Local verification artifacts and fixture servers belong in ignored `.verify/`; production API behavior must not depend on fixtures.

## Verification — 2026-10-16

- Production build passes. No UI or chart dependencies added.
- All six authenticated routes checked at 375px and 1440px: no horizontal overflow, no broken character images, no console errors in normal operation. Login/register also checked at desktop and 375px.
- Exercised record status filters, quick capture and save, keyboard record opening, closing details on navigation, calendar day selection and matching records, historical snapshots, returning to latest, two-snapshot comparison, new conversation and streamed fixture response, archive filtering and confirmation form, settings editing and section navigation, and registration validation.
- Mirror empty-data state shows a first-record action. Simulated API failures show unknown metrics as dashes and provide retry controls. Retrying reloads the profile and snapshot history together; statistics retry independently.
- Local backend was unavailable during visual verification. A separate ignored local fixture server supplies clearly marked sample data for the preview; no fixtures, authentication bypasses, or mock switches are added to production source.
- Screenshots and measurement reports are saved under ignored `.verify/` in the local checkout. The legacy coordination import-check script was absent; Vite compilation and navigation through every route validate imports instead.


## Revision — portraits and motion, 2026-10-16

User feedback: remove the game character cutouts and make movement carry more of the P3R influence.

- Removed all rendered character cutouts from Mirror, Records, Calendar, Dialogue, and authentication. The independent water background remains. Old cutout assets are retained as unused historical sources; no page loads them.
- Rebalanced headline widths and calendar/login typography around open water, oversized lettering, and abstract rings.
- Navigation now uses a shared sliding cyan selection block. Page changes use two diagonal color wipes, a brief destination label, and a clipped incoming view (about 600ms total).
- Added clipped title/copy entrances, directional calendar month transitions, and cut-in desktop writing/detail panels. Motion layers do not intercept clicks; system reduced-motion settings disable the route wipe and shorten transitions.
- Verification: production build and diff whitespace check pass. Browser preview verifies portrait count zero, route wipe CSS applied, page content restored after navigation, September/October calendar navigation, and mobile horizontal overflow checks. Preview uses the existing local sample-data fixture, not a live backend.


## Writing and daily reflections — 2026-10-16

- Replaced the small writing modal with a wide two-column workspace (up to 1100px): date and water artwork on the left, a large quiet writing surface on the right. Mobile uses a tall sheet, retaining the counter and save action.
- Added placeholder-only writing prompts, Ctrl/Cmd+Enter save, disabled editing during submission, visible errors, and shared dialog focus containment/return. The existing 500-character API limit and model configuration check are preserved.
- Redesigned Daily Summary as a 980px daily journal: blue cover, sticky month labels, dated reading cards, expanded prose, and explicit empty/error/retry states. Existing cursor pagination, missing-day generation, regeneration, and glossary candidate actions remain connected to their stores.
- Public demo receives matching sample summaries, full articles, pagination and generation fixtures. These fixtures stay only in the separate public-demo checkout.


## Records, reading detail and archive — 2026-10-17

- Reframed records as a date-anchored stream with a featured first entry, compact continuous entries, and a responsive dark overview area. The writing entry remains tied to today while browsing historical dates.
- Reworked record detail into a full-width reading surface. The selected type and mood stay visible as larger, angled summary marks; the full attribute editor starts collapsed and opens on demand, keeping the reading view compact on tablets. Opening and returning use a temporary source-to-reader shape transition; record data requests remain generation-guarded, and the source receives focus when returning.
- Preserved the independent memory and todo authorization paths. Metadata synchronization no longer overwrites a pending authorization selection; metadata and authorization controls expose their distinct save states.
- Reframed archive items as a responsive 1–3 column file shelf, compacted the upload slot, and connected preview open/close to the source file. Preview remains user-initiated and stale preview requests are discarded.
- Added dirty-draft guards and focus handoff for writing and related dialogs. Reduced-motion mode bypasses large object travel while keeping keyboard open/close available.
- Verification in the isolated `codex/mirror-ui-motion` worktree: production build and browser smoke pass. The smoke uses explicitly mocked local fixtures and checks 375, 768, 1280, 1440, and 1920px widths, record open/return and focus restoration, keyboard activation, filtering, one on-demand preview request, and reduced motion. Upload/confirm, save failure retention, authorization submit outcomes, delete undo, and live-backend behavior remain unverified; see the execution report under `.superpowers/sdd/2026-10-17-0111-feat-mirror-ui-motion/report.md`.


## 账本恢复（2026-11-13）

新增 `/ledger` 页面，延用 Blue hour 票据插画、斜切布局。手机新建入口可选日记或账目，探索与桌面侧栏有账本入口，展览馆和当前路由切换保留。今天/近七天简报、流水查询与导出、愿望和周期账单放在账本内。日历按实际发生日显示流水和愿望达成，并可打开原账目。镜子增加本月消费分布。

聊天凭证状态接入 useChatView，空会话也显示候选，支付截图识别开关独立保存在本机。账目结果链接直接回到账本详情。已用 Chrome 390px 验证新建、愿望、日历回跳、截图审核入账，并检查 1440px 布局。
