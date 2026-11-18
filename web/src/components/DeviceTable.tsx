import type { Device } from '../features/dashboard/types'

const statusLabels: Record<Device['status'], string> = {
  online: '在线',
  offline: '离线',
  maintenance: '维护中',
}

const deviceTypeLabels: Record<Device['device_type'], string> = {
  gateway: '网关',
  sensor_node: '采集节点',
}

function formatLastSeen(value: string | null) {
  if (!value) return '暂无记录'
  return new Date(value).toLocaleTimeString('zh-CN', {
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  })
}

export function DeviceTable({ devices }: { devices: Device[] }) {
  return (
    <section aria-labelledby="devices-heading" className="data-panel device-panel">
      <div className="section-heading">
        <h2 id="devices-heading">设备状态</h2>
        <span className="section-caption">{devices.length} 台</span>
      </div>
      {devices.length === 0 ? (
        <div className="panel-empty">暂无设备记录</div>
      ) : (
        <div className="device-table-wrap">
          <table>
            <thead>
              <tr>
                <th scope="col">设备</th>
                <th className="device-type-column" scope="col">
                  类型
                </th>
                <th scope="col">状态</th>
                <th className="device-signal-column" scope="col">
                  信号 / 最近上报
                </th>
              </tr>
            </thead>
            <tbody>
              {devices.map((device) => (
                <tr key={device.id}>
                  <td>
                    <span className="device-name">{device.name}</span>
                    <span className="device-code">{device.code}</span>
                  </td>
                  <td className="device-type-column">{deviceTypeLabels[device.device_type]}</td>
                  <td>
                    <span className={`status-badge status-${device.status}`}>
                      <span aria-hidden="true" className="status-dot" />
                      {statusLabels[device.status]}
                    </span>
                  </td>
                  <td className="device-signal-column">
                    <span>
                      {device.signal_strength_dbm === null
                        ? '—'
                        : `${device.signal_strength_dbm} dBm`}
                    </span>
                    <span className="device-last-seen">{formatLastSeen(device.last_seen_at)}</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}
