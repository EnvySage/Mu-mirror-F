<script setup>
import { provide, ref } from 'vue'
import LoginEntrance from '@/components/organisms/LoginEntrance.vue'
import UpdateNotice from '@/components/organisms/UpdateNotice.vue'
import { useAppUpdate } from '@/appUpdate/useAppUpdate'
import { loginEntranceKey } from '@/motion/loginEntrance'

const { pending, dismiss } = useAppUpdate()
const scene = ref(null)
const entrance = ref(null)
const entering = ref(false)
provide(loginEntranceKey, navigate => entrance.value ? entrance.value.enter(navigate) : navigate())
</script>

<template>
  <div ref="scene" class="app-scene" :inert="entering"><RouterView /></div>
  <LoginEntrance ref="entrance" :scene="scene" @active="entering = $event" />
  <UpdateNotice v-if="pending" :manifest="pending" @close="dismiss" />
</template>

<style>
.app-scene { height:100dvh; overflow:hidden; }
</style>
