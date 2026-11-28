import '@testing-library/jest-dom/vitest'
import { enableAutoUnmount } from '@vue/test-utils'
import { afterEach, vi } from 'vitest'

afterEach(() => {
  vi.useRealTimers()
})

enableAutoUnmount(afterEach)
