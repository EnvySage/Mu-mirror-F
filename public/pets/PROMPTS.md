# 桌宠图集生成提示词

生成方式：内置 imagegen，2026-11-14，真实透明背景。全部由用户提供的角色图和极简 Q 版风格图生成；DeepSeek 第一套作为后续七套的构图、线条和简化程度参考。没有使用其他模型或脚本绘制角色。

## 共用提示词

Use case: style-transfer. Create a production transparent sprite atlas for a small website pet. Image 1 is ONLY this character's identity; image 2 is the target minimal chibi drawing style; image 3 is the established DeepSeek atlas showing exact level of simplification and grid/framing consistency. DO NOT copy image 3's character, use image 1's identity. Extremely big round head and tiny half-body bust, thick dark clean outline, large simplified eyes, tiny mouth, flat solid colors, minimal cel shadows, simple hair masses, cute little hands.

OUTPUT exactly FOUR columns and TWO rows, eight equally sized SQUARE cells in one wide 2:1 landscape sheet. True transparent alpha background everywhere between/around busts, NO white tiles, no grid, no labels/text/watermarks. All eight busts centered identically with same head size, front-facing camera and chest baseline; do not cross cell boundaries, retain transparent padding.

Frame order top left to right: idle neutral slightly sleepy; blink closed eyes; thinking focused with little hand at chin; success happy open smile. Bottom left to right: shy blush hands at cheeks; adorable pout puffed cheeks; sad disappointed little face; peaceful sleeping closed eyes. Strong facial changes readable at 128px, SAME character costume and head silhouette across frames. No full body/legs, no detailed lace/embroidery, no realistic anime rendering, no elaborate gradients.

## 各角色身份约束

### DeepSeek

Image 1 is the DeepSeek blue-haired whale-maid character identity. Image 2 is the exact desired minimal chibi style, NOT a background. Transform into the flat, big round head, extremely simplified cute half-body/bust drawing style of image 2: very large blue eyes, tiny mouth, thick clean dark navy outline, simple solid color hair shapes, tiny rounded hands, minimal cel shadows and blush. Preserve blue long hair, whale-like ears, white frilly maid headband, and the little blue gem at collar. Use the same four-by-two frame order, identical head size and chest baseline. No full body or intricate lace; match the very simplified meme-like chibi reference.

### Gemini

Character is GEMINI: blue-purple fluffy hair, CAT ears, red/pink left eye and golden right eye, tiny star hair clip and collar star pendant, purple-and-white simplified magical maid collar. Preserve the cat ears and heterochromia in every open-eye frame. NOT blue whale ears. No large floating stars outside cells.

### Claude

Character is CLAUDE: long orange/ginger hair, warm amber eyes, distinctive small sunflower/daisy hair ornament with black bow at one side, cream high collar and orange-and-black ribbon, little closed brown book near chest as a simple shape. Preserve orange hair and flower across all frames. Human ears, no animal ears.

### GPT

Character is GPT as explicitly assigned by user: WHITE/SILVER hair, two short pale ridged DRAGON HORNS, pale violet eyes, small white rosette hair clip, white and light lavender collar, tiny simplified lavender wing tips near sides of chest. Preserve two dragon horns and white hair in all frames. No blue whale maid headband, no huge wings, no floating companion.

### Grok

Character is GROK as user assigned: BLONDE twin-tail hair, bright BLUE eyes, tiny black-and-gold crown, small bat-wing hair ornaments and black ribbon bows, black gothic high collar with red lining and gold central pendant. Preserve blonde hair, crown, bat accessories, black/red/gold outfit in all frames. Omit giant axe, lower body and full dress. Face is adorable and playful, never threatening.

### GLM

Character is GLM: BLACK long hair, dark grey violet eyes, white frilly maid headband, black hair bow with one tiny white Z letter as its identity insignia, black-and-white maid collar with a small blue crystal. Optional tiny closed black book at lower chest. Preserve black hair, small Z ornament and blue accents in all frames. No blue whale ears, no animal ears. Tiny Z insignia is allowed, no other lettering.

### Kimi

Character is KIMI: SILVER white softly wavy hair, lavender eyes, white maid headband, navy blue hair bow with a tiny silver crescent MOON and one tiny white K insignia; navy-and-white capelet/collar with one small K pendant. Keep moon and K ornament compact within silhouette. Preserve silver hair and navy accents in every frame. No dragon horns, no blue whale ears. Tiny K insignia is allowed, no other lettering. No prism beam or musical symbols outside the bust.

### Qwen

Character is QWEN as user assigned: BLUE/PERIWINKLE long hair with a distinctive side BRAID, violet eyes, small navy Chinese-style tilted headpiece with a white floral star emblem, navy and white Chinese high collar and little gold tassel. A tiny folded/part-open blue fan near lower chest. Preserve side braid, Chinese ornament and fan identity, simplified into a few bold shapes. No whale ears, no dragon horns, no maid headband, no elaborate dress embroidery.
