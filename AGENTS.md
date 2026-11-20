# Mu-mirror-F

Vue 前端通过 Java 后端的 REST API 提供桌面和移动端界面。

- 跨端状态见同级后端仓库的 [项目进度](../Mu-mirror-B/docs/PROGRESS.md)。本仓启动和构建见 [README](README.md)，界面规范见 [Blue hour 改版说明](docs/ui-redesign.md)。
- 写新组件或规则前先找现有实现。业务 API 复用 [请求封装](src/api/request.js)，其中统一处理认证和响应字段转换。
- pre-commit 对超过约 20KB 的文本文件给出提醒；按职责评估是否拆分。高风险改动仍须同步维护文档。
- 新克隆后运行 `git config core.hooksPath .githooks` 启用钩子。
- 新增页面时在 [路由](src/router/index.js) 登记视图、移动标题和转场文字，并检查桌面与移动端入口。
- 涉及记录审核时先读 [记录流程](docs/record-workflow.md)，记录保存、AI 整理和后续记忆授权各有独立语义。

## 成就素材维护

| 规则 | 由什么检查 |
| --- | --- |
| 蚀刻章成图的英文逐枚对应目录名称，不能整套统一写成品牌名。 | `tests/achievement-sets.test.mjs` 检查目录英文唯一性和图集完整性；成图文字必须按 `docs/achievement-art-manifest.json` 人工逐套核对，并附实际界面截图。目录测试不代替成图文字校对。 |
| 成就页筛选默认收起；详情采用紧凑档案与分段显影，避免大章面瞬间弹出。 | 浏览器验证初始隐藏、展开/收起保留条件，以及桌面、手机、矮屏详情和打开动画；截图保存在 `.verify/achievement-geometry/`。 |

## 桌宠碰撞维护

| 规则 | 由什么检查 |
| --- | --- |
| 弹射必须让可见立绘触达真实窗口边缘后再反射，缓动只改变速度；不能用随机中途控制点或带菜单留白的容器代替碰撞。 | `tests/pet-play.test.mjs` 检查直线飞行、法向反射和无跳点落地；`tests/browser/pet-play.mjs` 从实际 PNG 像素核对八角色轮廓，并逐帧检查每次反弹贴边，保存真实接触帧截图。 |

## 对话顺序维护

- `tests/browser/chat-stream.mjs` 验证没有今日会话时的首发、连续回复、刷新时乱序的历史和旧消息。修改消息顺序时从对话页面跑这些检查。

## 文档维护契约

- **单一来源**：跨端状态写 B 仓 `docs/PROGRESS.md`；本仓启动/构建写 `README.md`；界面规范写 `docs/ui-redesign.md`；记录流程写 `docs/record-workflow.md`；成就素材写 `docs/achievement-*.md`。
- **同一提交更新**：改 API、路由、store、构建配置、`.env.example` 或用户可见行为时，必须在同一提交更新对应文档。
- **禁止文档泛滥**：不新建平行的“进度/现状/总结”文档；一次性验证记录完成即移入 `docs/archive/`。
- **提交门禁**：pre-commit 会拦截“高风险改动但没有文档改动”的提交；紧急情况用 `SKIP_DOC_CHECK=1`，并在提交说明里写明原因。
