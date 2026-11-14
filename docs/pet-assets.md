# 桌宠素材

2026-11-14 第一版。用户给出八个角色及一张画风参考；使用内置 imagegen 统一生成为极简 Q 版半身。映射顺序以用户指定为准，不能按外观重新猜模型厂商。

## 文件与帧

素材在 `public/pets/`，每个角色一张透明 PNG。八套均为 1774 × 887，4 列 × 2 行等分正方形帧。角色 ID 为 `deepseek`、`gemini`、`claude`、`gpt`、`grok`、`glm`、`kimi`、`qwen`；文件名为 `{id}-expressions.png`。

| 帧 | 状态 | 外观 |
|---|---|---|
| 0 | idle | 默认待机 |
| 1 | blink | 眨眼 |
| 2 | thinking | 认真思考 |
| 3 | success | 完成开心 |
| 4 | shy | 害羞脸红 |
| 5 | pout | 鼓脸 |
| 6 | sad | 失败委屈 |
| 7 | sleep | 休息 |

CSS 按 `background-size: 400% 200%` 使用整图，不依赖临时截图或服务器生图。每帧的头部和胸口基线保持一致；点击与拖拽的 Q 弹动作用本地动画叠加，不额外调用模型。

生成提示词见 [PROMPTS.md](../public/pets/PROMPTS.md)；尺寸、帧序、透明背景检查结果及 SHA-256 在 [manifest.json](../public/pets/manifest.json)。原始输入图另存于三仓外的阶段备份目录，不作为运行时资源。

## 检查边界

八套均已直接查看生成图，核对半身、身份饰品、4×2 布局与八类表情；元数据核对为 32 位带 Alpha PNG，左上角透明。此检查不替代实际页面中的 128px 辨识度、切帧和交互截图验收；页面证据随功能验收记录保存。

## 红温与晕倒反应图集

2026-11-14 根据用户反馈，使用内置 imagegen 的透明编辑模式，以各角色原始八帧图集作为身份及画风参考，逐角色新增 `{id}-reactions.png`。原始图集不覆盖。八套均为 1254×1254、2 列×2 行、RGBA PNG，每帧 627×627；CSS 使用 `200% 200%`。

| 帧 | 状态 | 外观与使用 |
|---|---|---|
| 0 | annoyed | 轻微不满，按住开始时使用 |
| 1 | angry | 皱眉、明显脸红，中度按压 |
| 2 | overheated | 整脸红温、怒气符号和蒸汽，持续按压 |
| 3 | dizzy | 蚊香眼、吐舌/无力嘴及星星，飞行和落地短暂晕倒 |

这四种表情是实际绘制的素材，压扁/伸展/旋转仍由本地动画完成。提示词及八组输入输出列表见 [REACTION-PROMPTS.md](../public/pets/REACTION-PROMPTS.md)，尺寸、哈希和帧序见 [reactions-manifest.json](../public/pets/reactions-manifest.json)。运行时选择在 `petCatalog.js`，PNG/哈希/映射完整性由 `tests/pet-reactions.test.mjs` 检查。`src/utils/petFootprints.js` 保存各角色晕倒帧在 132px 下 Alpha≥16 的实际可见范围，供真实窗口碰撞使用；更新图集后必须重测该范围，`tests/browser/pet-play.mjs` 会从八套 PNG 实际像素独立计算并核对，再验证每次反弹确实贴边。

八套已逐图原生查看，另在浏览器核对全部 32 帧的小尺寸效果和透明角像素。总览 `.verify/pet-play/reaction-gallery.png`，实际红温/落地截图及 JSON 在 `.verify/pet-play/`，交互回归入口为 `tests/browser/pet-play.mjs`。

## 更新约定

更新图集时保持角色 ID、帧序、透明背景和等分布局；同步重算 manifest 中的哈希。新增表情需同时修改帧清单和前端状态映射。不要在网页载入时生成素材，也不要把 API 凭据写入提示词或清单。
