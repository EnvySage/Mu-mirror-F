<script setup>
import { ref } from 'vue'
import { useAiUsageStore } from '@/stores/aiUsage'
import { useDialogFocus } from '@/composables/useDialogFocus'
import { PETS } from '@/utils/petCatalog'
import PetSprite from './PetSprite.vue'
defineProps({ placement:Object })
const usage = useAiUsageStore()
const root = ref(null)
const close = () => { usage.data.pickerOpen = false }
useDialogFocus(() => usage.data.pickerOpen, root, 'button', close)
function choose(id) { usage.setPreference({character:id}); close() }
</script>
<template>
  <div class="pet-panel-shade" @click="close" />
  <section ref="root" class="pet-appearance pet-paper" :style="placement" role="dialog" aria-modal="true" aria-labelledby="pet-appearance-title" data-usage-dialog tabindex="-1">
    <header class="pet-paper-header"><div><small>和你一起，随时待命</small><h2 id="pet-appearance-title">选择桌面搭档</h2></div><button aria-label="关闭角色选择" @click="close">×</button></header>
    <button class="pet-follow" :aria-pressed="usage.data.preferences.character === 'auto'" @click="choose('auto')"><span>跟随调用模型</span><small>识别实际模型；未知模型使用 DeepSeek</small><b>{{ usage.data.preferences.character === 'auto' ? '已启用' : '启用' }}</b></button>
    <div class="pet-choices"><button v-for="pet in PETS" :key="pet.id" :aria-pressed="usage.data.preferences.character === pet.id" @click="choose(pet.id)"><PetSprite :character="pet.id" /><span>{{ pet.name }}</span><i v-if="usage.data.preferences.character === pet.id" aria-hidden="true">✓</i></button></div>
    <p class="pet-paper-note">手动选择会一直保留。点击角色可以互动，拖动可调整位置。</p>
  </section>
</template>
<style src="./usage-panel.css"></style>
<style scoped>
.pet-appearance{width:440px}.pet-follow{display:grid;grid-template-columns:1fr auto;text-align:left;gap:7px;padding:17px 20px;width:100%;background:#e5f0ff;border-bottom:1px solid #bfd2ec;color:#12376e}.pet-follow>span{font-size:14px;font-weight:800}.pet-follow small{grid-column:1;font-size:11px;color:#4e6689}.pet-follow b{grid-column:2;grid-row:1/3;align-self:center;padding:7px 10px;background:#123f8a;color:white;font-size:11px}.pet-follow[aria-pressed=true]{box-shadow:inset 4px 0 #1762ff}.pet-choices{display:grid;grid-template-columns:repeat(4,1fr);gap:8px;padding:18px}.pet-choices button{position:relative;border:1px solid transparent;padding:8px 5px 12px;color:#284369;background:#e9f0fa}.pet-choices button:hover{background:#d9eaff}.pet-choices button[aria-pressed=true]{border-color:#1762ff;background:#dceaff;box-shadow:inset 0 -3px #1762ff}.pet-choices span{font-size:12px;font-weight:700}.pet-choices i{position:absolute;right:7px;top:6px;color:#164fa4;font-style:normal}.pet-choices .pet-sprite{width:80px;max-width:100%;margin:0 auto 3px}.pet-paper-note{padding:0 20px 18px}
</style>
