export function prefersLightweightTarotMotion() {
  return import.meta.env.MODE === 'android' || window.matchMedia('(pointer: coarse), (max-width: 700px)').matches
}
