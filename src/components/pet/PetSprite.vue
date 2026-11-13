<script setup>
import { computed } from 'vue'
import { petFrameStyle } from '@/utils/petCatalog'
const props = defineProps({ character:{type:String,default:'deepseek'}, expression:{type:String,default:'idle'} })
const style = computed(() => petFrameStyle(props.character, props.expression))
</script>
<template><span class="pet-sprite" :style="style" aria-hidden="true" /></template>
<style scoped>
.pet-sprite{display:block;width:100%;aspect-ratio:1;background-repeat:no-repeat;pointer-events:none;user-select:none}
</style>
