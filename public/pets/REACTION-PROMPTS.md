# 新增红温与晕倒图集

2026-11-14，使用内置 imagegen、透明背景编辑模式。每个角色独立生成一张 2×2 图集，以本角色原始图集作身份及画风参考，不修改原始八帧素材。

帧序：annoyed、angry、overheated、dizzy；从左到右、从上到下。

## 共用提示词

Use case: identity-preserve. Edit the attached reference atlas into a NEW transparent reaction sprite sheet for the EXACT SAME character. Reference is identity, palette and drawing style only, do not reproduce its 8-frame layout. Output one SQUARE PNG, exactly 2 columns x 2 rows, FOUR equal square cells, no cell borders or background or text. Each cell contains one complete HALF-BODY minimal chibi bust, oversized head, thick clean dark outline, simple flat cel shading. All four busts must have identical scale, same frontal pose, same hair, costume, accessories, identical head centre and chest baseline, with transparent padding around the full silhouette. Keep the exact character identity and cute simple face of the reference. Do NOT vertically squash the art (the app animates that). Reading order MUST be: top-left annoyed: eyebrows slightly down, puffed cheeks, faint pink cheek warmth; top-right angry: brows sharply down, pout, broad visibly red blush across cheeks and nose; bottom-left overheated furious: cute comic red-hot face, strong coral-red facial flush up to forehead, tiny cartoon anger vein and steam puffs above head, narrowed eyes, NOT a smile; bottom-right dizzy/fainted: spiral eyes, little wobbly mouth or tiny tongue, slack posture and 2 tiny orbiting stars, face normal colour again. A comic harmless dizzy expression, no injury. Only facial emotion and tiny emotion symbols vary; preserve the reference outfit/hair, do not add hands or new props. No writing, no captions, no panels, no checkerboard, no white matte, no shadows behind sprites. True transparent alpha background.

每次调用追加：`Character identity: {id}; use ONLY the character in this reference.`

## 输入和输出

- deepseek: `deepseek-expressions.png` → `deepseek-reactions.png`
- gemini: `gemini-expressions.png` → `gemini-reactions.png`
- claude: `claude-expressions.png` → `claude-reactions.png`
- gpt: `gpt-expressions.png` → `gpt-reactions.png`
- grok: `grok-expressions.png` → `grok-reactions.png`
- glm: `glm-expressions.png` → `glm-reactions.png`
- kimi: `kimi-expressions.png` → `kimi-reactions.png`
- qwen: `qwen-expressions.png` → `qwen-reactions.png`

