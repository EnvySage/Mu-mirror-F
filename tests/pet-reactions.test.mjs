import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { PETS, PET_REACTIONS, petFrameStyle } from '../src/utils/petCatalog.js'

test('all reaction sheets exist with matching hashes, square RGBA frames and correct runtime selection', async () => {
  const manifest = JSON.parse((await readFile(new URL('../public/pets/reactions-manifest.json',import.meta.url),'utf8')).replace(/^\uFEFF/,''))
  assert.deepEqual(manifest.characters.map(item=>item.id),PETS.map(pet=>pet.id))
  assert.deepEqual(manifest.frames,PET_REACTIONS)
  for (const item of manifest.characters) {
    const png = await readFile(new URL(`../public/pets/${item.file}`,import.meta.url))
    assert.equal(createHash('sha256').update(png).digest('hex'),item.sha256)
    assert.equal(png.readUInt32BE(16),item.width)
    assert.equal(png.readUInt32BE(20),item.height)
    assert.equal(item.width,item.height)
    assert.equal(png[25],6,'transparent assets must contain an RGBA channel')
    for (const [index,expression] of PET_REACTIONS.entries()) {
      const style = petFrameStyle(item.id,expression)
      assert.equal(style.backgroundImage,`url('/pets/${item.file}')`)
      assert.equal(style.backgroundSize,'200% 200%')
      assert.equal(style.backgroundPosition,`${index%2*100}% ${index<2?0:100}%`)
    }
  }
})
