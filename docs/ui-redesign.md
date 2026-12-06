# Mirror · Blue hour UI

2026-10-16. User-approved direction: Persona 3 Reload inspired UI, using P3R characters, freely generated supporting art, and a Git checkpoint after each module. Continue Vue 3 / Pinia / existing API contracts.

## 手机记录、日历和镜子首屏

- 手机布局的底栏保留记录、日历、镜子和探索。中间的「新建」可选「写日记」或「记一笔」，分别打开写作界面和记账表单。记录页的「写日记」直接打开写作界面，继续使用本机草稿。「探索 → 记一笔」也可打开记账表单，「记账与愿望」打开账本。
- 记录首页用一条斜切写作入口、一行对话与今日自律、一行状态筛选衔接按日期排列的短记录。待审核条目提供继续审核入口，正文、标签和索引信息在原详情中查看。
- 记录页日期卡两侧提供前后一天箭头，按日浏览相邻日期，不能翻到未来；查看历史日期时，鼠标悬停或键盘聚焦日期卡会先放大日期数字，再让日期向右滚动到今天，点击日期卡回到今天。手机在页头下方使用同一组箭头和日期条，点日期文字回到今天。日期变化写入 `/records/{date}`，刷新和分享保持当前日期；启用减少动态效果时不做滚动动画。
- 日历保留六周月历。选中日的日记、自律和账目入口紧跟在月历后。页首的「今日自律」始终打开当天清单。历史清单继续只读。桌面侧栏将日常记录放在首位并给出独立高亮样式，展览馆与塔罗牌后置；月历格子在保留原斜切排版的基础上展示当日账单净收支（无记录不显示）及自律任务全完成（实心绿点）与部分完成（半满橙点）标记，切换任务后同步刷新。
- 镜子从最新画像、近 30 天状态和五维成长开始，随后是历史快照和对比。塔罗和本月消费回顾在下方提供短入口。完整画像、成长设置和快照生成复用现有流程。
- 历史月份归档用标题、说明和月份操作区展示。桌面归档使用浅底深字，手机展开归档使用深蓝底亮字。审核及镜子的展开行使用细线箭头和原生键盘展开。
- 三页按应用的手机布局设置启用，包括宽屏主动切换到手机布局的场景。浏览器用内置演示数据运行 `tests/browser/mobile-density.mjs`，检查首屏内容、日历切日与账目入口，以及桌面分支。

## 今日自律

日历首屏的标题旁提供「今日自律」，可以从任意日期直接打开当天清单，空清单可直接新增。选中有历史清单的日期时，当天详情标题旁显示该日的完成进度入口。桌面和手机共用详情抽屉，按后端的业务日期和可编辑状态显示控件。新增默认每天，支持仅今天。每天任务的更名和停用默认从明天生效，可以选择仅处理当天。已勾选任务改当天标题时需明确确认清除勾选。版本冲突会提示并刷新清单。

记录页的「概览」列出所选日期的自律任务，默认显示今天。桌面放在右侧概览，窄屏放在「概览」抽屉。今天可直接勾选或撤销，历史清单保留结果并设为只读。新增和编辑从「管理」打开日历清单。记录写作区用米白底和深蓝字显示进度入口，保持亮底上的可读性。镜子近期状态和展开的每日总结显示所属日的非空清单摘要。聊天操作卡确认成功后刷新自律进度。

记录和日历共用 Blue hour 自律弹窗，沿用深蓝页眉、青色分界线和冷白纸面。宽屏左侧显示当前清单和进度，右侧负责新增和编辑。点「编辑」后清单标记当前任务，修改区接收焦点。窄屏按清单、修改区的顺序纵向排列。斜切进度在最多十项时一项对应一格，任务行用勾选和标题划线标记完成。历史清单只显示进度和任务。

## Design

- Midnight `#06123f`, ocean `#0737bb`, electric blue `#1762ff`, cyan `#50edfa`, pink `#ee246a`, paper `#f8fbff`.
- Barlow Condensed for large, slanted English display type and numbers; system Chinese sans serif for reading.
- A blue water stage, a compact dark navigation rail, sharp cyan selection shapes, and white reading surfaces. Character art carries the composition; content remains live HTML.
- 窄屏使用各页面自己的标题区，避免重复的通用顶栏。每日总结放在页面标题旁的操作区。对话页用自己的工具栏承载历史会话、今日对话和更多操作。
- 对话输入栏上方排列三个快捷入口：新建记录（粉白）、记一笔（暖白）、勾选自律（浅青）。点击只把入口设为待发送状态并在输入栏上方显示标记，不立即发消息；此时输入内容后发送，会带上对应入口标记交给 AI。新建记录和记账由 AI 追问缺失信息并生成确认卡；勾选自理由 AI 读取当天清单后直接勾选，并在这条回复里显示今日自律清单卡。清单卡显示全部任务和勾选态，可直接点选修改，其他页面改动会同步；卡片只在当天显示，跨零点后隐藏。再次点击入口或标记上的关闭按钮可取消，发送中入口禁用。窄屏横向排列，可左右滑动。
- 聊天里的记账候选与账本页共用同一套编辑字段：支付截图识别、顺便写日记、自定义分类、追加到已有账目，使用同一个斜切对话框。保存只更新候选，点「确认入账」才写库。
- 未设置五维的账号点「AI 帮我整理」写日记时，不直接生成无成长建议的候选：保存本机草稿并跳到镜子的五维设置，完成后回到原页面并重新打开写作弹窗。仅保存原文不受影响。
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
- 审核页选中第二段或之后的片段时可「与上一段合并」，并支持撤销最近一次合并；合并段沿用更严格的回看授权和索引选择。修改正文或合并后使用「按当前分段重新分析」，在同一候选中刷新标题、摘要、分类、标签和情绪，分析完成前不能确认保存。
- 五维审核沿一条分数轨迹显示菱形节点，选中维度的分数步进器和依据输入共占一行，依据随文字增高。五维总览只在选中行使用斜切色块，成长账本按时间排列积分节点，长依据与定义版本点开查看。
- 本地 Graph 联调覆盖 1440px 桌面、390px 手机和 481×461 矮屏，检查了分段审核、分类和细节编辑、联想索引、成长分数与依据保存、账本展开及放弃确认。整理输出使用本地测试模型。

## 登录反馈

用户名或密码错误时，保留用户名和登录前的访问目标。密码框清空并聚焦，短暂震动，同时显示错误文字和粉色边框。开启系统减少动态效果时，使用文字和边框反馈。

登录和注册请求使用表单凭据。登录成功后，前端用接口返回的有效期更新本地会话。

## 侧栏音乐

桌面侧栏底部和手机「探索」共用一台折角唱机。收起时展示封面、唱盘与唱臂。展开时唱臂抬起，唱盘滑到左侧，曲名、艺人、播放控件和进度条依次显现。列表向上浮出，可直接点歌。播放时唱盘转动；启用系统减少动态效果时各状态直接切换。

手机「探索」首排展示塔罗和展览馆的大图入口，使用塔罗 v1 牌背、愚者，以及 M-01、R-01 蚀刻成就章的 WebP 缩略图（`public/art/explore/`）。悬停或键盘聚焦时，图案轻微错开。其他入口在下方紧凑排布，抽屉高度最多半屏，矮屏可滚动入口区域。曲目浮窗不占用抽屉布局高度。

「设置 → 本地音乐」负责导入和移除，每个账号在当前浏览器可保存三首。按需加载 `music-metadata` 读取文件中的曲名、艺人、专辑和封面，空标题回退为文件名，缺少封面时显示几何图案。曲库通过 IndexedDB 按账号保存，刷新后恢复并停在暂停态。演示环境首次提供一首试听音，首次导入时让出位置。播放状态、进度和静音复用 VueUse 的 `useMediaControls`，切换页面与布局时继续播放。

## 记忆资产

普通资产和支付凭证分开展示。主动上传识别支付截图会自动标记为支付凭证，普通图片也可在上传或编辑时标记。桌面资产架按可用宽度铺满五列左右的紧凑卡片，缩略图、名称、类型、大小、日期和操作在同一视线内；手机保持两列，标题和说明超出时省略。补确认在独立弹窗内完成。原档保存后，确认接口返回已可检索状态才显示「已可检索」，索引未建成时可继续补确认。

## 塔罗与展览馆图片

桌面「问一问」上方两列展示牌面和问题，下方解析横跨两列。滚到解析时，原牌缩到解析左上沿，牌名、正逆位和重抽入口收起。小牌随标题滚出页面，悬停时轻轻翻转，点击可放大欣赏。滚回问题区恢复大牌。开启减少动态效果时，牌面尺寸直接切换。手机窄屏按牌面、问题、解析的顺序纵向排列。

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

- 窄屏记录页只显示一条页面标题。「概览」和每日总结图标都放在 DAILY RECORDS 标题这一栏。
- 手机记录卡保留切角纸面、斜切时间签和状态色。同日卡片相隔 10px，日期组相隔 18px，列表仍保留单行标题、摘要和状态预览。
- 手机记录筛选用滑杆图标打开底部面板，标签、情绪和内容类型用斜切按钮直接选中。较长内容在面板内滚动，面板叠在记录列表上方，支持重置、完成和键盘关闭。
- Reframed records as a date-anchored stream with a featured first entry, compact continuous entries, and a responsive dark overview area. The writing entry remains tied to today while browsing historical dates.
- Reworked record detail into a full-width reading surface. The selected type and mood stay visible as larger, angled summary marks; the full attribute editor starts collapsed and opens on demand, keeping the reading view compact on tablets. Opening and returning use a temporary source-to-reader shape transition; record data requests remain generation-guarded, and the source receives focus when returning.
- Preserved the independent memory and todo authorization paths. Metadata synchronization no longer overwrites a pending authorization selection; metadata and authorization controls expose their distinct save states.
- Reframed archive items as a responsive 1–3 column file shelf, compacted the upload slot, and connected preview open/close to the source file. Preview remains user-initiated and stale preview requests are discarded.
- Added dirty-draft guards and focus handoff for writing and related dialogs. Reduced-motion mode bypasses large object travel while keeping keyboard open/close available.
- Verification in the isolated `codex/mirror-ui-motion` worktree: production build and browser smoke pass. The smoke uses explicitly mocked local fixtures and checks 375, 768, 1280, 1440, and 1920px widths, record open/return and focus restoration, keyboard activation, filtering, one on-demand preview request, and reduced motion. Upload/confirm, save failure retention, authorization submit outcomes, delete undo, and live-backend behavior remain unverified; see the execution report under `.superpowers/sdd/2026-10-17-0111-feat-mirror-ui-motion/report.md`.


## 账本恢复（2026-11-13）

新增 `/ledger` 页面，延用 Blue hour 票据插画、斜切布局。探索与桌面侧栏有账本入口。今天/近七天简报、流水查询与导出、愿望和周期账单放在账本内。日历按实际发生日显示流水和愿望达成，并可打开原账目。镜子增加本月消费分布。

聊天凭证状态接入 useChatView，空会话也显示候选，支付截图识别开关独立保存在本机。账目结果链接直接回到账本详情。已用 Chrome 390px 验证新建、愿望、日历回跳、截图审核入账，并检查 1440px 布局。

## 审核台、每日总结与桌面镜子视觉收口（2026-12-03）

- 日记审核台在深蓝斜纹背景上以切角纸感档案卡承载正文、片段轨与授权开关，片段选中卡使用深蓝高亮与菱形编号，标题/摘要/情绪按钮显示已填写标记，确认提示收口在卡底。
- 每日总结在空白或加载/异常状态下改为自适应内容高度的 `ISSUE #00` 待刊卡片，去除重复水印与大块空白横线区，并修正手机端居中定位与宽度自适应，防止窄屏横向或底边溢出。
- 桌面镜子页面将 `MirrorStage` 与 `近期状态概览` 置于页首，五维星图收进舞台边框内并调整标签贴片位置；塔罗与本月消费回顾在下方以双列卡片并排，空白快照提示卡改为与 Blue hour 一致的深蓝斜纹卡片。

## 全站交互音效与壳层/多页视觉精修（2026-12-03）

- **P3R 玻璃触感交互音效**：基于离线合成的单声道 PCM WAV 缓冲新增 `uiSfxCues.js` / `uiSfx.js`（导航切换 `nav`、轻量点击 `select`、弹窗展开 `open`、关闭回落 `close`、确认保存 `confirm`、开关关闭 `toggleOff`），在 `MainLayout.vue` 通过可信用户手势解锁并按控件语义委派触发；在设置页 `页面呈现` 增加「界面音效」开启/静音开关（尊重 `prefers-reduced-motion` 并排除音乐播放器控件）。
- **桌面侧栏节奏与视口适配**：重排 `AppSidebar.vue` 在 `980px` / `820px` 高度以下的字号、行高与边距，`1440×900` 桌面下品牌区、8 个导航入口、`+ 写下此刻`、设置、手机布局、用户信息与底部音乐播放器同屏完整显示，无遮挡或上下裁切。
- **桌面侧栏导航强调**：记录保持独立青色高亮；记账与对话上移到记录之后，分别用琥珀色和紫色描边的毛玻璃底座强调；镜子、资产、展览馆、塔罗保持常规行；日历移到导航末位，用白底青柠边斜切块强调。
- **对话页与聊天记忆面板**：
  - `ChatMemoryPanel.vue` 改为居中弹出的 Blue hour 档案弹框（深蓝头栏 + 黄色斜签、列表与编辑器分栏、空态三卡导览），去除大块扁平留白，并保留「关闭」按钮与 Esc/遮罩关闭；
  - 右侧常驻 `历史会话` 栏转为深海战术网格面板，高亮当前会话并解决右下 DeepSeek 助手白字撞底问题；
  - 优化页顶开关 pill 与对比度、去除用户气泡 `YOU` 重复字样，并将 `回忆诊断` 收口为紧凑技术角标。
- **记录 / 账本 / 展览馆 / 记忆资产 / 日历细节修复**：
  - 记录页：修复筛选栏重复「待办」选项，清晰区分已保存与待整理计数，待确认卡增加队列序号与 `第 X/4 步` 状态标识，强化浅纸卡片上「已就绪」「部分联想索引失败」芯片对比度，并修正手机端 `390px–430px` 筛选栏右侧裁切；
  - 账本页补充 `LEDGER` 英文斜体刊头与「筛选与导出」按钮质感；展览馆提升「查看新版章集」对比度；记忆资产修复空库配额 `0KB` 显示；优化日历非本月补位日期无障碍标签并加快路由斜切转场节拍。
- **几何曲面折角、多层海渊阴影与背景散景景深（2026-12-03）**：
  - 统一升级全局卡片、按钮、工作区与侧边卡的刚性直角/刀切 `clip-path` 为非对称几何折角弧度（`--geo-shell-radius: 18px 5px 18px 6px`、`--geo-pill-radius: 11px 3px 11px 3px` 及胶囊芯片 `999px`），在保留 P3R 锐利速度感的同时消解方正生硬感；
  - 深化全站 Z 轴层级与光学景深：`PersonaBackdrop.vue` 拆分为三层景深（远景 `64px` 散景光斑、虚化棱镜与近景带投影的清透结晶），叠加磨砂深海玻璃（`backdrop-filter`）、顶部镜面高光线与多层扩散海渊阴影，覆盖记录页、审阅工作区、每日总结、镜子页、对话页（流线弧角气泡与面板）、账本、展览馆、记忆资产及设置页；
  - 手机记录页筛选改版：将原先遮挡半屏的「筛选记录」底部直角抽屉替换为筛选栏正下方的原地双轨横向胶囊条（`情绪` / `类型` 横滑胶囊轨，仅在存在自建标签时显隐 `标签` 轨，支持点选切换与实时清空），零遮罩且不挡下方卡片。

## 词典红点引导、镜子与探索对话入口及侧栏精简（2026-12-05）

- **桌面侧栏记录高亮精简**：保留 `RECORDS`（日常记录）位于首位与斜切蓝透高亮底板，移除冗余的「常用」胶囊角标。
- **个人词典待确认逐级红点引导**：存在 AI 提取的待确认词条时，串联全链路醒目红点提示：`BottomNav` 底栏「探索」红点 → `MobileExploreSheet` 抽屉「设置」红点（桌面侧栏同步保留设置项角标）→ `SettingsView` 分区导航 `05 LEXICON 个人词典` 红点及分组标题待确认计数 → `GlossaryLibrary`「待确认」筛选胶囊红点。
- **探索抽屉「对话」特殊横幅入口**：`MobileExploreSheet.vue` 将「对话」从 3 列图标格升级为位于塔罗/展览卡片下方的整行深海斜切高亮条（`DIALOGUE` 黄签 + 荧光青「聊聊 ↗」），其余 6 项实用功能保持整齐的 `3×2` 网格排布，面板高度仍收敛于 `50dvh` 内。
- **镜子舞台主卡直达对话**：桌面与手机端的 `MirrorStage` 主卡非按钮区域支持点击直接进入 `/chat` 对话页，并在操作区补充显式的「与镜子对话 ↗」入口，同时保留原有「查看完整画像 ↗」「留下第一条记录 ＋」按钮及移动端首屏紧凑高度。
- **P3R 定高战术随身听 HUD 播放器**：重做 `MusicWidget.vue` 与 `music-widget.css`，将播放器高度恒定锁定（桌面 `66px`、触控 `70px`），彻底消除展开/收起时上下推挤侧栏与探索抽屉的高度跳动；移除撞色的左半区大方图封面与方块唱针，改为深海斜切玻璃底座、`NOW PLAY / PAUSED / STANDBY` 状态标签与动态三柱声波条、右向平顺滑入左侧收起态的金属光盘旋钮、霓虹青斜切播放主钮以及贴底全宽进度滑轨；播放列表浮层同步升级为深海磨砂斜角浮窗。
- **实时响应式布局自恢复与顶部桌面切换按钮**：在 `usePresentationMode.js` 与 `MainLayout.vue` 中补充 `matchMedia('(max-width: 899px)')` 和 `ResizeObserver` 监听，并让「桌面/手机」快捷切换按钮回到与当前屏幕宽度一致的方向时自动还原为 `'auto'`，彻底避免来回切换后锁死覆盖模式而无法跟随浏览器窗口实时适配手机界面；同时将手机端的「切换到桌面布局」按钮移出探索抽屉（探索抽屉网格空位由「模型中心」补齐），通过独立组件 `MobileDesktopButton.vue` 统一融入各页顶部操作栏（记录、日历、镜子、账本、塔罗、展览馆、对话顶栏及 `PageMasthead` 共用视图），与「每日总结」同排对齐；并在强制桌面端 `<= 600px` 的 `64px` 极限窄侧栏内将播放器自动收拢为居中光盘圆标。
- **记录卡悬浮层级与柔和动效微调**：调整 `useCardMotion.js` 上浮位移（`-6px → -3px`）与缓动时长（`0.26s–0.30s`），并将 `.record-card:hover` 层级由 `3` 降为 `2`、将 `.record-layout:hover` 设为 `z-index: 4`、将 `.record-paper-label`（如 `JUST A MOMENT`）提升至 `z-index: 6` 且随悬浮同步上浮 `3px`，彻底避免悬停时卡片盖住角标。
- **愿望页与弹窗圆润分层**：为 `LedgerDialog.vue`、`LedgerPlanning.vue` 与 `ledger-planning.css` 增加 P3R 几何圆角（`18px 6px` / `999px` 胶囊状态签与进度轨），将愿望卡片升级为带内光层的深海玻璃/暖白纸卡；「许个愿望」与「新建周期账单」表单拆分为带序号角标的 `01/02/03` 圆角分组卡片，美化文件选择钮及输入聚焦环，并用自定义深海玻璃斜角日期组件 `P3DateInput.vue` 替换原生日期选择器弹窗。

