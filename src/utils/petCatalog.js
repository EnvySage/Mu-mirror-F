export const PETS = [
  ['deepseek', 'DeepSeek', '#75b9ff'], ['gemini', 'Gemini', '#a1abff'],
  ['claude', 'Claude', '#efb69a', 'anthropic'], ['gpt', 'GPT', '#7bd6c4', 'openai'],
  ['grok', 'Grok', '#bbc7e5'], ['glm', 'GLM', '#9dcbff', 'zhipu'],
  ['kimi', 'Kimi', '#c9b7ef', 'moonshot'], ['qwen', 'Qwen', '#b2afff'],
].map(([id, name, color, provider = id]) => ({ id, name, color, provider, atlas: `/pets/${id}-expressions.png` }))

const aliases = [
  ['deepseek', /deep[\s_-]?seek/i], ['gemini', /gemini|google/i],
  ['claude', /claude|anthropic/i], ['gpt', /(?:^|[^a-z])gpt|openai|(?:^|[/:_-])o[134](?:$|[-.])/i],
  ['grok', /grok|xai|x\.ai/i], ['glm', /glm|zhipu|智谱/i],
  ['kimi', /kimi|moonshot/i], ['qwen', /qwen|通义|alibaba|dashscope/i],
]
export function identifyPet(value) {
  return aliases.find(([, pattern]) => pattern.test(String(value || '')))?.[0] || null
}
export function resolvePet(task = {}, manual = 'auto') {
  if (PETS.some(pet => pet.id === manual)) return manual
  return identifyPet(task.model) || identifyPet(task.requested_model) || identifyPet(task.provider) || 'deepseek'
}
const frames = ['idle','blink','thinking','success','shy','pout','sad','sleep']
export const PET_REACTIONS = ['annoyed','angry','overheated','dizzy']
export function petFrameStyle(id, expression = 'idle') {
  const pet = PETS.find(item => item.id === id) || PETS[0]
  const reaction = PET_REACTIONS.indexOf(expression)
  if (reaction >= 0) return { backgroundImage:`url('/pets/${pet.id}-reactions.png')`, backgroundSize:'200% 200%', backgroundPosition:`${reaction % 2 * 100}% ${reaction < 2 ? 0 : 100}%` }
  const index = Math.max(0, frames.indexOf(expression))
  return { backgroundImage: `url('${pet.atlas}')`, backgroundSize:'400% 200%', backgroundPosition: `${index % 4 * 100 / 3}% ${index < 4 ? 0 : 100}%` }
}
