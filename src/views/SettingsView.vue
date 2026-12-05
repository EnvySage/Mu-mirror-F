<script setup>
import { useSettingsView } from '@/composables/useSettingsView'
import { useGlossaryStore } from '@/stores/glossary'
import MusicLibrarySettings from '@/components/organisms/MusicLibrarySettings.vue'
import GlossaryLibrary from '@/components/organisms/GlossaryLibrary.vue'
import ChatMemoryPanel from '@/components/organisms/ChatMemoryPanel.vue'
const { reportAchievementActivity, vReadEnd, PageMasthead, ref, SettingsItem, SelectMenu, router, settingsStore, auth, presentation, uiSfxEnabled, setUiSfxEnabled, homePage, scrollArea, activeSection, sections, trackSection, jumpSection, setHomePage, halfLifeDraft, halfLifeEditing, halfLifeValue, effectiveHalfLife, lookbackSelectOptions, lookbackSaving, lookbackValue, onLookbackChange, setDefaultRecordMode, saveHalfLife, halfLifePreview, exportingKind, handleExport, handleLogout } = useSettingsView()
const glossary = useGlossaryStore()
const showPersonalChatMemory = ref(false)
</script>

<template>
  <div class="page settings-page">
    <div ref="scrollArea" class="page-content" @scroll.passive="trackSection">
      <PageMasthead title="设置" english="SYSTEM" description="让镜子按你的方式，理解你的生活" />
      <div class="settings-identity"><span class="settings-config" aria-hidden="true">CONFIG!</span><span class="settings-emblem" aria-hidden="true">M/</span><div><span class="settings-kicker">MAKE YOUR OWN RULES</span><h2>你的镜子，<br>由你设定。</h2><p>{{ auth.user?.username || 'Mirror' }} 的个人空间</p></div></div>
      <div v-if="settingsStore.error" class="settings-load-error" role="alert">{{ settingsStore.error }}<button class="p3-link" @click="settingsStore.fetchSettings()">重试</button></div>
      <div class="settings-console">
      <nav class="settings-index" aria-label="设置分区">
        <span class="settings-index-caption" aria-hidden="true">TUNE YOUR MIRROR ↘</span>
        <a v-for="([id, english, label], index) in sections" :key="id" :href="'#settings-' + id" :aria-current="activeSection === 'settings-' + id ? 'location' : undefined" @click.prevent="jumpSection('settings-' + id)"><small>0{{ index + 1 }}</small><span><b>{{ english }}</b><em>{{ label }}</em></span><strong v-if="id === 'glossary' && glossary.pendingCount" class="settings-index-dot" :aria-label="`${glossary.pendingCount} 个待确认词条`" /><i aria-hidden="true">↗</i></a>
      </nav>
      <div class="settings-wrap">
      <div v-read-end="{ key: 'presentation', onRead: () => reportAchievementActivity('settings.section_viewed', 'presentation') }" class="settings-group" id="settings-presentation">
        <div class="settings-group-title">页面呈现</div>
        <div class="settings-card card presentation-settings">
          <div class="presentation-setting"><div><strong>当前布局</strong><small>切换不会中断正在进行的对话</small></div><div class="presentation-buttons"><button :aria-pressed="presentation.override.value === 'auto'" @click="presentation.requestMode('auto')">自动</button><button :aria-pressed="presentation.mode.value === 'mobile' && presentation.override.value !== 'auto'" @click="presentation.requestMode('mobile')">手机</button><button :aria-pressed="presentation.mode.value === 'desktop' && presentation.override.value !== 'auto'" @click="presentation.requestMode('desktop')">桌面</button></div></div>
          <div class="presentation-setting"><div><strong>界面音效</strong><small>为菜单切换、卡片翻页和确认操作添加轻量玻璃触感反馈</small></div><div class="presentation-buttons"><button type="button" :aria-pressed="uiSfxEnabled" @click="setUiSfxEnabled(true)">开启</button><button type="button" :aria-pressed="!uiSfxEnabled" @click="setUiSfxEnabled(false)">静音</button></div></div>
          <label class="presentation-setting"><span><strong>默认首页</strong><small>自动进入记录；也可以固定进入对话</small></span><select aria-label="默认首页" :value="homePage" @change="setHomePage($event.target.value)"><option value="auto">自动</option><option value="chat">对话</option><option value="records">记录</option></select></label>
        </div>
      </div>
      <div class="settings-group" id="settings-music">
        <div class="settings-group-title">本地音乐</div>
        <div class="settings-card card"><MusicLibrarySettings /></div>
      </div>
      <div class="settings-group" id="settings-model">
        <div class="settings-group-title">模型中心</div>
        <div class="settings-card card">
          <SettingsItem icon="chat" icon-bg="var(--accent)" label="管理 AI 模型" :description="settingsStore.settings.ai_model || '添加模型配置，选择你的对话搭档'" action="none"><template #append><button class="test-btn" @click="router.push('/models')">进入模型中心</button></template></SettingsItem>
          <SettingsItem icon="sparkle" icon-bg="var(--processing)" label="记忆检索模型" :description="settingsStore.settings.embedding_source === 'api' ? '远程 API 服务' : '本地 BGE-m3（1024 维）'" action="none"><template #append><button class="test-btn" @click="router.push({ path: '/models', query: { tab: 'embedding' } })">管理检索</button></template></SettingsItem>
        </div>
      </div>

      <div v-read-end="{ key: 'authorization', onRead: () => reportAchievementActivity('settings.section_viewed', 'authorization') }" class="settings-group" id="settings-authorization">
        <div class="settings-group-title">AI 使用与授权</div>
        <div class="settings-card card">
          <div class="record-mode-setting">
            <div><b>新记录默认方式</b><p>只影响之后新建的记录，每条记录仍可单独选择。</p></div>
            <div class="protocol-chips" role="group" aria-label="新记录默认方式">
              <button :class="['chip', { selected: settingsStore.settings.default_record_mode === 'ONLY_SAVE' }]" :disabled="settingsStore.loading" @click="setDefaultRecordMode('ONLY_SAVE')">仅保存</button>
              <button :class="['chip', { selected: settingsStore.settings.default_record_mode === 'AI_ASSISTED' }]" :disabled="settingsStore.loading" @click="setDefaultRecordMode('AI_ASSISTED')">AI 帮我整理</button>
            </div>
          </div>
          <SettingsItem
            icon="eye"
            icon-bg="var(--processing)"
            label="逐片段确认后进入长期记忆"
            description="仅保存的记录不会调用 AI 整理；AI 整理候选须由你审核确认。旧的“自动审核”设置也会保留人工确认，不会自动进入记忆。"
            action="none"
          />
        </div>
      </div>

      <div class="settings-group" id="settings-glossary">
        <h2 class="settings-group-title">个人词典<span v-if="glossary.pendingCount" class="settings-title-pending"><i aria-hidden="true" />{{ glossary.pendingCount }} 条待确认</span></h2>
        <div class="settings-card card glossary-card">
          <GlossaryLibrary />
        </div>
      </div>

      <!-- 镜子引擎（rolling-mirror-design.md §2：回看深度 + 时间衰减同组） -->
      <div v-read-end="{ key: 'memory', onRead: () => reportAchievementActivity('settings.section_viewed', 'memory') }" class="settings-group" id="settings-memory">
        <div class="settings-group-title">镜子的记忆</div>
        <div class="settings-card card">
          <SettingsItem icon="chat" icon-bg="var(--accent)" label="聊天记忆" description="查看、修改或遗忘从对话中记住的内容" action="none">
            <template #append><button type="button" class="test-btn" @click="showPersonalChatMemory = true">管理聊天记忆</button></template>
          </SettingsItem>
          <ChatMemoryPanel v-if="showPersonalChatMemory" @close="showPersonalChatMemory = false" />
          <div class="lookback-row">
            <div class="lookback-head">
              <span class="lookback-label">原文回看深度</span>
              <span class="lookback-value">{{ lookbackValue }}</span>
            </div>
            <SelectMenu
              :model-value="lookbackValue"
              :options="lookbackSelectOptions"
              :disabled="lookbackSaving"
              aria-label="生成镜子时带多少原文回看"
              @update:model-value="onLookbackChange"
            />
            <div v-if="lookbackValue === 3" class="lookback-warn">记录多时生成会变慢且消耗更多 token</div>
          </div>
          <div class="half-life-row">
            <div class="half-life-header">
              <span class="half-life-label">半衰期</span>
              <span class="half-life-value">{{ effectiveHalfLife }} 天</span>
            </div>
            <input
              v-model.number="halfLifeDraft"
              type="range"
              min="7"
              max="365"
              value="30"
              @input="halfLifeEditing = true"
              @change="saveHalfLife"
            >
            <div class="settings-note" style="padding:8px 0 0">{{ halfLifePreview }}</div>
          </div>
        </div>
        <div class="settings-note">
          生成镜子时带多少原文回看：0=只继承上月镜子（最省） / 1=上月原文（推荐，默认） / 2=近三月原文 / 3=全部原文（慢，消耗大）。
        </div>
      </div>

      <!-- 数据 -->
      <div v-read-end="{ key: 'data', onRead: () => reportAchievementActivity('settings.section_viewed', 'data') }" class="settings-group" id="settings-data">
        <div class="settings-group-title">数据与账号</div>
        <div class="settings-card card">
          <SettingsItem
            icon="download"
            icon-bg="#8A8F9C"
            label="导出 JSON"
            description="结构化备份 · 不含向量"
            action="none"
          >
            <template #append><button class="test-btn" :disabled="exportingKind === 'JSON'" @click="handleExport('JSON')">{{ exportingKind === 'JSON' ? '导出中…' : '导出' }}</button></template>
          </SettingsItem>
          <SettingsItem
            icon="file"
            icon-bg="#8A8F9C"
            label="导出 Markdown"
            description="人可读 · 不含向量"
            action="none"
          >
            <template #append><button class="test-btn" :disabled="exportingKind === 'Markdown'" @click="handleExport('Markdown')">{{ exportingKind === 'Markdown' ? '导出中…' : '导出' }}</button></template>
          </SettingsItem>
          <SettingsItem
            icon="logout"
            icon-bg="var(--danger)"
            :label="auth.user ? `退出登录（${auth.user.username}）` : '退出登录'"
            action="none"
          >
            <template #append>
              <button class="test-btn danger-btn" @click="handleLogout">退出</button>
            </template>
          </SettingsItem>
        </div>
      </div>
      </div>

      <!-- 编辑弹窗 -->
      </div>

    </div>
  </div>
</template>

<style scoped src="@/assets/styles/settings-view.css"></style>
<style scoped src="@/assets/styles/persona-settings.css"></style>
