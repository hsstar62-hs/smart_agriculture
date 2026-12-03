import { createRouter, createWebHistory, type RouterHistory } from 'vue-router'
import type { AuthService } from '../features/auth/vueAuthService'

declare module 'vue-router' {
  interface RouteMeta {
    requiresAuth?: boolean
    requiresOperator?: boolean
    requiresOperatorAdmin?: boolean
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
      {
        path: '/ops/access-pending',
        component: () => import('../features/auth/OperatorAccessPendingPage.vue'),
        meta: { requiresAuth: true },
      },
      { path: '/ui-preview', component: () => import('../features/preview/UiPreviewPage.vue') },
      {
        path: '/ops',
        component: () => import('../features/ops/OpsLayout.vue'),
        meta: { requiresAuth: true, requiresOperator: true },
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
          {
            path: 'account-review',
            component: () => import('../features/ops/OperatorAccessReviewPage.vue'),
            meta: { requiresOperatorAdmin: true },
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

    if (to.meta.requiresOperator && await auth.refreshOperatorAccess() !== 'allowed') {
      return { path: '/ops/access-pending', replace: true }
    }

    if (to.meta.requiresOperatorAdmin && await auth.refreshOperatorAdminAccess() !== 'allowed') {
      return { path: '/ops', replace: true }
    }

    if (to.path === '/ops/login' && auth.session.value) {
      return {
        path: await auth.refreshOperatorAccess() === 'allowed' ? '/ops' : '/ops/access-pending',
        replace: true,
      }
    }

    return true
  })

  return router
}
