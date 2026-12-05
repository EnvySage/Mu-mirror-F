export function resolvePresentationMode(override, width) {
  if (override === 'desktop' || override === 'mobile') return override
  return width < 900 ? 'mobile' : 'desktop'
}

export function resolveTogglePreference(currentMode, width) {
  const targetMode = currentMode === 'mobile' ? 'desktop' : 'mobile'
  const naturalMode = width < 900 ? 'mobile' : 'desktop'
  return targetMode === naturalMode ? 'auto' : targetMode
}
