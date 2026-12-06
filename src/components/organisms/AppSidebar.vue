<script setup>
import { computed, ref } from 'vue'
import { useNavIndicatorMotion } from '@/motion/useNavIndicatorMotion'
import { useRouter, useRoute } from 'vue-router'
import { useUIStore } from '@/stores/ui'
import { useAuthStore } from '@/stores/auth'
import { useGlossaryStore } from '@/stores/glossary'
import { usePresentationMode } from '@/composables/usePresentationMode'
const router = useRouter(), route = useRoute(), ui = useUIStore(), auth = useAuthStore(), glossary = useGlossaryStore()
const presentation = usePresentationMode()
const activePage = computed(() => route.name)
const navEl = ref(null), trackEl = ref(null)
useNavIndicatorMotion(navEl, trackEl, activePage, '.nav-row.active', { skewY: -3 })
const today = new Date()
const dateLabel = new Intl.DateTimeFormat('zh-CN', { timeZone: 'Asia/Shanghai', month: '2-digit', day: '2-digit' }).format(today)
const weekday = new Intl.DateTimeFormat('en', { timeZone: 'Asia/Shanghai', weekday: 'short' }).format(today)
const nav = [
 { page:'records', label:'日常记录', en:'RECORDS', path:'M4 5h16M4 12h16M4 19h10', featured: true },
 { page:'ledger', label:'记账与愿望', en:'LEDGER', path:'M5 3h14v18l-3-2-4 2-4-2-3 2zM8 8h8M8 12h8M8 16h5', glass: true, tone: 'ledger' },
 { page:'chat', label:'与我对话', en:'DIALOGUE', path:'M4 4h16v13H9l-5 4V4zM8 9h8M8 13h5', glass: true, tone: 'dialogue' },
 { page:'mirror', label:'我的镜子', en:'MIRROR', path:'M12 3a8 8 0 1 0 0 16 8 8 0 0 0 0-16ZM12 19v3M8 22h8M8 10l3-3' },
 { page:'vault', label:'记忆资产', en:'ARCHIVE', path:'M3 4h18v5H3zM5 9v12h14V9M9 13h6' },
 { page:'gallery', label:'展览馆', en:'GALLERY', path:'M3 4h18v16H3zM6 7h12v10H6zM12 8l3 4-3 4-3-4z' },
 { page:'tarot', label:'偶然回声', en:'TAROT', path:'M6 2h12v20H6zM12 6l3 6-3 6-3-6z' },
 { page:'calendar', label:'时间日历', en:'CALENDAR', path:'M8 2v5M16 2v5M3 10h18M4 5h16v16H4z', agenda: true, tone: 'calendar' },
]
const projects = [{ label:'MU聊',url:'http://112.74.94.42:90/' },{ label:'XS Blog',url:'https://envysage.github.io/XS-Blog/' },{ label:'暮云音乐',url:'http://112.74.94.42/' }]
function switchPage(page) {
 if (!ui.confirmNavigationDrafts()) return
 ui.approveNavigation(router.resolve({ name: page }).fullPath)
 if (page === 'records') ui.sidebarSelectedDate = null
 ui.switchPage(page, true)
 router.push({ name: page })
}
</script>
<template>
 <aside class="sidebar" aria-label="主导航">
  <div class="sidebar-scroll">
  <a class="brand" href="/records" @click.prevent="switchPage('records')"><img class="brand-icon" src="/mirror-app-icon.png" alt=""><span class="brand-name">MIRROR<small>记录，让自己显影</small></span></a>
  <div class="sidebar-date"><strong>{{ dateLabel.replace('/', '.') }}</strong><span>{{ weekday }}<i>今天也值得被记住</i></span></div>
  <nav ref="navEl" class="sidebar-nav">
   <div ref="trackEl" class="nav-track" aria-hidden="true" />
   <button v-for="item in nav" :key="item.page" :class="['nav-row',{active:activePage===item.page,'is-featured':item.featured,'is-glass':item.glass ,'is-agenda':item.agenda,['tone-' + (item.tone || '')]: !!item.tone}]" :aria-current="activePage===item.page?'page':undefined" @click="switchPage(item.page)">
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path :d="item.path" /></svg>
    <span><b>{{ item.en }}</b><small>{{ item.label }}</small></span><span v-if="activePage===item.page" class="nav-arrow" aria-hidden="true">◀</span>
   </button>
  </nav>
  <button class="sidebar-write" @click="ui.openWriteModal()"><span aria-hidden="true">＋</span> 写下此刻 <small>NEW RECORD</small></button>
  <div class="sidebar-bottom">
   <button :class="['settings-row',{active:activePage==='settings'}]" @click="switchPage('settings')"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M4 7h16M4 17h16M9 4v6M15 14v6"/></svg>设置<span v-if="glossary.pendingCount" class="pending">{{ glossary.pendingCount }}</span></button>
   <button class="presentation-mode-button" type="button" aria-label="切换到手机布局" title="切换到手机布局" @click="presentation.toggleMode()"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><rect x="7" y="2" width="10" height="20" rx="1.5"/><path d="M10 5h4M11 19h2"/></svg>手机布局</button>
   <div class="user-row"><div class="user-avatar">{{ (auth.user?.username || 'M').slice(0,1).toUpperCase() }}</div><div><strong>{{ auth.user?.username || 'Mirror' }}</strong><span>属于你的生活存档</span></div><span class="online-dot" title="已登录" /></div>
   <a class="author" href="https://github.com/EnvySage" target="_blank" rel="noopener noreferrer">Made by EnvySage <span>↗</span></a>
   <div class="projects"><a v-for="p in projects" :key="p.label" :href="p.url" target="_blank" rel="noopener noreferrer">{{ p.label }}</a></div>
  </div>
  </div>
  <div v-if="$slots.music" class="sidebar-music"><slot name="music" /></div>
 </aside>
</template>
<style scoped>
.sidebar { display:none; flex:0 0 var(--sidebar-width); width:var(--sidebar-width); min-height:0; flex-direction:column; background:#040d30f2; border-right:1px solid #5580cf38; color:white; }
.sidebar-scroll { display:flex; flex:1; min-height:0; flex-direction:column; padding:22px 16px 14px; overflow-y:auto; scrollbar-width:thin; scrollbar-color:#5580cf44 transparent; }
.sidebar-music { flex:none; padding:8px 13px 10px; border-top:1px solid #70b9df27; }
@media(min-width:900px){.sidebar{display:flex}}
.brand{display:flex;gap:9px;align-items:center;padding:0 6px;color:white}.brand-icon{width:40px;height:40px;flex:none;object-fit:contain}.brand-name{font:italic 900 29px/.85 var(--font-display);letter-spacing:-.04em}.brand-name small{display:block;font:10px/1.4 var(--font);letter-spacing:.08em;color:#9db7e5;margin-top:5px}
.sidebar-date{margin:22px 6px 18px;display:flex;gap:11px;align-items:center}.sidebar-date strong{font:italic 700 39px/1 var(--font-display);letter-spacing:-.04em}.sidebar-date>span{font:700 16px/1.25 var(--font-display);color:var(--cyan);text-transform:uppercase}.sidebar-date i{display:block;font:normal 9px/1.7 var(--font);color:#8ba5cf}
.sidebar-nav{display:flex;flex-direction:column;gap:6px}.nav-row{position:relative;display:flex;align-items:center;gap:12px;width:100%;min-height:var(--nav-row-height);padding:8px 14px;text-align:left;color:#91b0e2;isolation:isolate;transition:color .18s,transform .18s}.nav-row::before{content:'';position:absolute;inset:0;z-index:-1;background:transparent;transform:skewY(-3deg);border-left:3px solid transparent}.nav-row svg{width:19px;height:19px;flex-shrink:0}.nav-row b{display:block;font:italic 800 22px/.95 var(--font-display);letter-spacing:.015em}.nav-row small{display:block;font-size:10px;margin-top:4px}.nav-row:hover{color:white;transform:translateX(3px)}.nav-row.active{color:var(--night)}.nav-row.active::before{background:var(--cyan);border-left-color:white;box-shadow:4px 4px 0 var(--electric)}.nav-arrow{margin-left:auto;font-size:11px}
.sidebar-write{margin:18px 6px 12px;padding:10px 10px;background:linear-gradient(135deg,#ffffff,#e7f6ff);color:var(--night);font-size:13px;font-weight:800;border-radius:12px 4px 12px 4px;transform:skew(-6deg);box-shadow:0 12px 24px -8px #ee246a66,4px 4px 0 var(--pink),inset 0 1px 0 #ffffff;flex-shrink:0;transition:transform .2s,box-shadow .2s}.sidebar-write:hover{transform:skew(-6deg) translateY(-2px);box-shadow:0 16px 28px -8px #ee246a88,5px 5px 0 var(--pink)}.sidebar-write>span{font-size:17px;margin-right:5px}.sidebar-write small{display:block;font:italic 700 10.5px var(--font-display);letter-spacing:.08em;margin-left:15px}
.sidebar-bottom{margin-top:auto;padding:14px 6px 0}.settings-row{display:flex;align-items:center;gap:10px;color:#a7bfe7;font-size:12px;width:100%;padding:7px 0 11px}.settings-row svg{width:18px;height:18px}.settings-row.active{color:var(--cyan)}.pending{margin-left:auto;background:var(--pink);color:white;padding:1px 6px;border-radius:999px}
.presentation-mode-button { display:flex; align-items:center; gap:10px; width:100%; padding:7px 0 10px; color:#a7bfe7; font-size:12px; }
.presentation-mode-button svg { width:18px; height:18px; }
.user-row{border-top:1px solid #5275b43d;padding:13px 0 11px;display:flex;gap:9px;align-items:center}.user-avatar{width:31px;height:33px;display:grid;place-items:center;background:linear-gradient(145deg,#194692,#102b60);color:var(--cyan);font:italic 800 21px var(--font-display);border-radius:9px 3px 11px 3px;box-shadow:0 6px 14px -4px #020b29b0,inset 0 1px 0 #50edfa66}.user-row strong{display:block;font-size:12px}.user-row span{display:block;color:#809cc7;font-size:9px}.user-row .online-dot{margin-left:auto;width:6px;height:6px;background:var(--cyan);border-radius:50%;box-shadow:0 0 8px #50edfa}.author{display:flex;justify-content:space-between;color:#91aad3;font:12px var(--font-display)}.projects{display:flex;gap:12px;margin-top:8px}.projects a{color:#7794c1;font-size:9px}
.sidebar-nav { position:relative; --nav-row-height:56px; }
.nav-row { height:var(--nav-row-height); min-height:var(--nav-row-height); z-index:1; }
.nav-track { position:absolute; left:0; top:0; height:var(--nav-row-height); opacity:0; border-radius:10px 4px 10px 4px; background:linear-gradient(120deg,#5df2ff,#38d9f0); border-left:3px solid white; box-shadow:0 12px 26px -8px #50edfa70,4px 4px 0 var(--electric),inset 0 1px 0 #ffffffa6; pointer-events:none; }
.nav-row.active::before { background:none; border-color:transparent; box-shadow:none; }
.nav-row.is-featured:not(.active) { color:#f2f9ff; }
.nav-row.is-featured:not(.active)::before { border-radius:10px 4px 10px 4px; background:linear-gradient(118deg,#50edfa33,#1762ff47 68%,#0a24685e); border-left-color:var(--cyan); box-shadow:3px 3px 0 #ee246ab8,inset 0 1px 0 #b8f7ff52; }
.nav-row.is-featured:not(.active) svg { color:var(--cyan); }
.nav-row.is-featured:not(.active) b { color:#ffffff; text-shadow:0 0 14px #50edfa44; }
.nav-row.is-featured:not(.active) small { color:#9eefff; font-weight:600; }
.nav-row.is-featured:not(.active):hover::before { background:linear-gradient(118deg,#50edfa47,#1762ff59 68%,#0a246873); box-shadow:4px 4px 0 var(--pink),inset 0 1px 0 #d4fbff70; }
.nav-row.is-glass:not(.active) { color:#eaf7ff; }
.nav-row.is-glass:not(.active)::before { border-radius:10px 4px 10px 4px; border:1px solid #50edfa5c; border-left:3px solid var(--cyan); background:linear-gradient(118deg,#0a2360a8,#123a7e66 62%,#082050a8); box-shadow:3px 3px 0 #0a1a4a99,0 10px 24px -12px #020a2ecc,inset 0 1px 0 #b8f7ff38; backdrop-filter:blur(9px); }
.nav-row.is-glass:not(.active) svg { color:var(--cyan); }
.nav-row.is-glass:not(.active) b { color:#ffffff; text-shadow:0 0 14px #50edfa40; }
.nav-row.is-glass:not(.active) small { color:#9eefff; font-weight:600; }
.nav-row.is-glass:not(.active):hover::before { background:linear-gradient(118deg,#10409a9e,#1a4b9a73 62%,#0b2d6bb8); box-shadow:4px 4px 0 var(--pink),0 14px 28px -12px #020a2ecc,inset 0 1px 0 #d4fbff5e; }
.nav-row.is-agenda:not(.active) { margin-top:8px; color:var(--night); }
.nav-row.is-agenda:not(.active)::before { border-radius:12px 4px 12px 4px; border-left:3px solid var(--pink); background:linear-gradient(135deg,#ffffff,#e7f6ff); box-shadow:0 12px 24px -8px #ee246a66,4px 4px 0 var(--pink),inset 0 1px 0 #ffffff; }
.nav-row.is-agenda:not(.active) svg { color:#b4215c; }
.nav-row.is-agenda:not(.active) b { color:var(--night); }
.nav-row.is-agenda:not(.active) small { color:#3a5f8f; font-weight:700; }
.nav-row.is-agenda:not(.active):hover::before { box-shadow:0 16px 28px -8px #ee246a88,5px 5px 0 var(--pink),inset 0 1px 0 #ffffff; }
.nav-row.tone-ledger:not(.active)::before { border-color:#ffcf6b8f; border-left-color:#ffcf6b; background:linear-gradient(118deg,#3a260b9e,#65400f73 62%,#2a1a05a8); box-shadow:3px 3px 0 #7a4b10a8,0 10px 24px -12px #1a1000cc,inset 0 1px 0 #ffe7a938; }
.nav-row.tone-ledger:not(.active) svg { color:#ffcf6b; }
.nav-row.tone-ledger:not(.active) b { color:#fff7e2; text-shadow:0 0 14px #ffcf6b40; }
.nav-row.tone-ledger:not(.active) small { color:#ffe3a8; }
.nav-row.tone-ledger:not(.active):hover::before { background:linear-gradient(118deg,#4d320f9e,#7a4c1473 62%,#332006b8); box-shadow:4px 4px 0 #b06a1a,inset 0 1px 0 #ffe7a95e; }
.nav-row.tone-dialogue:not(.active)::before { border-color:#b48cff8f; border-left-color:#b48cff; background:linear-gradient(118deg,#24104f9e,#3d1c7e73 62%,#180a38a8); box-shadow:3px 3px 0 #4a2690a8,0 10px 24px -12px #0c0424cc,inset 0 1px 0 #e2d4ff38; }
.nav-row.tone-dialogue:not(.active) svg { color:#c9a8ff; }
.nav-row.tone-dialogue:not(.active) b { color:#f6efff; text-shadow:0 0 14px #b48cff40; }
.nav-row.tone-dialogue:not(.active) small { color:#d9c4ff; }
.nav-row.tone-dialogue:not(.active):hover::before { background:linear-gradient(118deg,#30175f9e,#4d269a73 62%,#1f0d47b8); box-shadow:4px 4px 0 #7b4bd6,inset 0 1px 0 #efe6ff5e; }
.nav-row.tone-calendar:not(.active)::before { border-left-color:#a8e600; background:linear-gradient(135deg,#ffffff,#ecffc0); box-shadow:0 12px 24px -8px #a8e60066,4px 4px 0 #a8e600,inset 0 1px 0 #ffffff; }
.nav-row.tone-calendar:not(.active) svg { color:#6b8f00; }
.nav-row.tone-calendar:not(.active) small { color:#4b6410; }
.nav-row.tone-calendar:not(.active):hover::before { box-shadow:0 16px 28px -8px #a8e60088,5px 5px 0 #a8e600,inset 0 1px 0 #ffffff; }
@media(max-height:980px){
  .sidebar-scroll{padding:14px 14px 10px}
  .brand-icon{width:36px;height:36px}
  .brand-name{font-size:26px}
  .sidebar-date{margin:12px 6px 10px}
  .sidebar-date strong{font-size:33px}
  .sidebar-nav{gap:4px;--nav-row-height:46px}
  .nav-row{padding:6px 12px;gap:11px}
  .nav-row b{font-size:19px}
  .nav-row small{margin-top:2px;font-size:9.5px}
  .sidebar-write{margin:11px 6px 8px;padding:8px 10px}
  .sidebar-bottom{padding-top:6px}
  .settings-row,.presentation-mode-button{padding:5px 0 7px}
  .user-row{padding:9px 0 8px}
  .projects{margin-top:5px}
}
@media(max-height:820px){
  .sidebar-scroll{padding:11px 13px 8px}
  .sidebar-date{margin:9px 6px 8px}
  .sidebar-date strong{font-size:29px}
  .sidebar-nav{gap:3px;--nav-row-height:41px}
  .nav-row b{font-size:18px}
  .sidebar-write{margin:9px 6px 6px;padding:7px 9px}
  .settings-row,.presentation-mode-button{padding:4px 0 5px}
  .user-row{padding:7px 0 6px}
}
</style>
