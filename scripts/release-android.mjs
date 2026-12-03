import { execFileSync, execSync } from 'node:child_process'
import { copyFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs'
import { randomBytes } from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { join } from 'node:path'

const root = fileURLToPath(new URL('..', import.meta.url))
const androidDir = join(root, 'android')
const toolchain = join(root, '..', '.android-build')
const remoteDir = '/srv/filebrowser/files/mirror-apk'

const env = {
  ...process.env,
  JAVA_HOME: process.env.JAVA_HOME || join(toolchain, 'jdk-21.0.13.1+2'),
  ANDROID_HOME: process.env.ANDROID_HOME || join(toolchain, 'sdk'),
  GRADLE_USER_HOME: process.env.GRADLE_USER_HOME || join(toolchain, 'gradle-cache'),
}

const gradleFile = readFileSync(join(androidDir, 'app/build.gradle'), 'utf8')
const versionCode = Number(gradleFile.match(/\bversionCode\s+(\d+)/)[1])
const versionName = gradleFile.match(/\bversionName\s+["']([^"']+)["']/)[1]
const notes = process.argv.slice(2)
if (!notes.length) throw new Error('Usage: node scripts/release-android.mjs "更新说明" ["第二条"]')
if (!existsSync(join(androidDir, 'keystore.properties'))) {
  throw new Error('android/keystore.properties is missing; release builds would not be signed')
}

const apkName = `mirror-${versionName}-${randomBytes(3).toString('hex')}.apk`
const releaseDir = join(androidDir, 'app/build/outputs/apk/release')
const sh = (command, options = {}) => execSync(command, { stdio: 'inherit', cwd: root, env, ...options })
const ssh = command => execFileSync('ssh', ['lightsail', command], { stdio: 'inherit' })

sh('npm run build:android')

const gradleName = process.platform === 'win32' ? 'gradle.bat' : 'gradle'
const gradle = existsSync(join(toolchain, `gradle-8.14.3/bin/${gradleName}`))
  ? join(toolchain, `gradle-8.14.3/bin/${gradleName}`)
  : join(androidDir, process.platform === 'win32' ? 'gradlew.bat' : 'gradlew')
sh(`"${gradle}" assembleRelease`, { cwd: androidDir })

const builtApk = join(releaseDir, 'app-release.apk')
if (!existsSync(builtApk)) {
  throw new Error('release APK was not produced; check the Gradle output for signing errors')
}
copyFileSync(builtApk, join(releaseDir, apkName))

const manifest = {
  versionCode,
  versionName,
  url: `https://xianshen-drive.duckdns.org/download/${apkName}`,
  notes,
  publishedAt: new Date().toISOString(),
}
const manifestPath = join(releaseDir, 'latest.json')
writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`)

ssh(`rm -f /tmp/${apkName} /tmp/latest.json`)
execFileSync('scp', [join(releaseDir, apkName), `lightsail:/tmp/${apkName}`], { stdio: 'inherit' })
execFileSync('scp', [manifestPath, 'lightsail:/tmp/latest.json'], { stdio: 'inherit' })
ssh(`sudo install -o filebrowser -g filebrowser -m 644 /tmp/${apkName} ${remoteDir}/${apkName}`)
ssh(`sudo install -o filebrowser -g filebrowser -m 644 /tmp/latest.json ${remoteDir}/.latest.json.tmp && sudo mv ${remoteDir}/.latest.json.tmp ${remoteDir}/latest.json`)
ssh(`sudo ls -1t ${remoteDir}/*.apk | tail -n +4 | xargs -r sudo rm -f`)

console.log(`\nPublished ${versionName} (${versionCode})\n${manifest.url}\n`)
