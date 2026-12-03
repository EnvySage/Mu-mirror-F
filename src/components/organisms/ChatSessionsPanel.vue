<script setup>
/**
 * ChatSessionsPanel —— 会话列表面板（抽屉与桌面常驻栏共用，T-F-R6 任务 B）
 *
 * 形态由 variant prop 控制：
 *  - 'drawer'：抽屉内嵌（带头部标题/新会话/关闭），close 可用
 *  - 'rail'：桌面 ≥1440px 右侧常驻栏（带紧凑头部：新话题按钮置顶），无关闭
 *
 * 内容 = 原抽屉逻辑原样迁移：今天/昨天/更早分组、组内 updated_at 倒序、
 * active 会话高亮、点击切换、删除按钮。
 * 数据走 chat store（fetchSessions 由父级触发），组件内不发请求。
 */
import { computed } from 'vue'
import { useChatStore } from '@/stores/chat'
import { timeAgo } from '@/utils/time'

const props = defineProps({
  /** drawer = 抽屉形态（带关闭）；rail = 常驻栏形态 */
  variant: { type: String, default: 'drawer' },
  /** 当前打开会话的会话标题（rail 头部展示） */
  activeTitle: { type: String, default: '' },
})
const emit = defineEmits(['close', 'new-session', 'open-session', 'remove-session'])

const chat = useChatStore()

const isRail = computed(() => props.variant === 'rail')

// ==================== 日期分组：今天 / 昨天 / 更早（自 ChatView 迁入） ====================

/** Use the server's fixed Asia/Shanghai calendar day for daily sessions. */
function shanghaiDayKey(value) {
  if (!value) return ''
  if (typeof value === 'string' && !/[T ]\d{2}:\d{2}/.test(value)) {
    const m = value.match(/^(\d{4})-(\d{2})-(\d{2})/)
    if (m) return `${m[1]}-${m[2]}-${m[3]}`
  }
  const date = value instanceof Date ? value : new Date(String(value).replace(' ', 'T'))
  if (Number.isNaN(date.getTime())) return ''
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(date)
  const part = type => parts.find(item => item.type === type)?.value || ''
  return `${part('year')}-${part('month')}-${part('day')}`
}

function shanghaiDayOffset(offset) {
  const base = new Date(`${shanghaiDayKey(new Date())}T12:00:00+08:00`)
  base.setTime(base.getTime() + offset * 24 * 60 * 60 * 1000)
  return shanghaiDayKey(base)
}

const todayKey = computed(() => shanghaiDayOffset(0))
const yesterdayKey = computed(() => shanghaiDayOffset(-1))

/** 分组后的会话列表：组间按 今天 → 昨天 → 更早，组内 updated_at 倒序 */
const groupedSessions = computed(() => {
  const groups = [
    { key: 'today', label: '今天', items: [] },
    { key: 'yesterday', label: '昨天', items: [] },
    { key: 'earlier', label: '更早', items: [] },
  ]
  const byKey = Object.fromEntries(groups.map(g => [g.key, g]))
  const sorted = [...chat.sessions].sort((a, b) =>
    String(b.updated_at || '').localeCompare(String(a.updated_at || ''))
  )
  for (const s of sorted) {
    const k = s.dayKey || s.day_key || shanghaiDayKey(s.updated_at || s.created_at)
    if (k === todayKey.value) byKey.today.items.push(s)
    else if (k === yesterdayKey.value) byKey.yesterday.items.push(s)
    else byKey.earlier.items.push(s)
  }
  return groups.filter(g => g.items.length > 0)
})
</script>

<template>
  <div :class="['sessions-panel', `sessions-panel-${variant}`]">
    <div class="sessions-head">
      <div class="sessions-head-copy">
        <span class="sessions-title">历史会话</span>
        <small v-if="isRail" class="sessions-count-pill">{{ chat.sessions.length }} 组存档</small>
      </div>
      <div class="sessions-head-actions">
        <button class="sessions-new" @click="emit('new-session')">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" style="width:12px;height:12px"><path d="M12 5v14M5 12h14"/></svg>
          回到今日
        </button>
        <button v-if="!isRail" class="sessions-close" @click="emit('close')">关闭</button>
      </div>
    </div>

    <!-- rail 形态：当前会话名（空态给引导词） -->
    <div v-if="isRail" class="sessions-active">
      <span class="sessions-active-kicker">CURRENT</span>
      <b>{{ activeTitle || '新话题草稿' }}</b>
    </div>

    <div class="sessions-list">
      <div v-if="chat.sessionsLoading && !chat.sessions.length" class="sessions-empty">加载中…</div>
      <div v-else-if="!chat.sessions.length" class="sessions-empty">还没有会话 · 开始第一次提问吧</div>
      <template v-else>
        <section v-for="group in groupedSessions" :key="group.key" class="session-group">
          <div class="session-group-label">{{ group.label }}</div>
          <div
            v-for="s in group.items"
            :key="s.id"
            :class="['session-item', { active: s.id === chat.activeSessionId }]"
          >
            <button type="button" class="session-item-main" :aria-current="s.id === chat.activeSessionId ? 'true' : undefined" @click="emit('open-session', s.id)">
              <span class="session-item-title">{{ s.title || '未命名会话' }}</span>
              <span class="session-item-time">{{ timeAgo(s.updated_at) }}</span>
            </button>
            <button type="button" class="session-item-del" :aria-label="`删除会话：${s.title || '未命名会话'}`" title="删除会话" @click="emit('remove-session', s.id)">
              <svg viewBox="0 0 24 24" fill="none" stroke-width="2"><path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6M10 11v6M14 11v6"/></svg>
            </button>
          </div>
        </section>
      </template>
    </div>

    <footer v-if="isRail" class="sessions-rail-foot" aria-hidden="true">
      <span class="sessions-foot-code">DIALOGUE ARCHIVE</span>
    </footer>
  </div>
</template>

<style scoped>
/* 样式与原抽屉一致；形态差异（padding/头部）由 variant 类控制 */
.sessions-panel { display: flex; flex-direction: column; min-height: 0; flex: 1; }
.sessions-head { display: flex; justify-content: space-between; align-items: center; gap: 6px; padding: 14px 16px 8px; }
.sessions-head-copy { display: flex; align-items: center; gap: 6px; min-width: 0; flex: 1; }
.sessions-panel-rail .sessions-head { padding: 10px 10px 6px; }
.sessions-title { font-family: var(--font-display); font-size: 16px; font-weight: 800; white-space: nowrap; }
.sessions-panel-rail .sessions-title { color: #f4f9ff; font-size: 17px; letter-spacing: .01em; }
.sessions-count-pill { padding: 1px 6px; background: #50edfa1f; border: 1px solid #50edfa66; color: #7ff4ff; font: 700 10px var(--font-display); letter-spacing: .02em; white-space: nowrap; flex: none; }
.sessions-head-actions { display: flex; gap: 10px; align-items: center; flex: none; }
.sessions-new {
  display: inline-flex; align-items: center; gap: 4px;
  font-size: 12.5px; color: var(--accent); cursor: pointer; font-weight: 700;
}
.sessions-panel-rail .sessions-new { padding: 4px 10px; background: #103274; border: 1px solid #50edfa70; color: #8af7ff; transform: skew(-6deg); transition: background .18s, color .18s; }
.sessions-panel-rail .sessions-new:hover { background: var(--cyan); color: var(--night); }
.sessions-new:hover { color: var(--accent-hover); }
.sessions-new svg { width: 12px; height: 12px; }
.sessions-close { font-size: 14.5px; color: var(--text-mid); padding: 6px 2px; cursor: pointer; }

/* rail 当前会话名（单行截断） */
.sessions-active {
  display: flex; align-items: center; gap: 7px;
  margin: 4px 12px 6px; padding: 7px 10px;
  background: #061333b8; border-left: 3px solid #ee246a;
  font-size: 12px; color: #cde5ff;
}
.sessions-active-kicker { flex: none; font: italic 800 10px var(--font-display); color: #e2ff5c; letter-spacing: .08em; }
.sessions-active b { flex: 1; min-width: 0; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }

.sessions-list { flex: 1; min-height: 0; overflow-y: auto; padding: 4px 10px 16px; scrollbar-width: thin; scrollbar-color: #50edfa45 transparent; }
.sessions-empty {
  text-align: center; color: var(--text-low); font-size: 13px;
  padding: 30px 0;
}
.sessions-panel-rail .sessions-empty { color: #b7d3f5; }
.session-group { margin-bottom: 6px; }
.session-group-label {
  font-family: var(--font-mono); font-size: 10.5px; letter-spacing: .16em;
  color: var(--text-low);
  margin: 14px 8px 6px;
  display: flex; align-items: center; gap: 10px;
}
.sessions-panel-rail .session-group-label { color: #7cd8f0; }
.session-group-label::after { content: ""; flex: 1; height: 1px; background: var(--line); }
.sessions-panel-rail .session-group-label::after { background: #64a7ef3d; }
.session-group:first-child .session-group-label { margin-top: 6px; }
.session-item {
  display: flex; align-items: center; gap: 8px;
  padding: 0 9px; margin-bottom: 5px; border-radius: var(--radius-sm);
  transition: background .15s, transform .15s;
}
.sessions-panel-rail .session-item { background: #0f2c64b0; border: 1px solid #6cb5f52b; border-radius: 12px 4px 12px 4px; }
.session-item:hover { background: var(--ink-2); }
.sessions-panel-rail .session-item:hover { background: #183d82; border-color: #50edfa80; transform: translateX(2px); }
.session-item.active { box-shadow: inset 0 0 0 1.5px var(--accent); background: var(--accent-soft); }
.sessions-panel-rail .session-item.active { background: linear-gradient(135deg, #6df3fc, #43dce9); border-color: transparent; box-shadow: 0 10px 22px -6px #50edfa66, 4px 4px 0 #ee246a, inset 0 1px 0 #ffffff99; }
.session-item-main { flex: 1; min-width: 0; padding: 10px 0; cursor: pointer; text-align: left; }
.session-item :is(.session-item-main, .session-item-del):focus-visible { outline:2px solid var(--accent); outline-offset:2px; }
.session-item-title {
  display: block;
  font-size: 13px; font-weight: 700; color: var(--text-hi);
  white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
}
.sessions-panel-rail .session-item-title { color: #eef6ff; }
.sessions-panel-rail .session-item.active .session-item-title { color: #071940; font-weight: 900; }
.session-item-time { display:block; font-family: var(--font-mono); font-size: 11px; color: var(--text-low); margin-top: 3px; }
.sessions-panel-rail .session-item-time { color: #9fc4ee; }
.sessions-panel-rail .session-item.active .session-item-time { color: #163b78; }
.session-item-del {
  width: 26px; height: 26px; border-radius: 8px; flex-shrink: 0;
  display: grid; place-items: center; opacity: 0; transition: opacity .15s;
}
.sessions-panel-rail .session-item-del { opacity: .65; }
.session-item:hover .session-item-del,.session-item:focus-within .session-item-del { opacity: 1; }
.session-item-del svg { width: 13px; height: 13px; stroke: var(--danger); fill: none; }
.sessions-panel-rail .session-item-del svg { stroke: #ff8fb3; }
.sessions-panel-rail .session-item.active .session-item-del svg { stroke: #9d1546; }
.session-item-del:hover { background: var(--danger-bg); }
.sessions-rail-foot { margin-top: auto; padding: 10px 14px 144px; border-top: 1px dashed #69acf340; background: linear-gradient(180deg, transparent, #051130b0); }
.sessions-foot-code { display: block; font: italic 800 11px var(--font-display); letter-spacing: .12em; color: #50edfa88; }
@media (hover:none) { .session-item-del { width:40px; height:40px; opacity:1; } }
</style>
