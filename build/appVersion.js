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
