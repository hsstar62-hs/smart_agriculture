<template>
  <PreviewWorkbench
    v-if="selectedDesign"
    :design-id="selectedDesign"
    @back="selectedDesign = null"
    @select-design="selectedDesign = $event"
  />
  <main v-else class="ui-preview-page preview-picker-page">
    <div class="picker-orbit picker-orbit-one" aria-hidden="true" />
    <div class="picker-orbit picker-orbit-two" aria-hidden="true" />
    <header class="picker-header">
      <span class="picker-brand"><Connection class="preview-icon" /> 智慧农业 · 运维工作台</span>
      <div class="picker-title-row">
        <div>
          <p>运城番茄温室 · 产品设计预览</p>
          <h1>
            Smart Agriculture Operation<br class="picker-title-break" />
            Dashboard Design Preview
          </h1>
        </div>
        <span class="picker-count"><strong>06</strong><small>视觉方向</small></span>
      </div>
      <div class="picker-subtitle">
        <p>Explore Six Visual Directions for Intelligent Agriculture.</p>
        <span>六种完整工作台方案 · 统一模拟业务数据 · 不连接真实设备或数据库</span>
      </div>
      <div class="picker-project-meta">
        <span><i />山西运城</span><span>冬暖日光温室</span><span>番茄</span><span>80 m × 8.2 m</span
        ><b>本地交互预览</b>
      </div>
    </header>
    <section aria-label="六套工作台设计方案" class="design-card-grid">
      <article
        v-for="design in previewDesigns"
        :key="design.id"
        :class="`design-card-wrap theme-${design.id}`"
      >
        <div class="design-thumbnail" aria-hidden="true">
          <div class="thumbnail-rail"><i /><i /><i /><i /></div>
          <div class="thumbnail-screen">
            <div class="thumbnail-top"><i /><i /><i /></div>
            <div class="thumbnail-content">
              <div class="thumbnail-metrics"><i /><i /><i /><i /></div>
              <div class="thumbnail-panels"><i /><i /></div>
              <div class="thumbnail-footer"><i /><i /><i /></div>
            </div>
          </div>
          <div v-if="design.id === 'digital-twin'" class="thumbnail-greenhouse">
            <i /><i /><i /><i />
          </div>
          <div v-if="design.id === 'nature'" class="thumbnail-leaf">✳</div>
          <div v-if="design.id === 'command-center'" class="thumbnail-radar">
            <i />
          </div>
        </div>
        <div class="design-card-copy">
          <div class="design-card-heading">
            <span>{{ design.code }}</span>
            <div>
              <h2>{{ design.name }}</h2>
              <p>{{ design.label }}</p>
            </div>
          </div>
          <p class="design-description">
            {{ design.description }}
          </p>
          <div class="design-card-foot">
            <span>{{ design.feature }}</span><button
              :aria-label="`进入方案 ${design.code}：${design.name}`"
              type="button"
              @click="selectedDesign = design.id"
            >
              进入预览 <ArrowRight class="preview-icon" />
            </button>
          </div>
        </div>
      </article>
    </section>
    <footer class="picker-footer">
      <span><Connection class="preview-icon" /> 番茄智农 · 运维工作台探索版</span
      ><span>选择任意方案进入完整预览，顶部可以快速切换风格</span>
    </footer>
  </main>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { ArrowRight, Connection } from '@element-plus/icons-vue'
import PreviewWorkbench from './PreviewWorkbench.vue'
import { previewDesigns, type PreviewDesignId } from '@/features/preview/previewData'
import '@/features/preview/ui-preview.css'

const selectedDesign = ref<PreviewDesignId | null>(null)
</script>

<style scoped>
.preview-icon {
  width: 16px;
  height: 16px;
  flex: none;
}
</style>
