<template>
  <div class="login-shoal-background" aria-hidden="true" data-visual="character-shoal" :data-theme="theme">
    <canvas ref="canvas" class="login-shoal-canvas" />
  </div>
</template>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import type { OpsThemeId } from '../ops/opsAppearance'
import { createLoginShoalScene } from './loginShoalScene'

const props = defineProps<{ theme: OpsThemeId; enabled: boolean }>()
const canvas = ref<HTMLCanvasElement | null>(null)
let scene: ReturnType<typeof createLoginShoalScene> = null
let preference: MediaQueryList | null = null
let pointer: { x: number; y: number } | undefined
const resize = () => scene?.resize(innerWidth, innerHeight, devicePixelRatio)
const visibility = () => scene?.setVisible(!document.hidden)
const reduced = () => scene?.setReducedMotion(preference?.matches ?? false)
const move = (event: PointerEvent) => {
  if (event.pointerType === 'touch') return
  pointer = { x: event.clientX, y: event.clientY }; scene?.setPointer(pointer)
}
const leave = () => { pointer = undefined; scene?.setPointer(null) }
const tap = (event: PointerEvent) => {
  const target = event.target
  if (target instanceof Element && !target.closest('button, input, form, a, label, iframe, .login-panel')) scene?.disturb({ x: event.clientX, y: event.clientY })
}
watch(() => props.theme, next => scene?.setTheme(next, pointer))
watch(() => props.enabled, enabled => scene?.setMotion(enabled))
onMounted(() => {
  if (!canvas.value || typeof CanvasRenderingContext2D === 'undefined') return
  scene = createLoginShoalScene(canvas.value, props.theme)
  if (!scene) return
  preference = matchMedia('(prefers-reduced-motion: reduce)')
  scene.setMotion(props.enabled); reduced(); visibility(); resize()
  preference.addEventListener('change', reduced)
  document.addEventListener('visibilitychange', visibility)
  window.addEventListener('resize', resize, { passive: true })
  window.addEventListener('pointermove', move, { passive: true })
  window.addEventListener('pointerdown', tap, { passive: true })
  window.addEventListener('blur', leave)
})
onBeforeUnmount(() => {
  preference?.removeEventListener('change', reduced)
  document.removeEventListener('visibilitychange', visibility)
  window.removeEventListener('resize', resize)
  window.removeEventListener('pointermove', move)
  window.removeEventListener('pointerdown', tap)
  window.removeEventListener('blur', leave)
  scene?.destroy(); scene = null
})
</script>
