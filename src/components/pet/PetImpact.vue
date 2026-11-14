<script setup>
defineProps({cue:{type:Object,required:true}})
</script>
<template>
  <span class="pet-impact" aria-hidden="true" :data-impact-id="cue.id" :data-strength="cue.strength.toFixed(3)" :style="{left:`${cue.x}px`,top:`${cue.y}px`,'--impact-size':`${9+cue.strength*9}px`,'--impact-dx':cue.side==='right'?'-18px':'18px','--impact-dy':cue.side==='bottom'?'-20px':'-12px'}">
    <span class="pet-impact-star">✦</span><span class="pet-impact-star">✧</span>
  </span>
</template>
<style scoped>
.pet-impact{position:fixed;z-index:62;width:0;height:0;pointer-events:none;color:#ffdf7d;font-size:var(--impact-size);line-height:1;text-shadow:0 1px 2px #0a234a}
.pet-impact-star{position:absolute;left:-7px;top:-7px;animation:impact-star .28s ease-out both}
.pet-impact-star+span{color:#c3f4ff;font-size:.7em;animation-delay:.025s}
@keyframes impact-star{0%{opacity:0;transform:scale(.25)}25%{opacity:1;transform:scale(1.15)}100%{opacity:0;transform:translate(var(--impact-dx),var(--impact-dy)) rotate(35deg) scale(.5)}}
@media(prefers-reduced-motion:reduce){.pet-impact{display:none}}
</style>
