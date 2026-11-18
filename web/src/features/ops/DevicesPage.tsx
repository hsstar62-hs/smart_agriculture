import { useEffect, useMemo, useState } from 'react'
import { Search } from 'lucide-react'
import { AsyncState } from '../../components/AsyncState'
import { useDashboard } from '../dashboard/useDashboard'
import type { Device } from '../dashboard/types'
import { useOpsWorkspace } from './OpsWorkspaceContext'
import { filterDevices, type DeviceStatusFilter, type DeviceTypeFilter } from './deviceSelectors'

const statusLabels: Record<Device['status'], string> = {
  online: '在线',
  offline: '离线',
  maintenance: '维护中',
}

const typeLabels: Record<Device['device_type'], string> = {
  gateway: '网关',
  sensor_node: '采集节点',
}

function formatLastSeen(value: string | null) {
  if (!value) return '暂无记录'
  return new Intl.DateTimeFormat('zh-CN', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(new Date(value))
}

export function DevicesPage() {
  const { greenhouseId, isLoading, error, retry } = useOpsWorkspace()

  if (isLoading) {
    return <AsyncState kind="loading" message="正在加载温室设备" />
  }
  if (error) {
    return <AsyncState kind="error" message={error.message} onRetry={retry} />
  }
  if (!greenhouseId) {
    return <AsyncState kind="empty" message="暂无可管理温室" />
  }

  return <DeviceInventory greenhouseId={greenhouseId} />
}

function DeviceInventory({ greenhouseId }: { greenhouseId: string }) {
  const { snapshot, error, isLoading, refresh } = useDashboard(greenhouseId, 24)
  const [query, setQuery] = useState('')
  const [type, setType] = useState<DeviceTypeFilter>('all')
  const [status, setStatus] = useState<DeviceStatusFilter>('all')
  const [now, setNow] = useState<number | null>(null)

  useEffect(() => {
    const updateNow = () => setNow(Date.now())
    updateNow()
    const interval = window.setInterval(updateNow, 15_000)
    return () => window.clearInterval(interval)
  }, [])

  const filteredDevices = useMemo(
    () =>
      filterDevices(snapshot?.devices ?? [], {
        query,
        type,
        status,
      }),
    [snapshot?.devices, query, type, status],
  )

  if (!snapshot) {
    return isLoading ? (
      <AsyncState kind="loading" message="正在加载设备列表" />
    ) : (
      <AsyncState kind="error" message={error?.message} onRetry={refresh} />
    )
  }

  const gatewayById = new Map(
    snapshot.devices
      .filter(({ device_type }) => device_type === 'gateway')
      .map((gateway) => [gateway.id, gateway]),
  )

  return (
    <section aria-labelledby="device-inventory-heading" className="ops-data-page">
      {error && (
        <AsyncState
          kind="stale"
          message={`设备数据更新失败，继续显示上次成功的数据：${error.message}`}
          onRetry={refresh}
        />
      )}
      <div className="ops-list-toolbar">
        <div className="ops-list-heading">
          <h2 id="device-inventory-heading">设备台账</h2>
          <span>
            {filteredDevices.length} / {snapshot.devices.length} 台
          </span>
        </div>
        <div className="ops-list-filters">
          <label className="ops-search-field">
            <Search aria-hidden="true" size={16} />
            <input
              aria-label="搜索设备"
              onChange={(event) => setQuery(event.target.value)}
              placeholder="名称、编号或型号"
              type="search"
              value={query}
            />
          </label>
          <label className="ops-filter-field">
            <span>类型</span>
            <select
              aria-label="设备类型"
              onChange={(event) => setType(event.target.value as DeviceTypeFilter)}
              value={type}
            >
              <option value="all">全部类型</option>
              <option value="gateway">网关</option>
              <option value="sensor_node">采集节点</option>
            </select>
          </label>
          <label className="ops-filter-field">
            <span>状态</span>
            <select
              aria-label="设备状态"
              onChange={(event) => setStatus(event.target.value as DeviceStatusFilter)}
              value={status}
            >
              <option value="all">全部状态</option>
              <option value="online">在线</option>
              <option value="offline">离线</option>
              <option value="maintenance">维护中</option>
            </select>
          </label>
        </div>
      </div>

      {snapshot.devices.length === 0 ? (
        <div className="ops-empty-state" role="status">
          当前温室暂无设备
        </div>
      ) : filteredDevices.length === 0 ? (
        <div className="ops-empty-state" role="status">
          没有匹配的设备
        </div>
      ) : (
        <div className="ops-table-scroll">
          <table className="ops-table">
            <thead>
              <tr>
                <th scope="col">设备</th>
                <th scope="col">类型</th>
                <th scope="col">协议</th>
                <th scope="col">硬件型号</th>
                <th scope="col">接入网关</th>
                <th scope="col">状态</th>
                <th scope="col">信号</th>
                <th scope="col">最近上报</th>
              </tr>
            </thead>
            <tbody>
              {filteredDevices.map((device) => {
                const isStale =
                  now !== null &&
                  device.last_seen_at !== null &&
                  now - Date.parse(device.last_seen_at) > 2 * 60 * 60 * 1000
                const gateway = device.gateway_id ? gatewayById.get(device.gateway_id) : null

                return (
                  <tr key={device.id}>
                    <td className="ops-device-name-cell">
                      <strong>{device.name}</strong>
                      <code>{device.code}</code>
                    </td>
                    <td>{typeLabels[device.device_type]}</td>
                    <td>{device.protocol === 'zigbee' ? 'ZigBee' : '以太网'}</td>
                    <td>{device.hardware_model}</td>
                    <td>
                      {device.device_type === 'gateway'
                        ? '—'
                        : gateway
                          ? `接入网关 ${gateway.code}`
                          : '网关未登记'}
                    </td>
                    <td>
                      <span className={`ops-device-status is-${device.status}`}>
                        <span aria-hidden="true" />
                        {statusLabels[device.status]}
                      </span>
                      {isStale && <span className="ops-stale-label">数据陈旧</span>}
                    </td>
                    <td>
                      {device.signal_strength_dbm === null
                        ? '—'
                        : `${device.signal_strength_dbm} dBm`}
                    </td>
                    <td>
                      {device.last_seen_at ? (
                        <time dateTime={device.last_seen_at}>
                          {formatLastSeen(device.last_seen_at)}
                        </time>
                      ) : (
                        '暂无记录'
                      )}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}
