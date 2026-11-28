export type PreviewDesignId = 'omarchy' | 'apple' | 'scada' | 'digital-twin' | 'nature' | 'command-center'

export type PreviewDesign = {
  id: PreviewDesignId
  code: string
  name: string
  label: string
  description: string
  layout: string
  base: string
  surface: string
  accent: string
  feature: string
}

export const previewDesigns: PreviewDesign[] = [
  {
    id: 'omarchy', code: 'A', name: 'Omarchy Dark', label: '深林命令台',
    description: '暗色极简与克制极光，值班信息像一台安静而清晰的命令终端。',
    layout: 'command-layout', base: '#101713', surface: '#18231d', accent: '#B7E36A', feature: '命令式侧栏 · 趋势优先',
  },
  {
    id: 'apple', code: 'B', name: 'Apple Minimal', label: '轻盈监测台',
    description: '自然浅绿、宽松留白和柔和分区，让环境状态一眼可读。',
    layout: 'airy-layout', base: '#F5F7F3', surface: '#FFFFFF', accent: '#668A68', feature: '顶部导航 · 呼吸感 Bento',
  },
  {
    id: 'scada', code: 'C', name: 'Industrial SCADA', label: '农业运维控制台',
    description: '保留 SCADA 高密度运维布局，以温室绿为主色，并支持配色与字号调整。',
    layout: 'dense-layout', base: '#17271E', surface: '#21342A', accent: '#91C46D', feature: '当前采用方向 · 温室农业主题',
  },
  {
    id: 'digital-twin', code: 'D', name: '3D Digital Twin', label: '温室数字孪生',
    description: '把温室三维空间作为主画布，传感点位直接连接环境读数。',
    layout: 'scene-layout', base: '#101A18', surface: '#182521', accent: '#73D9B4', feature: 'Three.js 场景 · 空间点位',
  },
  {
    id: 'nature', code: 'E', name: 'Nature Editorial', label: '自然农事手记',
    description: '奶油白底色和植物生长叙事，把温室数据组织成农事观察。',
    layout: 'editorial-layout', base: '#F2EBDD', surface: '#FBF8F0', accent: '#557653', feature: '编辑式排版 · 作物观察',
  },
  {
    id: 'command-center', code: 'F', name: 'Futuristic Command Center', label: '未来指挥中心',
    description: '深蓝 HUD、数据流与模拟识别面板，突出告警和分析线索。',
    layout: 'hud-layout', base: '#0D1420', surface: '#151F2D', accent: '#43D8E5', feature: 'HUD 面板 · AI 线索',
  },
]

export const scadaPalettes = [
  { id: 'field', name: '田野青绿', description: '深林底色 · 叶片绿强调', swatches: ['#17271E', '#91C46D', '#E2B34F'] },
  { id: 'daylight', name: '日光暖白', description: '棚内日光 · 柔和叶绿', swatches: ['#EEF3E8', '#4F8057', '#C18C3D'] },
  { id: 'night-shift', name: '夜间墨绿', description: '低照度值守 · 清晰薄荷绿', swatches: ['#0C1712', '#75D0A8', '#D9B85B'] },
] as const

export type ScadaPaletteId = (typeof scadaPalettes)[number]['id']

export const previewSections = [
  { id: 'overview', label: '综合总览', short: '总览' },
  { id: 'environment', label: '环境监测', short: '环境' },
  { id: 'devices', label: '设备管理', short: '设备' },
  { id: 'alarms', label: '告警中心', short: '告警' },
  { id: 'ai', label: 'AI 病虫害识别', short: 'AI识别' },
  { id: 'analytics', label: '数据分析', short: '分析' },
  { id: 'logs', label: '历史运行日志', short: '日志' },
  { id: 'connectivity', label: '通信接入', short: '接入' },
  { id: 'settings', label: '系统设置', short: '设置' },
] as const

export type PreviewSectionId = (typeof previewSections)[number]['id']

export const previewEnvironmentMetrics = [
  { key: 'air-temperature', label: '空气温度', value: '25.8', unit: '°C', range: '适宜 22–28°C', state: '正常', source: '模拟数据' },
  { key: 'air-humidity', label: '空气湿度', value: '68', unit: '%', range: '适宜 60–80%', state: '正常', source: '模拟数据' },
  { key: 'soil-temperature', label: '土壤温度', value: '19.4', unit: '°C', range: '适宜 16–24°C', state: '正常', source: '模拟数据' },
  { key: 'soil-moisture', label: '土壤湿度', value: '41', unit: '%', range: '适宜 35–55%', state: '留意', source: '模拟数据' },
  { key: 'light-intensity', label: '光照强度', value: '18.4', unit: 'klx', range: '适宜 12–30 klx', state: '正常', source: '模拟数据' },
  { key: 'co2', label: 'CO₂ 浓度', value: '684', unit: 'ppm', range: '参考 400–1,000 ppm', state: '正常', source: '模拟数据' },
] as const

export const previewDevices = [
  { id: 'gateway-01', code: 'GW-01', name: '温室边缘网关', kind: '网关', model: 'ZigBee / 4G 网关', protocol: 'ZigBee + 4G', status: '在线', tone: 'online', signal: '—', report: '10:42:08', location: '后墙设备区' },
  { id: 'air-east', code: 'STM-AIR-E', name: '东侧空气温湿度节点', kind: '传感器', model: 'STM32 + SHT30', protocol: 'ZigBee', status: '在线', tone: 'online', signal: '−64 dBm', report: '10:42:03', location: '东侧冠层高度' },
  { id: 'root-03', code: 'STM-ROOT-03', name: '栽培垄 03 根区节点', kind: '传感器', model: 'STM32 + 土壤探头', protocol: 'ZigBee', status: '在线', tone: 'online', signal: '−61 dBm', report: '10:41:59', location: '栽培垄 03 根区' },
  { id: 'fan-02', code: 'SIM-FAN-02', name: '循环风机 2 号', kind: '控制器', model: '模拟风机控制器', protocol: 'ZigBee', status: '离线', tone: 'offline', signal: '—', report: '10:21:17', location: '东侧结构位' },
] as const

export const previewAlarms = [
  { id: 'alarm-fan-offline', title: '循环风机 2 号离线', description: '设备心跳超过 15 分钟未更新，请检查供电与网关链路。', time: '10:21:17', location: '东侧结构位', severity: 'critical', status: '待确认', actual: '无心跳' },
  { id: 'alarm-soil-low', title: '栽培垄 03 土壤湿度偏低', description: '根区湿度接近番茄当前生长阶段下限，建议复核滴灌支路。', time: '10:38:02', location: '栽培垄 03', severity: 'warning', status: '处理中', actual: '26%' },
  { id: 'alarm-light-recovered', title: '东侧光照已恢复正常', description: '读数回到推荐区间，记录保留用于趋势分析。', time: '09:52:44', location: '东侧冠层', severity: 'resolved', status: '已恢复', actual: '18.4 klx' },
] as const

export const previewLogs = [
  { time: '10:42:08', source: 'GW-01', event: '网关心跳上报', detail: 'ZigBee 网络状态正常 · 21 个节点可达', tone: 'good' },
  { time: '10:42:03', source: 'STM-AIR-E', event: '环境遥测接收', detail: '空气温度 25.8°C · 相对湿度 68%', tone: 'good' },
  { time: '10:38:02', source: 'STM-ROOT-03', event: '土壤阈值提醒', detail: '土壤湿度 26% · 告警进入处理中', tone: 'warning' },
  { time: '10:21:17', source: 'SIM-FAN-02', event: '设备心跳超时', detail: '超过离线阈值 · 已生成模拟告警', tone: 'critical' },
] as const

export const previewStats = {
  greenhouses: 1,
  devices: 31,
  online: 28,
  offline: 1,
  maintenance: 2,
  onlineRate: '90.3%',
  openAlarms: 2,
  cameras: '2 / 2',
  gateways: '1 / 1',
} as const
