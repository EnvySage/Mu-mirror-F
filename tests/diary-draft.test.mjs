
import test from 'node:test'
import assert from 'node:assert/strict'
import { diaryDraftSession, DIARY_MAX_LENGTH } from '../src/utils/diaryDraft.js'

function fixture() {
  const values = new Map()
  return {
    getItem: key => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
    removeItem: key => values.delete(key),
  }
}

test('restores exact text and the same submit key on reopen, only for the current account', () => {
  const storage = fixture()
  const session = diaryDraftSession('one', storage)
  assert.deepEqual(session.load(), { draft: null, status: 'saved' })
  const draft = { text: ' 下雨。\n我没买。 ', mode: 'AI_ASSISTED', prepareKey: 'original-submit' }
  assert.equal(session.commit(draft), 'saved')
  const reopened = diaryDraftSession('one', storage)
  assert.deepEqual(reopened.load(), { draft, status: 'saved' })
  assert.equal(diaryDraftSession('two', storage).load().draft, null)
  assert.equal(reopened.commit(null), 'saved')
  assert.equal(diaryDraftSession('one', storage).load().draft, null)
})

test('a late submit receipt or discard cannot remove another tab’s newer text', () => {
  const storage = fixture()
  const pending = diaryDraftSession('one', storage)
  pending.load()
  pending.commit({ text: '原文', mode: 'ONLY_SAVE', prepareKey: 'submit-old' })
  const elsewhere = diaryDraftSession('one', storage)
  elsewhere.load()
  elsewhere.commit({ text: '另一页的更新', mode: 'ONLY_SAVE', prepareKey: null })
  assert.equal(pending.commit(null), 'conflict')
  assert.equal(pending.commit({ text: '迟到保存', mode: 'ONLY_SAVE' }), 'conflict')
  assert.equal(diaryDraftSession('one', storage).load().draft.text, '另一页的更新')
  assert.equal(pending.commit({ text: '明确采用此页', mode: 'ONLY_SAVE' }, true), 'saved')
  assert.equal(diaryDraftSession('one', storage).load().draft.text, '明确采用此页')
})

test('corrupt, oversized, and unavailable storage do not break the writing view', () => {
  const storage = fixture()
  storage.setItem('mirror_diary_draft_v1:one', '{')
  assert.equal(diaryDraftSession('one', storage).load().draft, null)
  storage.setItem('mirror_diary_draft_v1:one', JSON.stringify({ text: 'x'.repeat(DIARY_MAX_LENGTH + 1) }))
  assert.equal(diaryDraftSession('one', storage).load().draft, null)
  const lost = diaryDraftSession('one', { getItem() { throw Error() } })
  assert.equal(lost.load().status, 'unavailable')
  assert.equal(lost.commit({ text: '不会抛出异常' }), 'unavailable')
  assert.equal(diaryDraftSession(null, storage).load().draft, null)
})
