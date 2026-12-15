import { ref } from 'vue'
import { jobNames, visible, type Job } from '../features/ops/jobs'
import { supabase } from '../lib/supabase/client'
import { createRouter, createWebHistory, type RouterHistory } from 'vue-router'
import type { AuthService } from '../features/auth/vueAuthService'

declare module 'vue-router' {
  interface RouteMeta {
    requiresAuth?: boolean
    requiresOperator?: boolean
    requiresOperatorAdmin?: boolean
  }
}

export function createVueRouter(
  auth: AuthService,
  history: RouterHistory = createWebHistory(),
  job = ref<Job>('viewer'),
  loadJob?: () => Promise<Job>,
) {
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
          { path: 'drills', component: () => import('../features/ops/DrillsPage.vue') },
          {
            path: 'jobs',
            component: () => import('../features/ops/JobsPage.vue'),
            meta: { requiresOperatorAdmin: true },
          },
          { path: 'audit', component: () => import('../features/ops/AuditPage.vue') },
          { path: 'history', component: () => import('../features/ops/HistoryPage.vue') },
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

  // Reuse only a recent successful check while navigating inside the same workspace.
  let verifiedSession: AuthService['session']['value'] = null
  let verifiedAt = 0
  router.beforeEach(async (to, from) => {
    if (to.meta.requiresAuth || to.path === '/ops/login') {
      await auth.initialize()
    }

    if (to.meta.requiresAuth && !auth.session.value) {
      return { path: '/ops/login', replace: true }
    }

    if (to.meta.requiresOperator) {
      const session = auth.session.value
      const canReuse =
        from.meta.requiresOperator &&
        !to.meta.requiresOperatorAdmin &&
        session === verifiedSession &&
        auth.operatorAccessStatus.value === 'allowed' &&
        Date.now() - verifiedAt < 60_000
      if (!canReuse) {
        verifiedSession = null
        if ((await auth.refreshOperatorAccess()) !== 'allowed' || session !== auth.session.value) {
          return { path: '/ops/access-pending', replace: true }
        }
        try {
          job.value = await (loadJob ?? fetchJob)()
        } catch {
          job.value = 'viewer'
          return { path: '/ops/access-pending', replace: true }
        }
        if (session !== auth.session.value) return { path: '/ops/login', replace: true }
        verifiedSession = session
        verifiedAt = Date.now()
      }
    }

    if (to.meta.requiresOperatorAdmin && (await auth.refreshOperatorAdminAccess()) !== 'allowed') {
      return { path: '/ops', replace: true }
    }

    if (to.meta.requiresOperator && !visible(job.value, to.path))
      return { path: '/ops', replace: true }
    if (to.path === '/ops/login' && auth.session.value) {
      return {
        path: (await auth.refreshOperatorAccess()) === 'allowed' ? '/ops' : '/ops/access-pending',
        replace: true,
      }
    }

    return true
  })

  return router
}

export async function fetchJob(): Promise<Job> {
  const { data, error } = await supabase.rpc('ops_job')
  if (error || !Object.hasOwn(jobNames, data ?? '')) throw new Error('岗位查询失败')
  return data as Job
}
