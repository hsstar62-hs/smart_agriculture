import { lazy, Suspense } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { OpsRoute } from '../features/auth/OpsRoute'
import { OpsLayout } from '../features/ops/OpsLayout'
import { OpsWorkspaceProvider } from '../features/ops/OpsWorkspaceProvider'
import { MqttHealthProvider } from '../features/ops/MqttHealthProvider'

const LoginPage = lazy(() =>
  import('../features/auth/LoginPage').then((module) => ({
    default: module.LoginPage,
  })),
)
const DemoDashboardPage = lazy(() =>
  import('../features/dashboard/DashboardPage').then((module) => ({
    default: module.DemoDashboardPage,
  })),
)
const OpsDashboardPage = lazy(() =>
  import('../features/dashboard/OpsDashboardPage').then((module) => ({
    default: module.OpsDashboardPage,
  })),
)
const DevicesPage = lazy(() =>
  import('../features/ops/DevicesPage').then((module) => ({
    default: module.DevicesPage,
  })),
)
const AlarmsPage = lazy(() =>
  import('../features/ops/AlarmsPage').then((module) => ({
    default: module.AlarmsPage,
  })),
)
const MqttIntegrationPage = lazy(() =>
  import('../features/ops/MqttIntegrationPage').then((module) => ({
    default: module.MqttIntegrationPage,
  })),
)

export function AppRoutes() {
  return (
    <Suspense fallback={<main role="status">正在加载页面</main>}>
      <Routes>
        <Route path="/demo" element={<DemoDashboardPage />} />
        <Route path="/ops/login" element={<LoginPage />} />
        <Route element={<OpsRoute />} path="/ops">
          <Route
            element={
              <MqttHealthProvider>
                <OpsWorkspaceProvider>
                  <OpsLayout />
                </OpsWorkspaceProvider>
              </MqttHealthProvider>
            }
          >
            <Route element={<OpsDashboardPage />} index />
            <Route element={<DevicesPage />} path="devices" />
            <Route element={<AlarmsPage />} path="alarms" />
            <Route element={<MqttIntegrationPage />} path="integrations/mqtt" />
          </Route>
        </Route>
        <Route element={<Navigate replace to="/demo" />} path="*" />
      </Routes>
    </Suspense>
  )
}

export function AppRouter() {
  return (
    <BrowserRouter>
      <AppRoutes />
    </BrowserRouter>
  )
}
