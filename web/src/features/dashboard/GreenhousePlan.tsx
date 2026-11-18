import { useState } from 'react'
import {
  CircuitBoard,
  Droplets,
  Fan,
  Radio,
  Sun,
  Thermometer,
  Wind,
  type LucideIcon,
} from 'lucide-react'

type PlanLayer = 'all' | 'sensors' | 'controls' | 'network'
type PointLayer = Exclude<PlanLayer, 'all'>

interface PlanPoint {
  id: string
  code: string
  name: string
  layer: PointLayer
  icon: LucideIcon
  xM: number
  yM: number
  location: string
  purpose: string
}

interface PlanBand {
  id: string
  label: string
  startMm: number
  depthMm: number
  kind: 'aisle' | 'bed' | 'workway' | 'vent'
}

const greenhouseWidthM = 8.2
const greenhouseLengthM = 80
const bedCentersM = [1.55, 2.75, 3.95, 5.15, 6.35, 7.55]

const bands: PlanBand[] = [
  { id: 'rear-aisle', label: '后墙主通道 · 1200 mm', startMm: 0, depthMm: 1200, kind: 'aisle' },
  ...bedCentersM.flatMap((center, index) => {
    const startMm = Math.round((center - 0.35) * 1000)
    return [
      {
        id: `bed-${index + 1}`,
        label: `栽培垄 ${String(index + 1).padStart(2, '0')} · 700 mm · 双行番茄`,
        startMm,
        depthMm: 700,
        kind: 'bed' as const,
      },
      ...(index < bedCentersM.length - 1
        ? [
            {
              id: `workway-${index + 1}`,
              label: '500 mm 作业道',
              startMm: startMm + 700,
              depthMm: 500,
              kind: 'workway' as const,
            },
          ]
        : []),
    ]
  }),
  { id: 'front-vent', label: '前端放风预留 · 300 mm', startMm: 7900, depthMm: 300, kind: 'vent' },
]

const points: PlanPoint[] = [
  {
    id: 'environment-1',
    code: 'E1',
    name: '环境监测节点 E1',
    layer: 'sensors',
    icon: Thermometer,
    xM: 10,
    yM: bedCentersM[1],
    location: '沿东西方向约 10m · 第2垄',
    purpose: '空气温度、湿度与光照',
  },
  {
    id: 'environment-2',
    code: 'E2',
    name: '环境监测节点 E2',
    layer: 'sensors',
    icon: Sun,
    xM: 40,
    yM: bedCentersM[2],
    location: '沿东西方向约 40m · 第3垄',
    purpose: '空气温度、湿度与光照',
  },
  {
    id: 'environment-3',
    code: 'E3',
    name: '环境监测节点 E3',
    layer: 'sensors',
    icon: Thermometer,
    xM: 70,
    yM: bedCentersM[3],
    location: '沿东西方向约 70m · 第4垄',
    purpose: '空气温度、湿度与光照',
  },
  ...bedCentersM.map((yM, index) => {
    const row = index + 1
    const xM = index % 2 === 0 ? 20 : 60
    return {
      id: `soil-${row}`,
      code: `S${row}`,
      name: `土壤湿度测点 S${row}`,
      layer: 'sensors' as const,
      icon: Droplets,
      xM,
      yM,
      location: `沿东西方向约 ${xM}m · 第${row}垄根区`,
      purpose: `代表第${row}垄根区土壤湿度`,
    }
  }),
  {
    id: 'gateway',
    code: 'GW-01',
    name: 'ZigBee 网关 GW-01',
    layer: 'network',
    icon: Radio,
    xM: 40,
    yM: 0.6,
    location: '棚长中点 · 后墙主通道',
    purpose: '汇聚棚内 ZigBee 传感节点数据',
  },
  {
    id: 'controller',
    code: 'C1',
    name: '水肥控制柜 C1',
    layer: 'controls',
    icon: CircuitBoard,
    xM: 2,
    yM: 0.6,
    location: '暂按西端水肥入口 · 后墙主通道',
    purpose: '泵、阀与控制回路的集中接入点',
  },
  ...bedCentersM.map((yM, index) => {
    const row = index + 1
    return {
      id: `valve-${row}`,
      code: `V${row}`,
      name: `灌溉分区阀 V${row}`,
      layer: 'controls' as const,
      icon: Droplets,
      xM: 2,
      yM,
      location: `暂按西端主管 · 第${row}垄支路`,
      purpose: `独立控制第${row}垄灌溉支路`,
    }
  }),
  ...[20, 60].map((xM, index) => ({
    id: `vent-motor-${index + 1}`,
    code: `M${index + 1}`,
    name: `放风驱动 M${index + 1}`,
    layer: 'controls' as const,
    icon: Wind,
    xM,
    yM: greenhouseWidthM - 0.15,
    location: `沿东西方向约 ${xM}m · 前端放风线`,
    purpose: '暂按东西两段分区控制放风机构',
  })),
  ...[10, 30, 50, 70].map((xM, index) => ({
    id: `fan-${index + 1}`,
    code: `F${index + 1}`,
    name: `循环风机 F${index + 1}`,
    layer: 'controls' as const,
    icon: Fan,
    xM,
    yM: 0.6,
    location: `沿东西方向约 ${xM}m · 后墙高位`,
    purpose: '改善棚内空气流动；安装位置与朝向待复核',
  })),
]

const layerOptions: Array<{ id: PlanLayer; label: string }> = [
  { id: 'all', label: '全部' },
  { id: 'sensors', label: '监测设备' },
  { id: 'controls', label: '控制设备' },
  { id: 'network', label: '通信设备' },
]

const layerLabels: Record<PointLayer, string> = {
  sensors: '监测设备',
  controls: '控制设备',
  network: '通信设备',
}

function getPointCount(layer: PlanLayer) {
  return layer === 'all' ? points.length : points.filter((point) => point.layer === layer).length
}

function getPointPosition(point: PlanPoint) {
  return {
    left: `${(point.xM / greenhouseLengthM) * 100}%`,
    top: `${(point.yM / greenhouseWidthM) * 100}%`,
  }
}

function getPointLocation(point: PlanPoint) {
  const x = point.xM === 0 ? '西端' : `约 ${point.xM}m`
  return `${x} · ${point.location.split('·').at(-1)?.trim() ?? ''}`
}

export function GreenhousePlan() {
  const [layer, setLayer] = useState<PlanLayer>('all')
  const [selectedPointId, setSelectedPointId] = useState<string | null>(null)
  const visiblePoints = layer === 'all' ? points : points.filter((point) => point.layer === layer)
  const selectedPoint = points.find(({ id }) => id === selectedPointId)

  return (
    <section aria-labelledby="greenhouse-plan-title" className="greenhouse-plan">
      <header className="greenhouse-plan-heading">
        <div>
          <h2 id="greenhouse-plan-title">大棚平面图</h2>
          <p>东西向 80m · 棚内净宽 8.2m</p>
        </div>
        <span className="greenhouse-plan-estimate">估算点位 · 非现场安装状态</span>
      </header>

      <div className="greenhouse-plan-workspace">
        <div className="greenhouse-plan-map-column">
          <div aria-label="点位类别" className="greenhouse-plan-filters" role="group">
            {layerOptions.map((option) => (
              <button
                aria-pressed={layer === option.id}
                className={layer === option.id ? 'is-active' : ''}
                key={option.id}
                onClick={() => {
                  setLayer(option.id)
                  setSelectedPointId(null)
                }}
                type="button"
              >
                {option.label} {getPointCount(option.id)}
              </button>
            ))}
          </div>

          <div className="greenhouse-plan-scroll">
            <div aria-label="温室估算布点图" className="greenhouse-plan-canvas" role="group">
              <div aria-hidden="true" className="greenhouse-plan-axis">
                {[0, 20, 40, 60, 80].map((meter) => (
                  <span key={meter} style={{ left: `${(meter / greenhouseLengthM) * 100}%` }}>
                    {meter === 0 ? '西端' : meter === 80 ? '东端 80m' : `${meter}m`}
                  </span>
                ))}
              </div>
              <div
                aria-label="温室俯视布局，长度方向80米，净宽方向8.2米"
                className="greenhouse-plan-board"
                role="group"
              >
                {bands.map((band) => (
                  <div
                    aria-hidden="true"
                    className={`greenhouse-plan-band is-${band.kind}`}
                    key={band.id}
                    style={{
                      top: `${(band.startMm / 8200) * 100}%`,
                      height: `${(band.depthMm / 8200) * 100}%`,
                    }}
                  >
                    <span>{band.label}</span>
                  </div>
                ))}
                {visiblePoints.map((point) => {
                  const Icon = point.icon
                  return (
                    <button
                      aria-label={`${point.name}，估算点位，${getPointLocation(point)}`}
                      aria-pressed={selectedPointId === point.id}
                      className={`greenhouse-plan-marker is-${point.layer}${selectedPointId === point.id ? ' is-selected' : ''}`}
                      key={point.id}
                      onClick={() => setSelectedPointId(point.id)}
                      style={getPointPosition(point)}
                      title={`${point.name} · 估算点位`}
                      type="button"
                    >
                      <Icon aria-hidden="true" size={14} />
                      <span className="visually-hidden">估算点位</span>
                    </button>
                  )
                })}
              </div>
            </div>
          </div>

          <div className="greenhouse-plan-map-meta">
            <span>后墙 / 北侧</span>
            <span>纵向放大示意</span>
            <span>前端放风区 / 南侧</span>
          </div>
          <ul aria-label="点位图例" className="greenhouse-plan-legend">
            <li>
              <span className="is-sensors" />
              监测点
            </li>
            <li>
              <span className="is-controls" />
              控制点
            </li>
            <li>
              <span className="is-network" />
              通信点
            </li>
          </ul>
        </div>

        <aside aria-label="估算点位详情" className="greenhouse-plan-detail" aria-live="polite">
          {selectedPoint ? (
            <>
              <div className={`greenhouse-plan-detail-mark is-${selectedPoint.layer}`}>
                <selectedPoint.icon aria-hidden="true" size={19} />
              </div>
              <span className="greenhouse-plan-detail-kind">
                {layerLabels[selectedPoint.layer]} · 估算
              </span>
              <h3>{selectedPoint.name}</h3>
              <p>{selectedPoint.purpose}</p>
              <dl>
                <div>
                  <dt>建议位置</dt>
                  <dd>{selectedPoint.location}</dd>
                </div>
                <div>
                  <dt>坐标</dt>
                  <dd>
                    {selectedPoint.xM}m × {selectedPoint.yM.toFixed(2)}m
                  </dd>
                </div>
              </dl>
              <p className="greenhouse-plan-detail-note">
                位置待现场确认，不代表设备已安装或在线。
              </p>
            </>
          ) : (
            <>
              <span className="greenhouse-plan-detail-kind">棚体与布点估算</span>
              <h3>运城番茄日光温室</h3>
              <p>冬暖日光温室，东西走向，棚长80m，棚内净宽8.2m。</p>
              <dl>
                <div>
                  <dt>栽培区</dt>
                  <dd>6垄 · 双行番茄</dd>
                </div>
                <div>
                  <dt>监测点</dt>
                  <dd>9处估算</dd>
                </div>
                <div>
                  <dt>控制点</dt>
                  <dd>13处估算</dd>
                </div>
                <div>
                  <dt>通信点</dt>
                  <dd>1处估算</dd>
                </div>
              </dl>
              <p className="greenhouse-plan-detail-note">
                水肥入口、风口结构与所有设备坐标需现场核实。
              </p>
            </>
          )}
        </aside>
      </div>
    </section>
  )
}
