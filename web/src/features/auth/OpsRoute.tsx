import { Navigate, Outlet } from 'react-router-dom'
import { useAuth } from './AuthContext'

export function OpsRoute() {
  const { session, isLoading } = useAuth()

  if (isLoading) return <main role="status">正在校验登录状态</main>
  if (!session) return <Navigate to="/ops/login" replace />

  return <Outlet />
}
