<script setup>
import { QUICK_ACTIONS } from '@/utils/chatQuickActions'

defineProps({ disabled: Boolean, active: { type: String, default: null } })
defineEmits(['select'])

const actions = [
  { key: QUICK_ACTIONS.RECORD, label: '新建记录', tone: 'record' },
  { key: QUICK_ACTIONS.LEDGER, label: '记一笔', tone: 'ledger' },
  { key: QUICK_ACTIONS.DISCIPLINE, label: '勾选自律', tone: 'discipline' },
]
</script>

<template>
  <nav class="chat-quick-actions" aria-label="快捷操作">
    <button
      v-for="action in actions"
      :key="action.key"
      type="button"
      :class="['chat-quick-action', `chat-quick-action--${action.tone}`, { 'is-active': active === action.key }]"
      :aria-pressed="active === action.key"
      :disabled="disabled"
      @click="$emit('select', action.key)"
    >
      {{ action.label }}
    </button>
  </nav>
</template>

<style scoped>
.chat-quick-actions { display:flex; flex:0 0 auto; gap:8px; padding:10px 2px 6px; overflow-x:auto; scrollbar-width:none; z-index:3; }
.chat-quick-actions::-webkit-scrollbar { display:none; }
.chat-quick-action { flex:0 0 auto; padding:7px 14px; border:0; cursor:pointer; font:700 12px var(--font); clip-path:polygon(8px 0,100% 4%,calc(100% - 6px) 100%,0 92%); transition:transform .18s,box-shadow .18s,opacity .18s; }
.chat-quick-action--record { background:linear-gradient(135deg,#ffe4ef,#fff6fa); color:#7a2144; box-shadow:3px 2px 0 #ff8fb8; }
.chat-quick-action--ledger { background:linear-gradient(135deg,#fff4dd,#fffdf7); color:#7a5416; box-shadow:3px 2px 0 #ffd48a; }
.chat-quick-action--discipline { background:linear-gradient(135deg,#dcfbff,#f3feff); color:#135a68; box-shadow:3px 2px 0 #7fe9f5; }
.chat-quick-action:hover:not(:disabled) { transform:translateY(-1px); }
.chat-quick-action.is-active { transform:translateY(1px); box-shadow:inset 0 0 0 2px #0b2a5ecc,1px 1px 0 #0b2a5e88; }
.chat-quick-action:focus-visible { outline:2px solid var(--cyan); outline-offset:2px; }
.chat-quick-action:disabled { opacity:.45; cursor:default; }
@media(max-width:599px){ .chat-quick-actions { padding:8px 2px 4px; gap:6px; } .chat-quick-action { padding:6px 12px; font-size:11px; } }
</style>
