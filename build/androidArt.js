import { existsSync, readdirSync, unlinkSync } from 'node:fs'
import { join } from 'node:path'

// H5 still serves the original public URLs. The APK carries only the art its UI uses.
export function androidArt() {
  return {
    name: 'mirror-android-art',
    apply: 'build',
    writeBundle({ dir }) {
      if (!dir) return
      for (const path of ['art/tarot/v1', 'art/tarot/v2', 'art/achievements/sets']) {
        const folder = join(dir, path)
        for (const name of readdirSync(folder)) {
          if (!name.endsWith('.png')) continue
          if (existsSync(join(folder, name.replace(/\.png$/, '.webp')))) unlinkSync(join(folder, name))
        }
      }
    },
  }
}
