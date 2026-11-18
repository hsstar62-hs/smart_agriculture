import { useState } from 'react'
import {
  Cpu,
  Hash,
  LayoutDashboard,
  LogOut,
  MapPin,
  Menu,
  Sprout,
  TriangleAlert,
  UserRound,
  Workflow,
  X,
} from 'lucide-react'
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom'
import { useAuth } from '../auth/AuthContext'
import { useOpsWorkspace } from './OpsWorkspaceContext'
import { useMqttHealth } from './MqttHealthContext'
import { getMqttDisplayState, mqttDisplayStateDetails } from './mqttHealth'
import './ops.css'

const navigation = [
  { to: '/ops', label: '总览', icon: LayoutDashboard, end: true },
  { to: '/ops/devices', label: '设备', icon: Cpu },
  { to: '/ops/alarms', label: '告警', icon: TriangleAlert },
  { to: '/ops/integrations/mqtt', label: 'MQTT 接入', icon: Workflow },
]

function titleForPath(pathname: string): string {
  return (
    navigation.find(({ to, end }) => (end ? pathname === to : pathname.startsWith(to)))?.label ??
    '运维工作台'
  )
}

export function OpsLayout() {
  const { session, signOut } = useAuth()
  const { greenhouses, greenhouseId, setGreenhouseId, isLoading } = useOpsWorkspace()
  const { health, error: healthError } = useMqttHealth()
  const connectionState = getMqttDisplayState(health)
  const connectionDetails = mqttDisplayStateDetails[connectionState]
  const selectedGreenhouse = greenhouses.find(({ id }) => id === greenhouseId)
  const { pathname } = useLocation()
  const isOverview = pathname === '/ops'
  const [mobileOpen, setMobileOpen] = useState(false)

  return (
    <div className="ops-shell">
      <a className="ops-skip-link" href="#ops-main-content">
        跳到主内容
      </a>
      <aside className={`ops-sidebar${mobileOpen ? ' is-open' : ''}`}>
        <Link className="ops-brand" to="/ops" aria-label="番茄智农运维总览">
          <span className="ops-brand-mark">
            <Sprout aria-hidden="true" />
          </span>
          <span>
            <strong>番茄智农</strong>
            <small>运维工作台</small>
          </span>
        </Link>
        <nav
          aria-label="运维导航"
          className={`ops-navigation${mobileOpen ? ' is-open' : ''}`}
          id="ops-navigation"
        >
          <p className="ops-nav-caption">工作区</p>
          {navigation.map(({ to, label, icon: Icon, end }) => (
            <NavLink
              aria-label={label}
              className={({ isActive }) => `ops-nav-link${isActive ? ' is-active' : ''}`}
              end={end}
              key={to}
              onClick={() => setMobileOpen(false)}
              to={to}
            >
              <Icon aria-hidden="true" size={18} />
              <span>{label}</span>
            </NavLink>
          ))}
        </nav>
        <div className="ops-sidebar-footer">
          <div className="ops-sidebar-site">
            <span className="ops-sidebar-dot" />
            <span>
              {selectedGreenhouse?.city ?? '运城'} · {selectedGreenhouse?.crop ?? '番茄温室'}
            </span>
          </div>
          <div aria-label="当前登录账号" className="ops-sidebar-account">
            <span aria-hidden="true" className="ops-sidebar-account-mark">
              <UserRound size={17} />
            </span>
            <span className="ops-sidebar-account-copy">
              <small>运维账号</small>
              <strong>{session?.user.email ?? '账号已登录'}</strong>
            </span>
          </div>
        </div>
      </aside>
      {mobileOpen && (
        <button
          aria-label="关闭导航遮罩"
          className="ops-mobile-backdrop"
          onClick={() => setMobileOpen(false)}
          type="button"
        />
      )}

      <div className="ops-main">
        <header className="ops-topbar">
          <button
            aria-controls="ops-navigation"
            aria-expanded={mobileOpen}
            aria-label={mobileOpen ? '关闭导航' : '打开导航'}
            className="ops-mobile-toggle"
            onClick={() => setMobileOpen((open) => !open)}
            type="button"
          >
            {mobileOpen ? <X aria-hidden="true" /> : <Menu aria-hidden="true" />}
          </button>
          <div className="ops-topbar-title">
            <span className="ops-overline">运维工作区</span>
            <span className="ops-current-title">{titleForPath(pathname)}</span>
          </div>
          {!isOverview && (
            <label className="ops-greenhouse-select">
              <span>温室</span>
              <select
                aria-label="温室"
                disabled={isLoading || greenhouses.length === 0}
                onChange={(event) => setGreenhouseId(event.target.value)}
                value={greenhouseId}
              >
                {greenhouses.length === 0 && <option value="">暂无温室</option>}
                {greenhouses.map((greenhouse) => (
                  <option key={greenhouse.id} value={greenhouse.id}>
                    {greenhouse.name}
                  </option>
                ))}
              </select>
            </label>
          )}
          <div
            aria-live="polite"
            className={`ops-connection is-${connectionDetails.tone}`}
            title={healthError?.message ?? '本地 MQTT 桥接状态'}
            data-state={connectionState}
          >
            <Workflow aria-hidden="true" size={16} />
            <span>{connectionDetails.label}</span>
          </div>
          <button className="ops-logout" onClick={() => void signOut()} type="button">
            <LogOut aria-hidden="true" size={16} />
            <span>退出登录</span>
          </button>
        </header>

        <main className="ops-content" id="ops-main-content" tabIndex={-1}>
          {!isOverview && <h1 className="ops-page-title">{titleForPath(pathname)}</h1>}
          {!isOverview && (
            <section aria-label="场站信息" className="ops-site-strip">
              <div className="ops-site-identity">
                <span className="ops-site-mark">
                  <Sprout aria-hidden="true" size={20} />
                </span>
                <div>
                  <span className="ops-site-overline">当前场站</span>
                  <strong>{selectedGreenhouse?.name ?? '温室信息待加载'}</strong>
                </div>
              </div>
              <div className="ops-site-facts">
                <span>
                  <MapPin aria-hidden="true" size={15} />
                  {selectedGreenhouse
                    ? `${selectedGreenhouse.province}${selectedGreenhouse.city}`
                    : '地点待加载'}
                </span>
                <span>
                  <Sprout aria-hidden="true" size={15} />
                  {selectedGreenhouse?.crop ?? '作物待加载'}
                </span>
                <span>
                  <Hash aria-hidden="true" size={14} />
                  <code>{selectedGreenhouse?.code ?? '—'}</code>
                </span>
              </div>
            </section>
          )}
          <Outlet />
        </main>
      </div>
    </div>
  )
}
