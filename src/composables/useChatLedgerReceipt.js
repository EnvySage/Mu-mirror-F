import { computed, ref } from 'vue'
import { useChatStore } from '@/stores/chat'
import { useActionsStore } from '@/stores/actions'
import { useVaultStore } from '@/stores/vault'
import { useToastStore } from '@/stores/toast'
import { recognizeLedgerEvidence } from '@/api/ledger'
import { createPrepareKey } from '@/api/actions'
import { autoReceiptEnabled, setAutoReceiptEnabled } from '@/utils/ledger'

export function useChatLedgerReceipt({ onStoredImage, onOffer }) {
  const chat = useChatStore()
  const actions = useActionsStore()
  const vault = useVaultStore()
  const toast = useToastStore()

  const receiptEnabled = ref(autoReceiptEnabled())
  const receiptBusy = ref(false)
  const receiptOffers = ref([])

  function dismissReceiptOffer(offer) {
    receiptOffers.value = receiptOffers.value.filter(item => item !== offer)
  }
  const receiptSession = computed(() => chat.activeSessionId || chat.sessionId || chat.todaySession?.id || 'new')
  const visibleReceiptOffers = computed(() => receiptOffers.value.filter(offer => offer.session === receiptSession.value
    || offer.session === 'new' && receiptSession.value === chat.todaySession?.id))

  function toggleReceipt() {
    receiptEnabled.value = !receiptEnabled.value
    setAutoReceiptEnabled(receiptEnabled.value)
    toast.info(receiptEnabled.value ? '可以识别对话中的支付截图' : '已关闭对话支付截图识别')
  }
  async function recognizeChatImage(image) {
    if (!receiptEnabled.value || receiptBusy.value) return
    if (image.file.size > 8 * 1024 * 1024) { toast.warning('凭证图片须小于 8 MB'); return }
    const session = receiptSession.value
    receiptBusy.value = true
    try {
      const saved = await vault.upload(image.file, '对话支付截图', true)
      if (!saved.ok || !saved.item?.id) throw new Error(saved.error || '图片上传失败')
      onStoredImage(image.id)
      const result = await recognizeLedgerEvidence(saved.item.id)
      if (result?.status === 'BILL' || result?.status === 'NEEDS_REVIEW' && result.draft?.flows?.length) {
        const draft = result.draft || {}
        receiptOffers.value.push({
          id: saved.item.id, session, editing: false, busy: false, error: '', actionId: null, key: createPrepareKey(),
          payload: { title: draft.title, description: draft.description, flows: (draft.flows || [{}]).map(flow => ({ ...flow, evidenceId: saved.item.id })), diaryMode: 'NONE' },
        })
        onOffer()
      } else toast.info(result?.message || '图片已保存在资产中，可以从账本手动记账。')
    } catch (error) { toast.error(error.message || '图片未能识别，可以从账本手动记账') }
    finally { receiptBusy.value = false }
  }
  async function prepareReceipt(offer, payload) {
    if (offer.busy) return
    offer.busy = true; offer.error = ''
    try {
      const card = await actions.prepare('ledger.create', payload, offer.key)
      if (!card?.id) throw new Error('没有生成记账候选')
      offer.actionId = card.id
      offer.editing = false
    } catch (error) { offer.error = error.message || '没有生成记账候选' }
    finally { offer.busy = false }
  }

  return { receiptEnabled, receiptBusy, visibleReceiptOffers, toggleReceipt, recognizeChatImage, prepareReceipt, dismissReceiptOffer }
}
