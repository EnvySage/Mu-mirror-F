export const PET_ROUTES = Object.freeze({ ledger:'/ledger', models:'/models' })
export const SCENES = Object.freeze({ record_analysis:'随记整理', chat:'对话', planning:'对话规划', intent:'意图理解', glossary:'词典整理', profile:'镜子画像', summary:'总结', chat_memory:'对话记忆', tarot:'塔罗解读', receipt:'凭证识别', model_test:'模型测试', shadow:'影子验证' })
export const sceneLabel = scene => SCENES[scene] || 'AI 调用'
export const STATUS_LABELS = Object.freeze({ running:'进行中', complete:'已完成', partial:'统计不完整', error:'失败', cancelled:'已取消', success:'成功' })
export const formatCount = value => value == null ? '未知' : String(value).replace(/\B(?=(\d{3})+(?!\d))/g, ',')
export function formatCredits(value) {
  if (typeof value !== 'string' || !/^\d+(?:\.\d+)?$/.test(value)) return '未知'
  const [whole, fraction = ''] = value.split('.')
  const tail = fraction.replace(/0+$/, '')
  return `${formatCount(whole.replace(/^0+(?=\d)/, ''))}${tail ? `.${tail}` : ''}`
}
export function usageCaption(task) {
  const unknown = Number(task.unknown_count || 0)
  const incomplete = Number(task.incomplete_count || 0)
  const gaps = [unknown ? `${unknown} 次用量未知` : '', incomplete ? '统计不完整' : ''].filter(Boolean)
  const credits = (task.credits || []).map(c => `${c.channel_name || '渠道'} ${formatCredits(c.amount)} ${c.unit || '积分'}`).join(' / ')
  if (task.status === 'running' || Number(task.active_count) > 0) {
    if (Number(task.total_tokens) > 0) return `已知 ${formatCount(task.total_tokens)} Token，仍在处理中`
    if (credits) return `${credits}，仍在处理中`
    return '正在处理中，用量待回传'
  }
  if (Number(task.request_count) === 0 && !unknown && !incomplete && !credits) return '本次未调用模型'
  const hasTokens = task.total_tokens != null && (Number(task.total_tokens) > 0 || (!gaps.length && !credits))
  if (hasTokens) return `${gaps.length ? '已知 ' : ''}${formatCount(task.total_tokens)} Token${gaps.length ? `，另有${gaps.join('，')}` : ''}`
  if (credits) return `${credits}${gaps.length ? `，${gaps.join('，')}` : ''}`
  if (incomplete) return '统计不完整，部分调用未收到回执'
  if (Number(task.request_count) === 0 && !unknown) return '本次未调用模型'
  return '接口未返回可识别用量'
}
export function usageQuery(filters = {}) {
  const result = {}
  if (filters.period === 'custom') {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(filters.from || '') || !/^\d{4}-\d{2}-\d{2}$/.test(filters.to || '') || filters.from > filters.to) throw new Error('请选择有效的起止日期')
    result.from = filters.from; result.to = filters.to
  } else result.period = ['today','month','all'].includes(filters.period) ? filters.period : 'today'
  for (const key of ['scene','provider','model']) if (filters[key]?.trim()) result[key] = filters[key].trim()
  return result
}
export const completionKey = task => `${task.id}:${task.completed_at || task.updated_at || task.status}`
export function createCompletionTracker({ read = () => null, write = () => {} } = {}) {
  let currentAccount = null
  let baseline = false
  const memory = new Map()
  const keyFor = account => `mirror.pet.seen.${account}`
  return {
    accept(account, tasks, { seed = false } = {}) {
      if (account !== currentAccount) { currentAccount = account; baseline = false }
      const known = new Set(memory.get(account) || [])
      try { for (const key of JSON.parse(read(keyFor(account)) || '[]')) known.add(key) } catch { /* Restricted storage uses memory. */ }
      const notify = []
      for (const task of tasks) {
        if (!task.id || task.status === 'running') continue
        const key = completionKey(task)
        if (baseline && !seed && !known.has(key)) notify.push(task)
        known.add(key)
      }
      try { write(keyFor(account), JSON.stringify([...known].slice(-600))) } catch { /* In-memory UI remains available. */ }
      memory.set(account, [...known].slice(-600))
      baseline = true
      return notify.reverse()
    },
    reset() { currentAccount = null; baseline = false },
  }
}
export const canMountPet = (mode, width, desktopPointer = true) => mode === 'desktop' && width >= 900 && desktopPointer
export function clampPetPosition(position, viewport) {
  return { x:Math.max(12, Math.min(Number(position.x) || 12, Math.max(12, viewport.width - 144))), y:Math.max(12, Math.min(Number(position.y) || 12, Math.max(12, viewport.height - 184))) }
}
export function createPetDrag(origin, pointer) {
  let moved = false
  let position = { ...origin }
  return {
    move(next, viewport) {
      const dx = next.x - pointer.x, dy = next.y - pointer.y
      if (Math.hypot(dx, dy) > 6) moved = true
      if (moved) position = clampPetPosition({x:origin.x + dx, y:origin.y + dy}, viewport)
      return { position, moved }
    },
    finish() { return { position, click:!moved } },
  }
}
