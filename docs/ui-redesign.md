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
- The composer starts at one line, grows with wrapped text or Shift+Enter, and scrolls internally after reaching 110px on desktop or 112px on mobile. Deleting text or sending a message restores the compact height; mobile action buttons retain 44px touch targets.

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

- 登录公共布局只在桌面呈现、实际宽度至少 900px 且设备具有精细指针和悬停能力时挂载桌宠。手机强制桌面、窄窗口和宽屏触控模式都没有桌宠 DOM；移动调用仍由服务端统计。
- 132px 透明半身使用八套正式 [角色图集](pet-assets.md)。自动模式依次识别实际模型、请求模型、明确厂商；`cn:deepseek-v4.1-flash` 等代理别名仍按模型归属识别，OpenAI 协议不等同 GPT。手动选择始终保留，未知回退 DeepSeek。
- 点击只触发表情与本地弹性动画；拖动超过 6px 后不触发点击，位置限制在窗口内。方向键以 10px 移动，Shift 加速。顶边时工具栏与气泡移到角色旁，减少动态效果时关闭弹性、呼吸和面板入场动画。
- 悬停或键盘聚焦时，立绘侧边显示五个独立的 28px 圆形图标按钮：用量、换角色、账本、模型设置、收起；移除立绘上方的整块白色菜单。按钮有名称提示、无障碍名称和键盘焦点，靠左边缘时换到立绘右侧；顶边气泡与按钮保持间隔。气泡贴近立绘，不再为旧菜单额外留白。快捷导航直接走现有 router 和未保存草稿门禁。角色锁定、收起状态与位置按账号保存在本机；模型中心可重新显示桌宠或打开同一个用量面板。
- 单击（或距上次点击超过 1.6 秒）回看当前账号最近一次用量任务，气泡可进入原有明细；进行中任务标明“处理中”。无任务时使用角色专属空状态。1.6 秒内连续点击轮换八角色各自的五条台词，表达冷静、活泼、温柔、认真、傲娇、沉稳、书卷气及雅致等不同性格；全部本地执行。
- 原地按住 220ms 开始蓄力，持续按住不会自动发射：立绘逐渐压扁，表情按不满/生气/红温三档切换；橡皮音音调与节奏持续提高（以渐近曲线维持在有限音高）。只有松手才弹射，沿初始方向起步加速，真正触及窗口边缘时反射法向速度，再逐渐减速停在反射轨迹上的随机位置（缓动仅改变快慢，不在空中拐弯），保存到该账号的位置偏好。短点仍回看/连点，移动超过 6px 转为原有拖动并取消蓄力。飞行基准朝向和尺寸保持稳定，以晕倒图的可见 Alpha 轮廓计算真实边界，不使用名称/菜单留白；每次碰撞强制渲染一帧贴边位置后再反弹，防止跳帧掠过。飞行与落地短暂使用晕倒素材，随后恢复；飞行时只有立绘自身可点击抓取，其余区域穿透，不显示大面积遮挡层。立绘本身不再显示焦点边框。
- 飞行中按下立绘会立即接住并停止旧轨迹，保持按住可拖走，松手只放下并保存位置，不会再发射或误触用量回看。Escape/弹窗/切账号等仍取消抓取。
- 碰撞的首帧保持真实可见轮廓贴边，再在之后约 140ms 作法向轻微挤压并弹出两颗小星星；根据实际飞行速度改变星星和声音力度，慢下来就变轻。只压缩、不扩张可见范围，保留真实触边检查。
- 八角色在不满/生气/红温三级分别使用专属抗议台词。落地先晕倒约 1.1 秒，再闭眼晃头/揉脸约 0.7 秒恢复。高红温的 Grok/Gemini 会额外闹脾气约 2.2 秒，轻点可提前安抚；恢复或闹脾气时轻点优先安抚，正常状态仍按单击回看用量/连点 tips。恢复被新长按、拖动、弹窗、隐藏、切账号、Escape 或卸载打断时，旧计时器不能继续送台词。
- 新调用的用量气泡伴随一张小票飞到角色旁的短过渡；手动回看旧记录不重放接票，金额与 Token 仍来自原服务端回执。减少动态效果时省略小票和星星动画。
- 橡皮音由 `petSound.js` 使用 Web Audio 在用户手势后本地合成，音频不可用时保留视觉互动。Escape、失焦、页面隐藏、外部弹窗、用量/换角面板、调整窗口、切账号和卸载都会取消彩蛋、停止音效；旧账号飞行不能把落点保存给新账号。系统减少动态效果时轻微压缩后直接落到随机位置，省略全屏飞行。
- 用量面板提供今天、本月、累计、日期范围、功能、厂商与完整模型名筛选，调用 `/ai-usage/summary`、`/tasks`、`/tasks/{id}`，复用请求封装的 camelCase → snake_case 转换。厂商筛选使用服务端标准 ID：Claude → anthropic、GPT → openai、GLM → zhipu、Kimi → moonshot；其余四项与角色 ID 相同，外观偏好仍保存角色 ID。筛选和累计均由服务器计算；翻页、气泡与重放不会在浏览器增减累计数。列表与汇总使用相同的时间口径；游标绑定成功加载时的查询，未点击应用的筛选草稿不会改变后续页。增量轮询不带时间筛选，仍可发现跨日结束的任务。
- Token、已确认请求、未知用量、未完整报告的调用分别显示。积分按渠道与单位分开，直接格式化十进制字符串，保留精确小数；只有积分时优先显示积分，没有物理请求时显示“本次未调用模型”。部分已知和失败请求保留已知用量，不推断免费。进行中的任务优先显示“用量待回传”或仍在处理的已知合计，不能把尚未返回的请求说成“未调用模型”。从首次气泡进入明细后返回，会补载总览；已加载的总览直接恢复，不重复查询。
- 可见时每 8 秒读取最新任务和今日汇总；对话发送结束、记录处理完成会提前刷新。首屏、切账号、后台恢复和桌宠重新显示只建立最新基线；页面隐藏、桌宠收起或卸载会清空待提示队列，并使旧轮询与等待中的 Web Lock 回调失效，离线历史不逐项补报。可见页面中的外部弹窗、角色选择和用量面板只临时暂停轮询与提示，保留已知任务和队列；关闭后立即检查期间新完成的任务，外部弹窗打断的未读气泡也会恢复，点击明细或手动关闭的气泡不重复提示。新完成任务最多排队 5 项，单气泡 6 秒，悬停或聚焦暂停。正常或部分统计的气泡标题使用“用量已记录”，只表示收到消费回执，不代表业务操作已保存或完成。气泡位置不随悬停移动；手动关闭立即生效，独立于暂停的自动收起计时。共享的账号本地去重记录结合 Web Locks 避免多标签重复提示；不支持锁或持久存储的浏览器退回本标签内去重。
- 验证：137 项 Node 测试及生产构建通过。`tests/browser/ai-usage-pet.mjs` 使用明确的浏览器 HTTP 夹具，通过八角色、点击与拖动、按钮位置与顶边避让、精确多渠道积分、分页和明细、筛选/游标一致性、提示关闭、首次详情返回、真实厂商筛选 ID、Escape 返回焦点、草稿路由拒绝/放行、收起恢复、两标签仅提示一次、原生弹窗避让、390px 强制桌面与 1024px 触控门禁。小按钮实际截图为 `.verify/usage-pet/compact-toolbar-detail.png`。`tests/browser/pet-play.mjs` 覆盖最近用量回看、八种角色台词、无焦点框、持续长按不自发射、松手发射、红温/晕倒切帧、全程真实可见轮廓边界、逐次贴边帧与多次反射、落点保存、拖动取消、弹窗/失焦/切账号/Escape 中止和减少动态效果；以真实 Web Audio 节点和 OfflineAudioContext 验证发声、升调和节奏加快。隔离测试账号另行真实页面复验回看/台词/持续按住等待松手/边缘反射落地通过，模型调用 0、页面错误 0。`tests/browser/pet-catching.mjs` 另覆盖飞行捕获/拖放、三级抗议、随速度变化的真实音量包络、晕倒/恢复/闹脾气/安抚、旧恢复与跨账号计时器门禁、接小票，证据在 `.verify/pet-catching/`。彩蛋证据在 `.verify/pet-play/`，其余证据在 `.verify/usage-pet/`；真实上游调用与三端统计验收由整体验收另行记录。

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
