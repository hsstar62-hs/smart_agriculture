import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import App from './App.vue'

describe('App', () => {
  it('mounts the route view inside the application shell', () => {
    const wrapper = mount(App, {
      global: {
        stubs: {
          RouterView: { template: '<div data-testid="route-view" />' },
        },
      },
    })

    expect(wrapper.find('[data-testid="route-view"]').exists()).toBe(true)
  })
})
