import { onBeforeUnmount, reactive, ref } from 'vue'

// Recovery is local and cancellable. A new gesture/account/modal cannot receive
// a delayed line from a previous recovery sequence.
export function usePetMood({ onSay, onSettled }) {
  const phase = ref('idle'), expression = ref('idle')
  let timers = [], generation = 0
  function cancel() {
    generation++; timers.forEach(clearTimeout); timers=[]; phase.value='idle'; expression.value='idle'
  }
  function later(delay, callback) {
    const token=generation
    timers.push(setTimeout(()=>{if(token===generation)callback()},delay))
  }
  function settle() { phase.value='idle'; expression.value='idle'; onSettled?.() }
  function land(heat, character) {
    cancel(); phase.value='dizzy'; expression.value='dizzy'
    onSay?.('recovering')
    later(1100,()=>{phase.value='waking';expression.value='blink'})
    later(1400,()=>{expression.value='shy'})
    later(1800,()=>{
      if(heat>=.7 && ['grok','gemini'].includes(character)) {
        phase.value='sulking'; expression.value='pout'; onSay?.('sulk'); later(2200,()=>{onSay?.('landed');settle()})
      } else {onSay?.('landed');settle()}
    })
  }
  function placed() {
    cancel(); phase.value='waking'; expression.value='shy'; onSay?.('placed')
    later(450,settle)
  }
  function soothe() {
    if(phase.value==='idle')return false
    cancel(); onSay?.('soothed'); onSettled?.(); return true
  }
  onBeforeUnmount(cancel)
  return reactive({phase,expression,cancel,land,placed,soothe})
}
