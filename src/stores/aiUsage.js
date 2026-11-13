import { watch } from 'vue'
import { defineStore } from 'pinia'
import { useAuthStore } from './auth'
import { aiUsageApi } from '@/api/aiUsage'
import { createAiUsageState } from '@/utils/aiUsageState'

export const useAiUsageStore = defineStore('aiUsage', () => {
  const auth = useAuthStore()
  const state = createAiUsageState({ api:aiUsageApi, read:key => { try { return localStorage.getItem(key) } catch { return null } }, write:(key,value) => localStorage.setItem(key,value) })
  watch(() => auth.user?.id, id => state.setAccount(id || null), {immediate:true,flush:'sync'})
  function openPanel() { state.data.panelOpen = true; state.clearDetail(); return state.loadPanel() }
  function restore() { state.setPreference({hidden:false}) }
  return {...state,openPanel,restore}
})
