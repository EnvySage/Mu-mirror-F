import { createStore, get, update } from 'idb-keyval'

export const TRACK_LIMIT = 3
export const MUSIC_ACCEPT = 'audio/*,.mp3,.m4a,.aac,.wav,.flac,.ogg,.oga,.opus,.webm'
const store = createStore('mirror-local-music', 'libraries')

export function isAudio(file) {
  return file.type.startsWith('audio/') || /\.(aac|flac|m4a|mp3|oga|ogg|opus|wav|webm)$/i.test(file.name)
}

export async function readTrack(file) {
  let tags, cover
  try {
    const { parseBlob, selectCover } = await import('music-metadata')
    tags = (await parseBlob(file)).common
    const picture = selectCover(tags.picture)
    if (picture?.data.length) cover = new Blob([picture.data], { type: picture.format })
  } catch {
    // Untagged or unreadable metadata should never prevent native audio playback.
  }
  return {
    id: Array.from(crypto.getRandomValues(new Uint32Array(4)), word => word.toString(16).padStart(8, '0')).join(''),
    title: tags?.title?.trim() || file.name.replace(/\.[^.]+$/, '') || file.name,
    artist: tags?.artist?.trim() || tags?.albumartist?.trim() || '',
    album: tags?.album?.trim() || '',
    file, cover,
  }
}

export const readLibrary = account => get(account, store)

// The capacity check and write share a transaction even with two open tabs.
export async function editLibrary(account, change) {
  let saved
  await update(account, previous => {
    saved = change(previous ?? []).slice(0, TRACK_LIMIT)
    return saved
  }, store)
  return saved
}
