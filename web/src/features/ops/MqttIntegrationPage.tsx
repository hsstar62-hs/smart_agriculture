import { useState } from 'react'
import { Check, Copy, Radio, RefreshCw, TriangleAlert } from 'lucide-react'
import { useMqttHealth } from './MqttHealthContext'
import { getMqttDisplayState, mqttDisplayStateDetails } from './mqttHealth'

const topic = 'yc/tomato/v1/greenhouses/YC-TOMATO-01/devices/STM32-T01/telemetry'

const samplePayload = JSON.stringify(
  {
    schema_version: 1,
    message_id: 'GW-01-2026-11-13T08:30:00Z-001',
    recorded_at: '2026-11-13T08:30:00Z',
    measurements: [
      { metric: 'air_temperature', value: 24.6, unit: '°C', quality: 'good' },
      { metric: 'air_humidity', value: 67.2, unit: '%', quality: 'good' },
    ],
  },
  null,
  2,
)

type CopyTarget = 'topic' | 'payload'

export function MqttIntegrationPage() {
  const { health, isLoading, error } = useMqttHealth()
  const [copyMessage, setCopyMessage] = useState('')
  const state = getMqttDisplayState(health)
  const details = mqttDisplayStateDetails[state]

  async function copy(target: CopyTarget, value: string) {
    try {
      if (!navigator.clipboard?.writeText) throw new Error('clipboard unavailable')
      await navigator.clipboard.writeText(value)
      setCopyMessage(target === 'topic' ? '主题已复制' : '示例 payload 已复制')
    } catch {
      setCopyMessage('复制失败，请检查浏览器权限')
    }
  }

  return (
    <div className="ops-data-page mqtt-page">
      <section aria-label="MQTT 桥接状态" className={`mqtt-status-band is-${details.tone}`}>
        <div className="mqtt-status-icon">
          <Radio aria-hidden="true" size={20} />
        </div>
        <div className="mqtt-status-copy">
          <span className="mqtt-section-kicker">桥接与消息入库</span>
          <strong>{details.label}</strong>
          <span>该状态表示本地桥接服务的 MQTT 活动，不代表实体网关在线。</span>
        </div>
        {isLoading && !health && (
          <span className="mqtt-checking" role="status">
            <RefreshCw aria-hidden="true" size={14} />
            正在检查 MQTT 桥接
          </span>
        )}
      </section>

      {error && (
        <p className="mqtt-health-error" role="alert">
          <TriangleAlert aria-hidden="true" size={15} />
          健康检查失败：{error.message}。
          {health ? '当前仍显示最近一次成功状态。' : '当前状态未知。'}
        </p>
      )}

      <section aria-label="最近接入信息" className="mqtt-facts">
        <div>
          <span>最近消息设备</span>
          <strong>{health?.lastMessageDeviceCode ?? '暂无'}</strong>
        </div>
        <div>
          <span>最近消息时间</span>
          <strong>
            {health?.lastMessageAt
              ? new Date(health.lastMessageAt).toLocaleString('zh-CN')
              : '等待首条消息'}
          </strong>
        </div>
        <div>
          <span>成功入库</span>
          <strong>{health?.acceptedCount ?? '—'}</strong>
        </div>
        <div>
          <span>拒收消息</span>
          <strong>{health?.rejectedCount ?? '—'}</strong>
        </div>
      </section>

      <section aria-labelledby="mqtt-contract-title" className="mqtt-contract">
        <div className="mqtt-section-heading">
          <div>
            <span className="mqtt-section-kicker">设备上报合同</span>
            <h2 id="mqtt-contract-title">主题与消息格式</h2>
          </div>
          <span className="mqtt-contract-version">Schema v1</span>
        </div>

        <div className="mqtt-example-block">
          <div className="mqtt-example-heading">
            <div>
              <span>遥测主题</span>
              <code>{topic}</code>
            </div>
            <button
              className="mqtt-copy-button"
              onClick={() => void copy('topic', topic)}
              type="button"
            >
              <Copy aria-hidden="true" size={15} />
              复制主题
            </button>
          </div>
        </div>

        <div className="mqtt-example-block">
          <div className="mqtt-example-heading">
            <div>
              <span>JSON 示例</span>
              <small>包含番茄温室常用环境测量值，不含连接凭证。</small>
            </div>
            <button
              className="mqtt-copy-button"
              onClick={() => void copy('payload', samplePayload)}
              type="button"
            >
              <Copy aria-hidden="true" size={15} />
              复制示例
            </button>
          </div>
          <pre aria-label="MQTT 示例 payload">
            <code>{samplePayload}</code>
          </pre>
        </div>
        <p aria-live="polite" className="mqtt-copy-feedback">
          {copyMessage && <Check aria-hidden="true" size={14} />}
          {copyMessage}
        </p>
      </section>
    </div>
  )
}
