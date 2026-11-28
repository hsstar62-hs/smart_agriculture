import { createRouter, createWebHistory, type RouterHistory } from 'vue-router'
import type { AuthService } from '../features/auth/vueAuthService'

declare module 'vue-router' {
  interface RouteMeta {
    requiresAuth?: boolean
  }
}

export function createVueRouter(auth: AuthService, history: RouterHistory = createWebHistory()) {
  const router = createRouter({
    history,
    routes: [
      { path: '/demo', component: () => import('../features/dashboard/DemoDashboardPage.vue') },
      {
        path: '/ops/login',
        component: () => import('../features/auth/LoginPage.vue'),
      },
      { path: '/ui-preview', component: () => import('../features/preview/UiPreviewPage.vue') },
      {
        path: '/ops',
        component: () => import('../features/ops/OpsLayout.vue'),
        meta: { requiresAuth: true },
        children: [
          {
            path: '',
            component: () => import('../features/dashboard/OpsDashboardPage.vue'),
          },
          {
            path: 'greenhouse',
            component: () => import('../features/ops/GreenhouseSpacePage.vue'),
          },
          {
            path: 'devices',
            component: () => import('../features/ops/DevicesPage.vue'),
          },
          {
            path: 'alarms',
            component: () => import('../features/ops/AlarmsPage.vue'),
          },
          {
            path: 'integrations/mqtt',
            component: () => import('../features/ops/MqttIntegrationPage.vue'),
          },
        ],
      },
      { path: '/:pathMatch(.*)*', redirect: '/demo' },
    ],
  })

  router.beforeEach(async (to) => {
    if (to.meta.requiresAuth || to.path === '/ops/login') {
      await auth.initialize()
    }

    if (to.meta.requiresAuth && !auth.session.value) {
      return { path: '/ops/login', replace: true }
    }

    if (to.path === '/ops/login' && auth.session.value) {
      return { path: '/ops', replace: true }
    }

    return true
  })

  return router
}
