# Android APK 更新分发实施计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 让已安装的 Mirror Android 应用能发现新版本，并从 Lightsail 公开地址下载签名的 release APK。

**Architecture:** Vue 侧用纯函数模块判断版本与清单，composable 在启动/回前台时节流拉取静态 `latest.json`，弹窗引导用户跳系统浏览器下载。服务器用 Caddy 把云盘目录公开为 `/download/*`。发布脚本负责构建、签名、上传和切换清单。

**Tech Stack:** Vue 3、Vite、Capacitor 8、Node `node:test`、Gradle、Caddy、OpenSSH。

**Spec:** `docs/superpowers/specs/2026-12-03-android-update-distribution-design.md`

## Global Constraints

- 版本唯一来源是 `android/app/build.gradle`，本次升到 `versionCode 10` / `versionName "1.0.9"`。
- 不新增 npm/native 插件，不接 FCM，不做自动安装。
- 清单与 APK 域名只能是 `xianshen-drive.duckdns.org`，协议必须是 `https:`。
- 下载路径：`https://xianshen-drive.duckdns.org/download/`。
- 服务器目录：`/srv/filebrowser/files/mirror-apk/`，由 FileBrowser 与 Caddy 共享。
- 前端的更新检查只在 `window.Capacitor.isNativePlatform()` 为真时运行。
- 改构建配置或用户可见行为时，同一提交更新 `docs/deploy.md`。
- 测试统一用 `npm test`（`node --test tests/*.test.js tests/*.test.mjs`）。

---

### Task 1: 构建时注入版本号

**Files:**
- Create: `build/appVersion.js`
- Modify: `vite.config.js`
- Test: `tests/appVersion.test.mjs`

**Interfaces:**
- Produces: `parseGradleVersion(source) -> { versionCode: number, versionName: string }`；默认导出 Vite 插件 `appVersion()`。
- Injects: `__APP_VERSION_CODE__`（number 字面量）、`__APP_VERSION_NAME__`（字符串字面量）。

- [ ] **Step 1: 写失败测试**

```js
import test from 'node:test'
import assert from 'node:assert/strict'
import { parseGradleVersion } from '../build/appVersion.js'

test('parses versionCode and versionName from build.gradle', () => {
  const parsed = parseGradleVersion('versionCode 10\n        versionName "1.0.9"')
  assert.deepEqual(parsed, { versionCode: 10, versionName: '1.0.9' })
})

test('rejects a build.gradle without both fields', () => {
  assert.throws(() => parseGradleVersion('versionCode 10'))
  assert.throws(() => parseGradleVersion('versionName "1.0.9"'))
})
```

- [ ] **Step 2: 运行确认失败**

Run: `node --test tests/appVersion.test.mjs`
Expected: FAIL，`Cannot find module '../build/appVersion.js'`

- [ ] **Step 3: 实现**

`build/appVersion.js`：

```js
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

export function parseGradleVersion(source) {
  const code = source.match(/\bversionCode\s+(\d+)\b/)
  const name = source.match(/\bversionName\s+["']([^"']+)["']/)
  if (!code || !name) throw new Error('android/app/build.gradle must define versionCode and versionName')
  return { versionCode: Number(code[1]), versionName: name[1] }
}

export default function appVersion() {
  return {
    name: 'mirror-app-version',
    config() {
      const path = fileURLToPath(new URL('../android/app/build.gradle', import.meta.url))
      const { versionCode, versionName } = parseGradleVersion(readFileSync(path, 'utf8'))
      return {
        define: {
          __APP_VERSION_CODE__: String(versionCode),
          __APP_VERSION_NAME__: JSON.stringify(versionName),
        },
      }
    },
  }
}
```

`vite.config.js` 增加导入和插件：

```js
import appVersion from './build/appVersion.js'
// plugins 数组
plugins: [
  vue(),
  pdfResources(),
  appVersion(),
  mode === 'android' && androidArt(),
],
```

- [ ] **Step 4: 运行确认通过**

Run: `node --test tests/appVersion.test.mjs && npm run build`
Expected: 测试 PASS，构建成功。

- [ ] **Step 5: 提交**

```bash
git add build/appVersion.js vite.config.js tests/appVersion.test.mjs
git commit -m "feat(android): inject app version at build time"
```

---

### Task 2: 更新检查纯逻辑

**Files:**
- Create: `src/appUpdate/core.js`
- Test: `tests/appUpdate.test.mjs`

**Interfaces:**
- Produces:
  - `UPDATE_MANIFEST_URL`、`UPDATE_HOST`、`CHECK_INTERVAL_MS`
  - `normalizeManifest(raw) -> null | { versionCode, versionName, url, notes: string[], publishedAt }`
  - `isUpdateAvailable(localCode, manifest) -> boolean`
  - `isUrlAllowed(value) -> boolean`
  - `shouldCheck(now, lastCheckAt, interval?) -> boolean`
  - `isDismissed(manifest, dismissedCode) -> boolean`

- [ ] **Step 1: 写失败测试**

```js
import test from 'node:test'
import assert from 'node:assert/strict'
import { normalizeManifest, isUpdateAvailable, isUrlAllowed, shouldCheck, isDismissed, CHECK_INTERVAL_MS } from '../src/appUpdate/core.js'

const valid = {
  versionCode: 11,
  versionName: '1.0.10',
  url: 'https://xianshen-drive.duckdns.org/download/mirror-1.0.10-abcdef.apk',
  notes: ['a', 2, ' b '],
  publishedAt: '2026-12-03T10:00:00Z',
}

test('normalizes a valid manifest and keeps only string notes', () => {
  assert.deepEqual(normalizeManifest(valid), {
    versionCode: 11,
    versionName: '1.0.10',
    url: valid.url,
    notes: ['a', 'b'],
    publishedAt: '2026-12-03T10:00:00Z',
  })
})

test('rejects malformed manifests', () => {
  assert.equal(normalizeManifest(null), null)
  assert.equal(normalizeManifest({ ...valid, versionCode: '11' }), null)
  assert.equal(normalizeManifest({ ...valid, versionCode: 0 }), null)
  assert.equal(normalizeManifest({ ...valid, versionName: '' }), null)
  assert.equal(normalizeManifest({ ...valid, url: 'http://xianshen-drive.duckdns.org/a.apk' }), null)
  assert.equal(normalizeManifest({ ...valid, url: 'https://evil.example/a.apk' }), null)
  assert.equal(normalizeManifest({ ...valid, url: 'https://xianshen-drive.duckdns.org@evil.example/a.apk' }), null)
})

test('compares local and remote versionCode', () => {
  const manifest = normalizeManifest(valid)
  assert.equal(isUpdateAvailable(10, manifest), true)
  assert.equal(isUpdateAvailable(11, manifest), false)
  assert.equal(isUpdateAvailable(12, manifest), false)
  assert.equal(isUpdateAvailable(10, null), false)
})

test('allows only https on the configured host', () => {
  assert.equal(isUrlAllowed(valid.url), true)
  assert.equal(isUrlAllowed('https://xianshen-drive.duckdns.org/'), true)
  assert.equal(isUrlAllowed('https://XIANSHEN-DRIVE.DUCKDNS.ORG/a.apk'), true)
  assert.equal(isUrlAllowed('http://xianshen-drive.duckdns.org/a.apk'), false)
  assert.equal(isUrlAllowed('https://evil.example/a.apk'), false)
  assert.equal(isUrlAllowed('not a url'), false)
})

test('throttles checks for six hours and recovers from a future timestamp', () => {
  const now = 1_000_000_000_000
  assert.equal(shouldCheck(now, 0), true)
  assert.equal(shouldCheck(now, now - CHECK_INTERVAL_MS + 1), false)
  assert.equal(shouldCheck(now, now - CHECK_INTERVAL_MS), true)
  assert.equal(shouldCheck(now, now + 60_000), true)
  assert.equal(shouldCheck(now, Number.NaN), true)
})

test('dismissal only suppresses the same version', () => {
  const manifest = normalizeManifest(valid)
  assert.equal(isDismissed(manifest, 11), true)
  assert.equal(isDismissed(manifest, 10), false)
  assert.equal(isDismissed(null, 11), false)
})
```

- [ ] **Step 2: 运行确认失败**

Run: `node --test tests/appUpdate.test.mjs`
Expected: FAIL，模块不存在。

- [ ] **Step 3: 实现**

`src/appUpdate/core.js`：

```js
export const UPDATE_HOST = 'xianshen-drive.duckdns.org'
export const UPDATE_MANIFEST_URL = `https://${UPDATE_HOST}/download/latest.json`
export const CHECK_INTERVAL_MS = 6 * 60 * 60 * 1000

export function isUrlAllowed(value) {
  try {
    const url = new URL(value)
    return url.protocol === 'https:' && url.hostname.toLowerCase() === UPDATE_HOST
  } catch {
    return false
  }
}

export function normalizeManifest(raw) {
  if (!raw || typeof raw !== 'object') return null
  const { versionCode } = raw
  if (!Number.isInteger(versionCode) || versionCode <= 0) return null
  if (typeof raw.versionName !== 'string' || !raw.versionName.trim()) return null
  if (!isUrlAllowed(raw.url)) return null
  const notes = Array.isArray(raw.notes)
    ? raw.notes.filter(note => typeof note === 'string' && note.trim()).map(note => note.trim())
    : []
  return {
    versionCode,
    versionName: raw.versionName.trim(),
    url: raw.url,
    notes,
    publishedAt: typeof raw.publishedAt === 'string' ? raw.publishedAt : '',
  }
}

export function isUpdateAvailable(localCode, manifest) {
  return Boolean(manifest) && Number.isInteger(localCode) && manifest.versionCode > localCode
}

export function shouldCheck(now, lastCheckAt, interval = CHECK_INTERVAL_MS) {
  if (!Number.isFinite(now)) return false
  if (!Number.isFinite(lastCheckAt) || lastCheckAt <= 0) return true
  if (lastCheckAt > now) return true
  return now - lastCheckAt >= interval
}

export function isDismissed(manifest, dismissedCode) {
  return Boolean(manifest) && dismissedCode === manifest.versionCode
}
```

- [ ] **Step 4: 运行确认通过**

Run: `node --test tests/appUpdate.test.mjs`
Expected: 6 个测试全部 PASS。

- [ ] **Step 5: 提交**

```bash
git add src/appUpdate/core.js tests/appUpdate.test.mjs
git commit -m "feat(android): add version manifest checks"
```

---

### Task 3: 检查 composable、更新弹窗与挂载

**Files:**
- Create: `src/appUpdate/useAppUpdate.js`
- Create: `src/components/organisms/UpdateNotice.vue`
- Modify: `src/App.vue`

**Interfaces:**
- Consumes: `core.js` 全部导出；注入常量 `__APP_VERSION_CODE__`。
- Produces: `useAppUpdate() -> { pending, dismiss }`，`pending` 为 Vue ref（清单或 null）；`UpdateNotice` 接收 `manifest` 并 emit `close`。

- [ ] **Step 1: 实现 composable**

`src/appUpdate/useAppUpdate.js`：

```js
import { onBeforeUnmount, onMounted, ref } from 'vue'
import {
  CHECK_INTERVAL_MS, UPDATE_MANIFEST_URL,
  isDismissed, isUpdateAvailable, normalizeManifest, shouldCheck,
} from './core'

const LAST_CHECK_KEY = 'mirror.appUpdate.lastCheckAt'
const DISMISSED_KEY = 'mirror.appUpdate.dismissedVersionCode'

function isNative() {
  return Boolean(globalThis.window?.Capacitor?.isNativePlatform?.())
}

export function useAppUpdate() {
  const pending = ref(null)
  let running = false

  async function check() {
    if (running || !isNative()) return
    running = true
    try {
      const storage = globalThis.localStorage
      const now = Date.now()
      const lastCheckAt = Number(storage.getItem(LAST_CHECK_KEY))
      if (!shouldCheck(now, lastCheckAt)) return
      const response = await fetch(UPDATE_MANIFEST_URL, {
        cache: 'no-store',
        signal: AbortSignal.timeout(8000),
      })
      if (!response.ok) return
      const manifest = normalizeManifest(await response.json())
      storage.setItem(LAST_CHECK_KEY, String(now))
      if (!manifest || !isUpdateAvailable(__APP_VERSION_CODE__, manifest)) return
      if (isDismissed(manifest, Number(storage.getItem(DISMISSED_KEY)))) return
      pending.value = manifest
    } catch (error) {
      console.warn('[app-update] check failed', error)
    } finally {
      running = false
    }
  }

  function dismiss() {
    if (pending.value) {
      globalThis.localStorage.setItem(DISMISSED_KEY, String(pending.value.versionCode))
    }
    pending.value = null
  }

  function onVisibility() {
    if (!globalThis.document?.hidden) check()
  }

  onMounted(() => {
    check()
    globalThis.document?.addEventListener('visibilitychange', onVisibility)
  })
  onBeforeUnmount(() => {
    globalThis.document?.removeEventListener('visibilitychange', onVisibility)
  })

  return { pending, dismiss }
}
```

注意：`LAST_CHECK_KEY` 只在成功拿到并解析响应后写入，失败时下次回前台会重试。

- [ ] **Step 2: 实现弹窗**

`src/components/organisms/UpdateNotice.vue`：

```vue
<script setup>
import { isUrlAllowed } from '@/appUpdate/core'
const props = defineProps({ manifest: { type: Object, required: true } })
const emit = defineEmits(['close'])
function update() {
  const url = props.manifest?.url
  if (!isUrlAllowed(url)) return
  const opened = window.open(url, '_system')
  if (!opened) window.location.href = url
  emit('close')
}
</script>

<template>
  <Teleport to="body">
    <dialog class="update-notice" open aria-label="发现新版本" @cancel.prevent="emit('close')">
      <div class="paper">
        <header><h2>发现新版本 {{ manifest.versionName }}</h2></header>
        <ul v-if="manifest.notes.length">
          <li v-for="note in manifest.notes" :key="note">{{ note }}</li>
        </ul>
        <p v-else>有新版本可用。</p>
        <footer>
          <button type="button" class="later" @click="emit('close')">稍后</button>
          <button type="button" class="update" @click="update">下载更新</button>
        </footer>
      </div>
    </dialog>
  </Teleport>
</template>

<style scoped>
.update-notice{position:fixed;inset:0;margin:auto;width:min(100% - 32px,480px);max-width:none;padding:0;border:1px solid #9ebcef;background:var(--card);color:var(--night);box-shadow:7px 8px 0 #1762ff,0 24px 80px #02091f66}
.update-notice::backdrop{background:#020a2cbf;backdrop-filter:blur(5px)}
.paper{padding:20px 22px 22px}
h2{margin:0 0 14px;font-size:21px;line-height:1.4;font-weight:900;letter-spacing:-.04em}
ul{margin:0 0 18px;padding-left:20px;line-height:1.7}
footer{display:flex;justify-content:flex-end;gap:10px}
button{min-height:44px;padding:0 18px;border:1px solid #7796d37a;font-weight:700}
.later{background:transparent}
.update{background:var(--night);color:var(--cyan)}
</style>
```

- [ ] **Step 3: 挂载到 App.vue**

```vue
<script setup>
import { provide, ref } from 'vue'
import LoginEntrance from '@/components/organisms/LoginEntrance.vue'
import UpdateNotice from '@/components/organisms/UpdateNotice.vue'
import { useAppUpdate } from '@/appUpdate/useAppUpdate'
import { loginEntranceKey } from '@/motion/loginEntrance'

const { pending, dismiss } = useAppUpdate()
const scene = ref(null)
const entrance = ref(null)
const entering = ref(false)
provide(loginEntranceKey, navigate => entrance.value ? entrance.value.enter(navigate) : navigate())
</script>

<template>
  <div ref="scene" class="app-scene" :inert="entering"><RouterView /></div>
  <LoginEntrance ref="entrance" :scene="scene" @active="entering = $event" />
  <UpdateNotice v-if="pending" :manifest="pending" @close="dismiss" />
</template>
```

- [ ] **Step 4: 构建与测试**

Run: `npm test && npm run build`
Expected: 全部 PASS，web 构建成功（web 环境不触发检查）。

- [ ] **Step 5: 提交**

```bash
git add src/appUpdate/useAppUpdate.js src/components/organisms/UpdateNotice.vue src/App.vue
git commit -m "feat(android): prompt for available app updates"
```

---

### Task 4: 服务器目录、权限与 Caddy

**Files:**
- Modify (server): `/etc/caddy/conf.d/duckdns.caddy`

**Interfaces:**
- Produces: `GET https://xianshen-drive.duckdns.org/download/<file>` 返回静态文件并带 `Access-Control-Allow-Origin: *`。

- [ ] **Step 1: 建目录与权限**

```bash
ssh lightsail 'sudo mkdir -p /srv/filebrowser/files/mirror-apk \
  && sudo chown filebrowser:filebrowser /srv/filebrowser/files/mirror-apk \
  && sudo chmod 755 /srv/filebrowser/files/mirror-apk \
  && sudo usermod -aG filebrowser caddy \
  && sudo systemctl restart caddy'
ssh lightsail 'sudo -u caddy test -r /srv/filebrowser/files && echo readable'
```

Expected: 输出 `readable`。

- [ ] **Step 2: 备份并修改 Caddy**

```bash
ssh lightsail 'sudo cp /etc/caddy/conf.d/duckdns.caddy /etc/caddy/conf.d/duckdns.caddy.bak-$(date +%Y%m%d-%H%M%S)'
```

在 `xianshen-drive.duckdns.org { ... }` 块内、`@drive` 匹配器之前插入：

```caddyfile
	handle_path /download/* {
		root * /srv/filebrowser/files/mirror-apk
		file_server
		header Access-Control-Allow-Origin "*"
		@manifest path *.json
		header @manifest Cache-Control "no-store"
		@apk path *.apk
		header @apk Cache-Control "public, max-age=31536000, immutable"
	}
```

- [ ] **Step 3: 校验并重载**

```bash
ssh lightsail 'sudo caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile && sudo systemctl reload caddy'
```

Expected: `Valid configuration`。

- [ ] **Step 4: 验证（先放测试文件）**

```bash
ssh lightsail 'echo "{\"versionCode\":10}" | sudo tee /srv/filebrowser/files/mirror-apk/latest.json >/dev/null && sudo chown filebrowser:filebrowser /srv/filebrowser/files/mirror-apk/latest.json'
curl -sS -D - -o /dev/null https://xianshen-drive.duckdns.org/download/latest.json
```

Expected: `HTTP/2 200`，`access-control-allow-origin: *`，`cache-control: no-store`。

- [ ] **Step 5: 记录**

服务器变更不产生仓库提交；把实际配置与命令补进 `docs/deploy.md`（与 Task 6 同提交）。

---

### Task 5: Release 签名与版本号

**Files:**
- Modify: `android/app/build.gradle`
- Modify: `.gitignore`
- Create (不入库): `android/keystore.properties`、`E:/project/mirror/secrets/mirror-release.jks`

**Interfaces:**
- Produces: `assembleRelease` 产出已签名的 `android/app/build/outputs/apk/release/app-release.apk`。

- [ ] **Step 1: 升版本号**

`android/app/build.gradle` 改为：

```groovy
versionCode 10
versionName "1.0.9"
```

- [ ] **Step 2: 生成 keystore**

```bash
mkdir -p /e/project/mirror/secrets
PASS=$(openssl rand -hex 16)
/e/project/mirror/own/.android-build/jdk-21.0.13.1+2/bin/keytool.exe -genkeypair \
  -keystore /e/project/mirror/secrets/mirror-release.jks -alias mirror \
  -keyalg RSA -keysize 2048 -validity 10000 -storetype PKCS12 \
  -dname "CN=Mu Mirror, O=XianShen, C=CN" \
  -storepass "$PASS" -keypass "$PASS"
printf 'storeFile=E:/project/mirror/secrets/mirror-release.jks\nstorePassword=%s\nkeyAlias=mirror\nkeyPassword=%s\n' "$PASS" "$PASS" > android/keystore.properties
```

把 `mirror-release.jks` 和密码备份到云盘；密码另存密码管理器。

- [ ] **Step 3: 配置签名**

在 `android/app/build.gradle` 的 `android {` 之前加：

```groovy
def keystorePropertiesFile = rootProject.file("keystore.properties")
def keystoreProperties = new Properties()
if (keystorePropertiesFile.exists()) {
    keystoreProperties.load(new FileInputStream(keystorePropertiesFile))
}
```

在 `android {` 内、`defaultConfig` 之后加：

```groovy
    signingConfigs {
        release {
            if (keystorePropertiesFile.exists()) {
                storeFile file(keystoreProperties['storeFile'])
                storePassword keystoreProperties['storePassword']
                keyAlias keystoreProperties['keyAlias']
                keyPassword keystoreProperties['keyPassword']
            }
        }
    }
```

`buildTypes.release` 增加：

```groovy
            if (keystorePropertiesFile.exists()) {
                signingConfig signingConfigs.release
            }
```

- [ ] **Step 4: gitignore 与构建**

`.gitignore` 追加：

```
android/keystore.properties
*.jks
```

Run: `cd android && ./gradlew assembleRelease`
Expected: BUILD SUCCESSFUL，产出 `app-release.apk`。

- [ ] **Step 5: 提交**

```bash
git add android/app/build.gradle .gitignore
git commit -m "build(android): sign release builds with a dedicated keystore"
```

---

### Task 6: 发布脚本与文档

**Files:**
- Create: `scripts/release-android.mjs`
- Modify: `docs/deploy.md`

**Interfaces:**
- Consumes: `android/keystore.properties`、`android/app/build.gradle`、SSH 别名 `lightsail`。
- Produces: 服务器上的新 APK 与 `latest.json`。

- [ ] **Step 1: 写脚本**

```js
import { execFileSync, execSync } from 'node:child_process'
import { copyFileSync, readFileSync, writeFileSync } from 'node:fs'
import { randomBytes } from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { join } from 'node:path'

const root = fileURLToPath(new URL('..', import.meta.url))
const gradle = readFileSync(join(root, 'android/app/build.gradle'), 'utf8')
const versionCode = Number(gradle.match(/\bversionCode\s+(\d+)/)[1])
const versionName = gradle.match(/\bversionName\s+["']([^"']+)["']/)[1]
const notes = process.argv.slice(2)
const apkName = `mirror-${versionName}-${randomBytes(3).toString('hex')}.apk`
const remoteDir = '/srv/filebrowser/files/mirror-apk'
const sh = command => execSync(command, { stdio: 'inherit', cwd: root })
const ssh = command => sh(`ssh lightsail '${command.replaceAll("'", `'\\''`)}'`)

sh('npm run build:android')
execSync(process.platform === 'win32' ? 'gradlew.bat assembleRelease' : './gradlew assembleRelease', {
  stdio: 'inherit', cwd: join(root, 'android'),
})

const releaseDir = join(root, 'android/app/build/outputs/apk/release')
copyFileSync(join(releaseDir, 'app-release.apk'), join(releaseDir, apkName))
const manifest = {
  versionCode, versionName,
  url: `https://xianshen-drive.duckdns.org/download/${apkName}`,
  notes, publishedAt: new Date().toISOString(),
}
const manifestPath = join(releaseDir, 'latest.json')
writeFileSync(manifestPath, JSON.stringify(manifest, null, 2))

ssh(`rm -f /tmp/${apkName} /tmp/latest.json`)
execFileSync('scp', [join(releaseDir, apkName), `lightsail:/tmp/${apkName}`], { stdio: 'inherit' })
execFileSync('scp', [manifestPath, 'lightsail:/tmp/latest.json'], { stdio: 'inherit' })
ssh(`sudo install -o filebrowser -g filebrowser -m 644 /tmp/${apkName} ${remoteDir}/${apkName}`)
ssh(`sudo install -o filebrowser -g filebrowser -m 644 /tmp/latest.json ${remoteDir}/.latest.json.tmp && sudo mv ${remoteDir}/.latest.json.tmp ${remoteDir}/latest.json`)
ssh(`ls -1t ${remoteDir}/*.apk | tail -n +4 | xargs -r sudo rm -f`)

console.log(`\nPublished ${versionName} (${versionCode})\n${manifest.url}\n`)
```

`npm run build:android` 输出的 APK 未命名冲突时，脚本会先复制再上传，原文件保持不变。

- [ ] **Step 2: 文档**

`docs/deploy.md` 追加「Android APK 发布」章节：版本号位置、keystore 位置与备份要求、发布命令 `node scripts/release-android.mjs "更新说明"`、服务器目录与 Caddy 路径、回滚方式（上传旧 APK 并改 `latest.json`）。

- [ ] **Step 3: 干跑检查**

Run: `node scripts/release-android.mjs "首次发布"`
Expected: 构建成功、上传成功，输出下载 URL。

- [ ] **Step 4: 提交**

```bash
git add scripts/release-android.mjs docs/deploy.md
git commit -m "feat(android): add release script and deployment notes"
```

---

### Task 7: 端到端验证

**Files:** 无代码改动。

**Interfaces:**
- Consumes: Task 4 服务器、Task 6 发布的 APK。

- [ ] **Step 1: 验证清单与 APK**

```bash
curl -sS https://xianshen-drive.duckdns.org/download/latest.json
curl -sS -o /dev/null -w '%{http_code} %{size_download}\n' "$(curl -sS https://xianshen-drive.duckdns.org/download/latest.json | node -pe 'JSON.parse(require("fs").readFileSync(0,"utf8")).url')"
```

Expected: 清单 JSON 正确；APK 返回 `200` 且大小接近 40–50 MB。

- [ ] **Step 2: 真机安装**

卸载旧 debug APK，安装新 release APK，登录一次。

- [ ] **Step 3: 模拟新版本**

```bash
ssh lightsail 'sudo cp /srv/filebrowser/files/mirror-apk/latest.json /tmp/latest.json.bak && sudo sed -i "s/\"versionCode\": 10/\"versionCode\": 99/" /srv/filebrowser/files/mirror-apk/latest.json'
```

应用回到前台，Expected: 弹窗出现，版本号与说明正确；点「下载更新」跳系统浏览器；点「稍后」后同版本不再弹。

- [ ] **Step 4: 还原**

```bash
ssh lightsail 'sudo mv /tmp/latest.json.bak /srv/filebrowser/files/mirror-apk/latest.json'
```

- [ ] **Step 5: 收尾**

Run: `git status`，Expected: 干净。把验证结果记录到 `docs/deploy.md` 的发布章节（一行即可），随最后提交推送 `origin/ai`。

- [ ] **Step 6: 提醒用户**

AWS 控制台设置 Lightsail 账单/流量告警（控制台操作，代理无法代做）；说明当前 APK 大小与每次下载消耗的出站流量。
