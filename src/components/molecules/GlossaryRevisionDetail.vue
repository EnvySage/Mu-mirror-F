<script setup>
defineProps({
  card: { type: Object, required: true },
  busy: Boolean,
  error: String,
})
const emit = defineEmits(['decide', 'open-source'])
</script>

<template>
  <div class="revision-detail">
      <dl class="revision-compare">
        <div class="revision-meaning">
          <dt>当前释义</dt>
          <dd>{{ card.preview.current_description }}</dd>
        </div>
        <div class="revision-meaning revision-meaning-new">
          <dt>建议释义</dt>
          <dd>{{ card.payload.description }}</dd>
          <dd v-if="card.payload.aliases?.length" class="revision-aliases">建议别名 {{ card.payload.aliases.join('、') }}</dd>
        </div>
      </dl>
      <p v-if="error" class="revision-error" role="alert">{{ error }}</p>
      <footer class="revision-actions">
        <button v-if="card.payload.source_record_id != null" type="button" class="revision-button revision-source" @click="emit('open-source', card.payload.source_record_id)">
          <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M8 7h8M8 11h8m-8 4h5M5 3h14v18H5z"/></svg>
          查看来源日记
        </button>
        <div class="revision-decisions">
          <button type="button" class="revision-button" :disabled="busy" @click="emit('decide', false)">忽略建议</button>
          <button type="button" class="revision-button revision-accept" :disabled="busy" @click="emit('decide', true)">采用新释义</button>
        </div>
      </footer>
  </div>
</template>

<style scoped>
.revision-error { margin: 8px 0 0; font-size: 13px; color: #8d2458; }
.revision-compare {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 12rem), 1fr));
  gap: 8px;
  margin: 0;
}
.revision-meaning { min-width: 0; padding: 10px 12px; border: 1px solid #d5dde8; background: #eff3f8; }
.revision-meaning-new { border-color: #a7cdd3; background: #e4f3f4; }
.revision-meaning dt { margin-bottom: 3px; color: #405976; font-size: 12px; font-weight: 750; }
.revision-meaning-new dt { color: #20595d; }
.revision-meaning dd { margin: 0; font-size: 14px; line-height: 1.55; white-space: pre-wrap; overflow-wrap: anywhere; }
.revision-meaning .revision-aliases { margin-top: 6px; color: #405976; font-size: 12px; }
.revision-actions { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px; margin-top: 10px; }
.revision-decisions { display: flex; flex-wrap: wrap; gap: 8px; margin-inline-start: auto; }
.revision-button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  min-height: 44px;
  padding: 6px 11px;
  border: 1px solid #b7c7db;
  border-radius: 4px;
  background: #f8fbff;
  color: #233e60;
  font-size: 13px;
  font-weight: 700;
}
.revision-button svg { width: 15px; height: 15px; flex: none; }
.revision-button:hover:not(:disabled) { background: #e9f2ff; border-color: #7098c7; }
.revision-button:focus-visible { outline: 2px solid #1d5cac; outline-offset: 2px; }
.revision-source { color: #1c5195; }
.revision-button.revision-accept { color: white; background: #174896; border-color: #174896; }
.revision-button.revision-accept:hover:not(:disabled) { background: #103973; border-color: #103973; }
.revision-button:disabled { opacity: .65; cursor: wait; }
@media (max-width: 600px) {
  .revision-source { width: 100%; }
  .revision-decisions { width: 100%; }
  .revision-decisions .revision-button { flex: 1; }
}
</style>
