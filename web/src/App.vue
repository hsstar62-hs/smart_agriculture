<template>
  <RouterView v-slot="{ Component }">
    <component :is="Component" v-if="Component" />
    <div v-else role="status" style="padding:12vh 5vw;text-align:center">正在打开运维平台…</div>
  </RouterView>
</template>

<script setup lang="ts">
import { RouterView } from 'vue-router'
</script>
