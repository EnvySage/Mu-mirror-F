import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { usePresentationMode } from './usePresentationMode'
import { canMountPet } from '@/utils/aiUsage'

export function useDesktopPetGate() {
  const presentation = usePresentationMode()
  const width = ref(window.innerWidth)
  const pointerQuery = window.matchMedia('(hover: hover) and (pointer: fine)')
  const desktopPointer = ref(pointerQuery.matches)
  const resize = () => { width.value = window.innerWidth }
  const pointerChanged = () => { desktopPointer.value = pointerQuery.matches }
  onMounted(() => { window.addEventListener('resize', resize); pointerQuery.addEventListener('change',pointerChanged) })
  onBeforeUnmount(() => { window.removeEventListener('resize', resize); pointerQuery.removeEventListener('change',pointerChanged) })
  return computed(() => canMountPet(presentation.mode.value, width.value, desktopPointer.value))
}
