<template>
  <div v-if="kind === 'loading'" class="async-state" role="status">
    <Loading aria-hidden="true" class="dashboard-icon is-spin" />
    <span>{{ message ?? '正在加载监测数据' }}</span>
  </div>

  <div v-else-if="kind === 'empty'" class="async-state async-state-empty" role="status">
    <span>{{ message ?? '暂无传感器读数' }}</span>
  </div>

  <div
    v-else
    class="async-state"
    :class="kind === 'error' ? 'async-state-error' : 'async-state-stale'"
    :role="kind === 'error' ? 'alert' : 'status'"
  >
    <Warning aria-hidden="true" class="dashboard-icon" />
    <span>{{ message ?? (kind === 'error' ? '监测数据加载失败' : '当前数据显示可能已过期') }}</span>
    <button aria-label="重试" title="重试" type="button" @click="$emit('retry')">
      <Refresh aria-hidden="true" class="dashboard-icon dashboard-icon-small" />
    </button>
  </div>
</template>

<script setup lang="ts">
import { Loading, Refresh, Warning } from '@element-plus/icons-vue'

defineProps<{ kind: 'loading' | 'empty' | 'error' | 'stale'; message?: string }>()

defineEmits<{ retry: [] }>()
</script>
