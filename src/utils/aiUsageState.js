import { reactive } from 'vue'
import { usageQuery, createCompletionTracker } from './aiUsage.js'
import { PETS } from './petCatalog.js'

const defaults = () => ({ character:'auto', hidden:false, position:null })
export function createAiUsageState({ api, read = () => null, write = () => {} }) {
  const data = reactive({ summary:null, liveSummary:null, tasks:[], recent:[], nextCursor:null, detail:null, error:'', detailError:'', pollError:'', loading:false, moreLoading:false, detailLoading:false, panelOpen:false, pickerOpen:false, notifications:[], preferences:defaults(), filters:{period:'today',from:'',to:'',scene:'',provider:'',model:''}, updatedAt:null })
  const tracker = createCompletionTracker({read,write})
  let account = null, epoch = 0, panelGeneration = 0, detailGeneration = 0, pollGeneration = 0, pollPending = null, appliedQuery = null
  function setAccount(next) {
    if (next === account) return
    account = next; epoch++; panelGeneration++; detailGeneration++; pollPending = null; appliedQuery = null
    Object.assign(data, { summary:null,liveSummary:null,tasks:[],recent:[],nextCursor:null,detail:null,error:'',detailError:'',pollError:'',loading:false,moreLoading:false,detailLoading:false,panelOpen:false,pickerOpen:false,notifications:[],preferences:defaults(),updatedAt:null,filters:{period:'today',from:'',to:'',scene:'',provider:'',model:''} })
    try {
      const saved = JSON.parse(read(`mirror.pet.preferences.${account}`) || 'null')
      if (saved) data.preferences = { character:PETS.some(p=>p.id===saved.character) ? saved.character:'auto', hidden:saved.hidden === true, position:saved.position && Number.isFinite(saved.position.x) && Number.isFinite(saved.position.y) ? saved.position:null }
    } catch { /* Invalid or unavailable storage starts with default preferences. */ }
    tracker.reset()
  }
  function setPreference(patch) {
    data.preferences = {...data.preferences,...patch}
    try { write(`mirror.pet.preferences.${account}`, JSON.stringify(data.preferences)) } catch { /* Current session remains usable. */ }
  }
  async function loadPanel() {
    if (!account) return
    const token = epoch, generation = ++panelGeneration
    data.loading = true; data.error = ''
    try {
      const query = usageQuery(data.filters)
      const [summary, page] = await Promise.all([api.summary(query), api.tasks({...query,limit:30})])
      if (token !== epoch || generation !== panelGeneration) return
      appliedQuery = { ...query }
      data.summary = summary; data.tasks = page.items || []; data.nextCursor = page.next_cursor || null; data.updatedAt = new Date().toISOString()
    } catch (cause) { if (token === epoch && generation === panelGeneration) data.error = cause.message || '用量暂时无法读取' }
    finally { if (token === epoch && generation === panelGeneration) data.loading = false }
  }
  async function loadMore() {
    if (!account || !appliedQuery || !data.nextCursor || data.loading || data.moreLoading) return
    const token = epoch, generation = panelGeneration
    data.moreLoading = true
    try {
      const page = await api.tasks({...appliedQuery,limit:30,before:data.nextCursor})
      if (token !== epoch || generation !== panelGeneration) return
      data.tasks = [...new Map([...data.tasks,...page.items].map(task=>[task.id,task])).values()]
      data.nextCursor = page.next_cursor || null
    } catch (cause) { if (token === epoch && generation === panelGeneration) data.error = cause.message || '更多记录读取失败' }
    finally { if (token === epoch) data.moreLoading = false }
  }
  async function openDetail(id) {
    if (!account) return
    const token = epoch, generation = ++detailGeneration
    data.panelOpen = true; data.detailLoading = true; data.detailError = ''; data.detail = null
    try {
      const detail = await api.detail(id)
      if (token === epoch && generation === detailGeneration) data.detail = detail
    } catch (cause) { if (token === epoch && generation === detailGeneration) data.detailError = cause.message || '任务明细读取失败' }
    finally { if (token === epoch && generation === detailGeneration) data.detailLoading = false }
  }
  function clearDetail() { detailGeneration++; data.detail = null; data.detailLoading = false; data.detailError = '' }
  function returnToOverview() {
    clearDetail()
    if (!data.summary && !data.loading) return loadPanel()
  }
  function poll({seed = false, claim = callback => callback()} = {}) {
    if (!account) return Promise.resolve()
    if (pollPending) return pollPending
    const token = epoch, owner = account, generation = pollGeneration
    const isCurrent = () => token === epoch && generation === pollGeneration
    const pending = Promise.all([api.summary({period:'today'}),api.tasks({limit:30})]).then(async ([summary,page]) => {
      if (!isCurrent()) return
      data.liveSummary = summary; data.recent = page.items || []; data.pollError = ''
      await claim(() => {
        if (!isCurrent()) return
        const incoming = tracker.accept(owner, data.recent, {seed})
        data.notifications = [...data.notifications,...incoming].slice(-5)
      })
    }).catch(cause => { if (isCurrent()) data.pollError = cause.message || '用量暂时无法读取' }).finally(() => { if (isCurrent()) pollPending = null })
    pollPending = pending
    return pending
  }
  function suspend() { pollGeneration++; pollPending = null; data.notifications = []; tracker.reset() }
  return {data,setAccount,setPreference,loadPanel,loadMore,openDetail,clearDetail,returnToOverview,poll,suspend}
}
