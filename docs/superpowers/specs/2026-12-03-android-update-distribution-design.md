# Android APK 更新分发设计

日期：2026-12-03
状态：已确认，待实施
涉及仓库：`Mu-mirror-F`（前端与 Android 工程）、服务器配置（Lightsail）、发布脚本

## 1. 背景与目标

Mu-mirror 目前只有 2026-11-20 构建的 debug APK（`versionCode 9` / `versionName 1.0.8`），既没有正式签名，也没有分发渠道。用户安装后无法感知新版本。

目标：

- 提供一个可长期使用的 APK 下载地址。
- 应用启动或回到前台时检查新版本，有新版本时提示并提供下载入口。
- 发版流程可重复执行，不依赖手工改名和手工上传。
- 不引入 FCM、厂商推送或第三方 OTA 插件。

## 2. 已确认的边界

| 项 | 决定 |
|---|---|
| 更新提示方式 | 应用内检查 + 提示，跳系统浏览器下载 |
| 托管位置 | AWS Lightsail（`16.176.0.145`）上的云盘存储目录，由 Caddy 公开发布 |
| 下载域名 | `xianshen-drive.duckdns.org`（`xianshen.xyz` 已过期） |
| 版本清单 | 静态 `latest.json`，与 APK 同目录 |
| 防刷 | 不可猜文件名 + AWS 账单告警，不做鉴权 |
| 签名 | 新建 release keystore；现有 debug APK 需卸载重装 |
| 原生插件 | 不新增；使用 Web API 与 `window.Capacitor` 判断平台 |

明确不做：真系统推送、自动下载安装、灰度发布、强制更新、最低支持版本。

## 3. 架构

```
Mu-mirror-F (Vite + Vue3 + Capacitor)
   │ 启动/回前台，节流 6h
   ▼
GET https://xianshen-drive.duckdns.org/download/latest.json
   │ versionCode > 本机 versionCode
   ▼
UpdateNotice 弹窗 → 系统浏览器打开 APK URL → Android 安装器
```

服务器侧：

```
Caddy (xianshen-drive.duckdns.org)
   /drive/*    → FileBrowser 127.0.0.1:8090（原有）
   /download/* → file_server，root /srv/filebrowser/files/mirror-apk
```

存储目录位于 FileBrowser 根目录下，云盘界面仍可查看和管理；Caddy 通过 `filebrowser` 组获得只读权限。

## 4. 版本清单格式

`/download/latest.json`：

```json
{
  "versionCode": 10,
  "versionName": "1.0.9",
  "url": "https://xianshen-drive.duckdns.org/download/mirror-1.0.9-a7f3c2.apk",
  "notes": ["日记回顾工作区", "移动端筛选改版"],
  "publishedAt": "2026-12-03T10:00:00Z"
}
```

客户端校验规则：

- `versionCode` 必须是正整数，否则忽略整个清单。
- `url` 必须是 `https:`，且主机名必须是 `xianshen-drive.duckdns.org`，否则不展示下载按钮。
- `notes` 必须是字符串数组，缺省时显示「有新版本可用」。
- 清单拉取失败、超时、JSON 非法、网络离线：静默失败，不提示，不重试。

## 5. 前端实现

### 5.1 版本注入

`vite.config.js` 增加一个内联插件，在构建时读取 `android/app/build.gradle` 中的 `versionCode` 和 `versionName`，通过 `define` 注入：

- `__APP_VERSION_CODE__`
- `__APP_VERSION_NAME__`

失败时构建报错，避免出现 `undefined` 版本号。版本唯一来源仍是 `build.gradle`。

### 5.2 更新检查 composable

新增 `src/composables/useAppUpdate.js`：

- 只在 `window.Capacitor?.isNativePlatform?.()` 为真时启用。
- 触发点：`onMounted` 一次；`document.visibilitychange` 变为 visible 时一次。
- 节流：`localStorage` 键 `mirror.appUpdate.lastCheckAt`，距上次检查不足 6 小时直接返回。
- 请求：`fetch(URL, { cache: 'no-store', signal: AbortSignal.timeout(8000) })`。
- 若 `latest.versionCode > __APP_VERSION_CODE__` 且不等于 `mirror.appUpdate.dismissedVersionCode`，返回待提示的清单。
- 「稍后」写入 `mirror.appUpdate.dismissedVersionCode`，同版本不再提示；出现更高版本重新提示。
- 所有异常吞掉并 `console.warn`，不影响应用主流程。

### 5.3 弹窗组件

新增 `src/components/organisms/UpdateNotice.vue`：

- 沿用项目既有弹窗视觉（遮罩 + 卡片），不引入 UI 库。
- 展示：`versionName`、`notes` 列表、「稍后」、「下载更新」。
- 「下载更新」调用 `window.open(url, '_system')`；若返回 null 则退回 `location.href = url`。
- 打开前再次校验 URL。
- 组件在 `App.vue` 中挂载，与登录流程、路由无关。

### 5.4 首页版本展示（可选，不阻塞）

设置页「关于」中展示当前 `versionName`，直接使用注入常量。若现有设置页结构不适合，本次跳过。

## 6. 服务端变更

### 6.1 目录与权限

```bash
sudo mkdir -p /srv/filebrowser/files/mirror-apk
sudo chown filebrowser:filebrowser /srv/filebrowser/files/mirror-apk
sudo chmod 755 /srv/filebrowser/files/mirror-apk
sudo usermod -aG filebrowser caddy
sudo systemctl restart caddy
```

注意：`/srv/filebrowser/files` 当前是 `750 filebrowser:filebrowser`，未把 caddy 加入组之前 Caddy 无法读取，且 `caddy validate` 不会报错，只有实际请求 403。

### 6.2 Caddy 配置

修改 `/etc/caddy/conf.d/duckdns.caddy` 中 `xianshen-drive.duckdns.org` 站点块，保留原有 `/drive` 处理，新增 `/download` 处理：

```caddyfile
@download path /download /download/*
handle @download {
    root * /srv/filebrowser/files/mirror-apk
    file_server
    header Access-Control-Allow-Origin "*"

    @manifest path *.json
    header @manifest Cache-Control "no-store"

    @apk path *.apk
    header @apk Cache-Control "public, max-age=31536000, immutable"
}
```

修改前备份原文件；用 `caddy validate` 校验后 `caddy reload`。

`/download`（无斜杠）返回 302 到 `/download/latest.json` 或 404 均可，优先 302 方便排查。

### 6.3 发布目录约定

- APK 文件名：`mirror-<versionName>-<6位hex>.apk`。
- `latest.json` 始终指向当前版本。
- 保留最近 3 个 APK，更早的删除。

## 7. 发布流程

新增 `scripts/release-android.mjs`，在本机执行：

1. 读取 `android/app/build.gradle` 的 `versionCode` / `versionName`。
2. 执行 `npm run build:android`。
3. 执行 `android/gradlew assembleRelease`，签名配置来自 `android/keystore.properties`（不入库）。
4. 取 `android/app/build/outputs/apk/release/app-release.apk`，计算 6 位随机串并重命名。
5. 上传到服务器临时目录，再 `sudo install` 到 `/srv/filebrowser/files/mirror-apk/`。
6. 上传完成后原子替换 `latest.json`（写临时文件再 `mv`）。
7. 删除除最近 3 个外的旧 APK。
8. 输出最终下载 URL 和 `latest.json` 内容。

脚本失败时必须在第 5 步前中止，避免新 APK 已上传而清单未更新或被提前更新。

## 8. 签名

- 生成 `mirror-release.jks`，保存在仓库外目录，`keystore.properties` 记录路径和密码并加入 `.gitignore`。
- `build.gradle` 增加 `signingConfigs.release`，release 构建引用它；缺少配置文件时明确报错。
- keystore 和密码备份到云盘，并在密码管理器中保存。
- 一旦丢失，已安装用户无法再升级，只能卸载重装。

## 9. 错误处理

| 场景 | 行为 |
|---|---|
| 清单 404 / 网络失败 / 超时 | 静默，下次回前台再试 |
| JSON 非法或 `versionCode` 非正整数 | 忽略清单 |
| URL 非 https 或域名不符 | 不显示下载按钮，只显示提示 |
| `window.open` 被拦截 | 退回 `location.href` |
| 用户点「稍后」 | 记录版本号，同版本不再提示 |
| 节流期间重复触发 | 直接返回 |

## 10. 测试

单测（`node --test tests/appUpdate.test.mjs`）：

- 版本比较：本机 10 / 远端 10、11、9。
- 节流：刚检查过不再检查；超过 6 小时重新检查。
- 清单解析：合法、缺字段、类型错误、URL 域名不符。
- 「稍后」后同版本不提示，更高版本提示。

手工验证：

- 服务器 `curl -I` 两个 URL，确认 200 与 `Access-Control-Allow-Origin`。
- 真机：无网启动不崩；同版本不提示；把 `latest.json` 临时改大 versionCode 后回前台弹窗；点「下载更新」跳浏览器。
- 安装新 APK 后再次启动，不再提示。

## 11. 上线顺序

1. 生成 keystore 与 `keystore.properties`，改 `build.gradle` 签名配置。
2. 版本升到 `1.0.9` / `10`。
3. 实现前端版本注入、`useAppUpdate`、`UpdateNotice`。
4. 服务器建目录、加权限、改 Caddy 并 reload。
5. 实现发布脚本，构建并上传首个 release APK。
6. 手机卸载旧 debug APK，安装新 APK 验证。
7. 提交并推送 `ai` 分支；是否合入 `main` 走既有发布流程，另行决定。

## 12. 风险

- **keystore 丢失**：不可恢复，必须备份。
- **Lightsail 出站流量**：47 MB/次，超出套餐按量计费；需在控制台设置账单告警。
- **DuckDNS 无 SLA**：域名或解析故障时检查静默失败，不影响应用主流程，但用户收不到更新提示。
- **国内到 Sydney 链路**：下载速度受 RTT 和丢包影响；若体验差，后续可改为阿里云静态托管，客户端只需换 `latest.json` 中的 URL。
