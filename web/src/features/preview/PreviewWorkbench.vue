<template>
  <main
    :class="[
      'ui-preview-page',
      'preview-workbench-page',
      `theme-${design.id}`,
      design.id === 'scada' ? `scada-palette-${palette}` : '',
    ]"
    :data-font-size="design.id === 'scada' ? fontSize : undefined"
    :style="{ '--wb-text-scale': design.id === 'scada' ? fontSize / 14 : 1 }"
  >
    <div
      :class="['preview-workbench-frame', { 'navigation-collapsed': collapsed }]"
      :data-design-id="design.id"
      :data-font-size="design.id === 'scada' ? fontSize : undefined"
      :data-palette="design.id === 'scada' ? palette : undefined"
      data-testid="preview-workbench"
    >
      <aside class="wb-sidebar">
        <div class="wb-brand">
          <span>✦</span>
          <div><strong>番茄智农</strong><small>运维控制台</small></div>
          <button
            :aria-label="collapsed ? '展开模块导航' : '折叠模块导航'"
            type="button"
            @click="collapsed = !collapsed"
          >
            ☰
          </button>
        </div>
        <div class="wb-sidebar-site">
          <span class="site-avatar">YC</span
          ><span><strong>番茄示范温室</strong><small>山西运城 · 1 号棚</small></span
          ><span>⌄</span>
        </div>
        <nav aria-label="运维工作区模块" class="wb-module-nav">
          <button
            v-for="section in previewSections"
            :key="section.id"
            :aria-label="`${section.label} ${section.short}`"
            :aria-current="activeSection === section.id ? 'page' : undefined"
            :class="{ 'is-active': activeSection === section.id }"
            type="button"
            @click="activeSection = section.id"
          >
            <component
              :is="sectionIcons[section.id]"
              class="nav-glyph"
              aria-hidden="true"
            /><span>{{ section.label }}</span
            ><b v-if="section.id === 'alarms'">2</b><small>{{ section.short }}</small>
          </button>
        </nav>
        <div class="wb-sidebar-footer">
          <span class="user-avatar">郝</span
          ><span><strong>郝帅</strong><small>运维值守 · 预览身份</small></span
          ><span class="online-avatar-dot" />
        </div>
      </aside>
      <section class="wb-stage">
        <header class="wb-topbar">
          <div class="wb-topbar-leading">
            <button
              class="back-to-chooser"
              aria-label="返回六套方案"
              type="button"
              @click="emit('back')"
            >
              <span class="back-arrow">➜</span> <span>方案选择</span></button
            ><span class="topbar-divider" /><span class="current-design-name"
              >{{ design.code }} / {{ design.name }}</span
            >
          </div>
          <nav aria-label="设计方案快速切换" class="design-switcher">
            <button
              v-for="item in previewDesigns"
              :key="item.id"
              :aria-label="`切换到 ${item.name}`"
              :aria-pressed="item.id === designId"
              :class="{ 'is-current': item.id === designId }"
              :title="item.name"
              type="button"
              @click="emit('selectDesign', item.id)"
            >
              <span>{{ item.code }}</span><b>{{ item.name }}</b>
            </button>
          </nav>
          <div class="wb-topbar-tools">
            <input
              v-if="searchOpen"
              v-model="searchValue"
              aria-label="搜索设备"
              placeholder="搜索设备"
              type="search"
            />
            <button
              v-if="design.id === 'scada'"
              aria-label="主题与字号设置"
              class="tool-button"
              type="button"
              @click="activeSection = 'settings'"
            >
              ◐
            </button>
            <button
              :aria-label="searchOpen ? '关闭搜索' : '搜索'"
              class="tool-button"
              type="button"
              @click="toggleSearch"
            >
              ⌕
            </button>
            <button
              aria-label="查看通知"
              class="tool-button notification-trigger"
              type="button"
              @click="openAlarm('alarm-fan-offline')"
            >
              ♧<i />
            </button>
            <span class="topbar-time">更新于 {{ updatedTime }}</span>
            <button
              aria-label="刷新模拟状态"
              class="tool-button"
              type="button"
              @click="updatedTime = '10:42:16'"
            >
              ↻
            </button>
          </div>
        </header>
        <div class="wb-content">
          <div class="wb-module-heading">
            <div class="module-crumb">
              <span>运维工作区</span><i>/</i><strong>{{ activeLabel }}</strong>
            </div>
            <div class="design-stamp">
              <span :style="{ backgroundColor: design.accent }" />{{ design.label
              }}<span class="simulated-chip">模拟环境</span>
            </div>
          </div>

          <template v-if="activeSection === 'overview'">
            <section class="wb-welcome-row">
              <div>
                <span class="welcome-location">⌖ 山西运城 · 冬暖日光温室</span>
                <h1>运城番茄温室 · 实时运维</h1>
                <p>一屏查看环境、设备、告警和作物状态，帮助值班人员快速定位异常。</p>
              </div>
              <div class="welcome-state">
                <span class="state-signal"><i /><i /><i /></span>
                <div><strong>运行平稳</strong><small>示范温室 · 1 号棚</small></div>
              </div>
            </section>
            <section aria-label="温室运行概要" class="wb-site-strip">
              <span
                ><strong>{{ previewStats.greenhouses }}</strong
                >座温室</span
              ><i /><span
                ><strong>{{ previewStats.devices }}</strong
                >台设备</span
              ><i /><span
                ><strong>{{ previewStats.online }}</strong
                >台在线</span
              ><i /><span
                ><strong>{{ previewStats.onlineRate }}</strong
                >在线率</span
              ><i /><span
                ><strong>{{ previewStats.openAlarms }}</strong
                >条待处置</span
              ><b>全部为模拟值</b>
            </section>
            <section aria-label="当前温室环境指标" class="wb-metric-grid">
              <article
                v-for="(metric, index) in previewEnvironmentMetrics"
                :key="metric.key"
                :class="`wb-metric metric-${index}`"
              >
                <div class="metric-topline">
                  <span class="metric-icon">{{ metricGlyphs[index] }}</span><span
                    :class="metric.state === '留意' ? 'metric-attention' : 'metric-state'"
                    >{{ metric.state }}</span
                  >
                </div>
                <span class="metric-label">{{ metric.label }}</span>
                <div class="metric-value">
                  <strong>{{ metric.value }}</strong><span>{{ metric.unit }}</span>
                </div>
                <small>{{ metric.range }}</small>
              </article>
            </section>
            <div :class="`wb-overview-grid overview-${design.layout}`">
              <section v-if="design.id === 'digital-twin'" class="wb-panel wb-twin-panel">
                <div class="wb-panel-heading">
                  <div>
                    <span class="panel-kicker">空间感知 · 参数估算</span>
                    <h2>番茄温室数字孪生</h2>
                    <p>总跨度 9 m · 净宽 8.2 m · 棚长 80 m · 六条栽培垄</p>
                  </div>
                  <span class="twin-tag">交互式三维模型</span>
                </div>
                <div class="twin-stage">
                  <GreenhousePreviewScene @select-device="openDevice" />
                  <div class="twin-scene-caption">
                    <span>拖动旋转 · 滚轮缩放</span><span>尺寸与点位均为模拟估算</span>
                  </div>
                </div>
                <div class="twin-legend">
                  <span>环境传感</span><span>ZigBee 网关</span><span>控制设备</span
                  ><span>离线模拟</span>
                </div>
              </section>
              <section v-else class="wb-panel wb-trend-panel">
                <div class="wb-panel-heading">
                  <div>
                    <span class="panel-kicker">温室微气候</span>
                    <h2>环境变化趋势</h2>
                    <p>空气温度与相对湿度</p>
                  </div>
                  <RangeControls v-model="range" />
                </div>
                <TrendGraphic :range="range" />
                <div class="chart-legend">
                  <span>温度 <b>25.8°C</b></span
                  ><span>湿度 <b>68%</b></span>
                </div>
              </section>
              <section class="wb-panel wb-alert-panel">
                <div class="wb-panel-heading">
                  <div>
                    <span class="panel-kicker">值班待办</span>
                    <h2>实时告警</h2>
                    <p>2 项待处置 · 处置状态为模拟</p>
                  </div>
                  <span class="alert-total">⚠ 2</span>
                </div>
                <AlarmRows
                  :statuses="alarmStatuses"
                  @acknowledge="acknowledgeAlarm"
                  @open="openAlarm"
                />
              </section>
              <section class="wb-panel wb-camera-panel">
                <div class="wb-panel-heading">
                  <div>
                    <span class="panel-kicker">温室视频</span>
                    <h2>作物现场</h2>
                  </div>
                  <span class="camera-live">● 模拟画面</span>
                </div>
                <div class="camera-frame">
                  <CameraIllustration /><span class="camera-label">東侧摄像头 02 · 示例画面</span>
                </div>
                <div class="crop-summary">
                  <span class="crop-health-icon">✿</span>
                  <div><strong>番茄长势观察</strong><small>冠层均匀 · 最近巡检 10:35</small></div>
                  <span class="crop-health">状态良好</span>
                </div>
              </section>
              <section class="wb-panel wb-ai-panel">
                <div class="wb-panel-heading">
                  <div>
                    <span class="panel-kicker">作物健康</span>
                    <h2>AI 病虫害识别</h2>
                  </div>
                  <span class="ai-model-tag">YOLOv8 · 模拟</span>
                </div>
                <div class="ai-result">
                  <div class="leaf-scan" role="img" aria-label="番茄叶片模拟检测示意">
                    <i /><i /><i /><b>OK</b>
                  </div>
                  <div class="ai-result-copy">
                    <strong>未见明显病斑</strong><span>健康置信度 <b>94.2%</b></span
                    ><small>模拟识别 · 非真实诊断结果</small>
                  </div>
                </div>
                <div class="ai-note">演示界面数据，不代表实际模型推理。</div>
              </section>
              <section class="wb-panel wb-device-panel">
                <div class="wb-panel-heading">
                  <div>
                    <span class="panel-kicker">设备资产</span>
                    <h2>设备运行状态</h2>
                    <p>
                      {{ previewStats.devices }} 台模拟资产 · 当前列出
                      {{ previewDevices.length }} 台代表设备
                    </p>
                  </div>
                  <span class="device-count-ring"
                    ><strong>{{ previewStats.onlineRate }}</strong
                    ><small>在线率</small></span
                  >
                </div>
                <DeviceRows :query="searchValue" @select="openDevice" />
              </section>
              <section class="wb-panel wb-log-panel">
                <div class="wb-panel-heading">
                  <div>
                    <span class="panel-kicker">运行记录</span>
                    <h2>最近活动</h2>
                  </div>
                  <span class="log-local-tag">本地样例</span>
                </div>
                <div class="log-list">
                  <div v-for="entry in previewLogs.slice(0, 3)" :key="entry.time" class="log-row">
                    <i :class="`log-dot ${entry.tone}`" /><time>{{ entry.time }}</time
                    ><strong>{{ entry.source }}</strong
                    ><span>{{ entry.event }}</span>
                  </div>
                </div>
              </section>
            </div>
            <p class="mock-disclosure">
              仅使用本地模拟数据，不连接 Supabase、真实 MQTT Broker、摄像头或识别服务。
            </p>
          </template>

          <template v-else-if="activeSection === 'environment' || activeSection === 'analytics'">
            <section class="wb-welcome-row module-welcome">
              <div>
                <span class="welcome-location">☀ 环境监测 · 番茄生长阶段</span>
                <h1>{{ activeLabel }}</h1>
                <p>对照适宜范围查看空气、根区与光照条件。</p>
              </div>
              <span class="range-status">趋势数据：模拟</span>
            </section>
            <section aria-label="当前温室环境指标" class="wb-metric-grid">
              <article
                v-for="(metric, index) in previewEnvironmentMetrics"
                :key="metric.key"
                :class="`wb-metric metric-${index}`"
              >
                <div class="metric-topline">
                  <span class="metric-icon">{{ metricGlyphs[index] }}</span><span
                    :class="metric.state === '留意' ? 'metric-attention' : 'metric-state'"
                    >{{ metric.state }}</span
                  >
                </div>
                <span class="metric-label">{{ metric.label }}</span>
                <div class="metric-value">
                  <strong>{{ metric.value }}</strong><span>{{ metric.unit }}</span>
                </div>
                <small>{{ metric.range }}</small>
              </article>
            </section>
            <section class="module-columns">
              <section class="wb-panel wb-trend-panel">
                <div class="wb-panel-heading">
                  <div>
                    <span class="panel-kicker">温室微气候</span>
                    <h2>环境变化趋势</h2>
                  </div>
                  <RangeControls v-model="range" />
                </div>
                <TrendGraphic :range="range" />
              </section>
              <section class="wb-panel crop-range-panel">
                <div class="wb-panel-heading">
                  <div>
                    <span class="panel-kicker">阶段参考</span>
                    <h2>结果期适宜范围</h2>
                  </div>
                </div>
                <div
                  v-for="metric in previewEnvironmentMetrics"
                  :key="metric.key"
                  class="ideal-row"
                >
                  <span>{{ metric.label }}</span><b>{{ metric.range.replace('适宜 ', '') }}</b
                  ><strong>{{ metric.value }}{{ metric.unit }}</strong>
                </div>
                <small class="module-data-note"
                  >土壤温度与 CO₂ 为预览扩展指标，采集节点尚未接入。</small
                >
              </section>
            </section>
          </template>

          <template v-else-if="activeSection === 'devices'">
            <section class="wb-welcome-row module-welcome">
              <div>
                <span class="welcome-location">▣ 资产盘点 · ZigBee / 网关</span>
                <h1>设备管理</h1>
                <p>查看设备型号、链路状态和最近上报；状态均为模拟演示。</p>
              </div>
              <span class="range-status">{{ previewStats.devices }} 台模拟资产</span>
            </section>
            <section class="device-module-summary">
              <div>
                <strong>{{ previewStats.online }}</strong><span>在线</span>
              </div>
              <div>
                <strong>{{ previewStats.offline }}</strong><span>离线</span>
              </div>
              <div>
                <strong>{{ previewStats.maintenance }}</strong><span>维护中</span>
              </div>
              <div>
                <strong>{{ previewStats.gateways }}</strong><span>网关可达</span>
              </div>
            </section>
            <section class="wb-panel wb-device-panel">
              <div class="wb-panel-heading">
                <div>
                  <span class="panel-kicker">设备资产</span>
                  <h2>设备运行状态</h2>
                  <p>型号参考 · ZigBee · 状态为模拟</p>
                </div>
              </div>
              <DeviceRows :query="searchValue" @select="openDevice" />
            </section>
          </template>

          <template v-else-if="activeSection === 'alarms'">
            <section class="wb-welcome-row module-welcome">
              <div>
                <span class="welcome-location">⚠ 运行保障 · 值班处置</span>
                <h1>实时告警中心</h1>
                <p>先处理离线节点，再复核环境异常；按钮操作只影响当前浏览器预览。</p>
              </div>
              <span class="range-status warning">{{ previewStats.openAlarms }} 项待办</span>
            </section>
            <section class="wb-panel full-alarm-panel">
              <div class="wb-panel-heading">
                <div>
                  <span class="panel-kicker">按风险排序</span>
                  <h2>告警队列</h2>
                </div>
                <span class="mock-badge">演示处置闭环</span>
              </div>
              <AlarmRows
                :statuses="alarmStatuses"
                @acknowledge="acknowledgeAlarm"
                @open="openAlarm"
              />
            </section>
          </template>

          <template v-else-if="activeSection === 'ai'">
            <section class="wb-welcome-row module-welcome">
              <div>
                <span class="welcome-location">✿ 番茄长势 · 图像分析</span>
                <h1>AI 病虫害识别</h1>
                <p>以模拟样例展示摄像头、识别类别和置信度的呈现方式。</p>
              </div>
              <span class="range-status">模型状态：演示</span>
            </section>
            <section class="wb-panel ai-large-panel">
              <div class="wb-panel-heading">
                <div>
                  <span class="panel-kicker">摄像头样例帧</span>
                  <h2>东侧冠层观察</h2>
                </div>
                <span class="camera-live">● 画面模拟</span>
              </div>
              <div class="camera-frame camera-frame-large">
                <CameraIllustration /><span class="detection-box"
                  ><small>健康叶片 94.2%</small></span
                >
              </div>
              <div class="ai-note">演示不执行真实推理；病虫害诊断需现场复核。</div>
              <div class="disease-example">
                <div>
                  <strong>样例提醒：叶片边缘黄化</strong
                  ><small>模拟类别 · 置信度 72.6% · 等待人工复核</small>
                </div>
                <button type="button" @click="aiSampleVisible = !aiSampleVisible">
                  {{ aiSampleVisible ? '收起样例' : '查看样例' }}
                </button>
              </div>
              <aside v-if="aiSampleVisible" aria-label="样例图像说明" class="sample-explanation">
                <strong>样例图像说明</strong>
                <p>静态示意，当前页面没有读取摄像头，也没有调用识别模型。</p>
              </aside>
            </section>
          </template>

          <template v-else-if="activeSection === 'logs'">
            <section class="wb-welcome-row module-welcome">
              <div>
                <span class="welcome-location">▤ 系统记录 · 温室 YC-TOMATO-01</span>
                <h1>历史运行日志</h1>
                <p>按时间检查网关心跳、传感上报和告警流转。</p>
              </div>
              <span class="range-status">本地样例日志</span>
            </section>
            <section class="wb-panel logs-table-panel">
              <div class="wb-panel-heading">
                <div>
                  <span class="panel-kicker">最近事件</span>
                  <h2>运行记录</h2>
                </div>
                <button class="subtle-action" type="button" @click="updatedTime = '10:42:16'">
                  刷新样例 ↻
                </button>
              </div>
              <p aria-live="polite" class="log-refresh-status" role="status">
                样例记录已更新 · {{ updatedTime }}
              </p>
              <div class="log-table">
                <div class="log-table-head">
                  <span>时间</span><span>来源</span><span>事件</span><span>详情</span
                  ><span>级别</span>
                </div>
                <div v-for="entry in previewLogs" :key="entry.time" class="log-table-row">
                  <time>{{ entry.time }}</time><code>{{ entry.source }}</code
                  ><strong>{{ entry.event }}</strong
                  ><span>{{ entry.detail }}</span
                  ><i :class="`log-level ${entry.tone}`">{{
                    entry.tone === 'good' ? '信息' : entry.tone === 'warning' ? '提醒' : '告警'
                  }}</i>
                </div>
              </div>
            </section>
          </template>

          <template v-else-if="activeSection === 'connectivity'">
            <section class="wb-welcome-row module-welcome">
              <div>
                <span class="welcome-location">⌁ 端边网云 · 消息接入示意</span>
                <h1>通信接入</h1>
                <p>展示预期链路，状态不代表真实连通。</p>
              </div>
              <span class="range-status">接入状态：模拟</span>
            </section>
            <section class="wb-panel connectivity-panel">
              <div class="wb-panel-heading">
                <div>
                  <span class="panel-kicker">预览拓扑</span>
                  <h2>设备到云端的数据流</h2>
                </div>
                <span class="mock-badge">非实时连接</span>
              </div>
              <div class="connectivity-flow">
                <article><b>传感节点</b><small>STM32 / ESP32</small></article>
                <span>ZigBee</span>
                <article><b>边缘网关</b><small>GW-01</small></article>
                <span>MQTT</span>
                <article><b>MQTT Bridge</b><small>校验 · 转换</small></article>
                <span>HTTPS</span>
                <article><b>云端数据</b><small>Supabase 示意</small></article>
              </div>
              <div class="topic-example">
                <code>yc/tomato/v1/greenhouses/YC-TOMATO-01/devices/+/telemetry</code
                ><span>主题样例 · 未订阅 Broker</span>
              </div>
            </section>
          </template>

          <template v-else>
            <section class="wb-welcome-row module-welcome">
              <div>
                <span class="welcome-location">⚙ 个人偏好 · 仅本地预览</span>
                <h1>系统设置</h1>
                <p>此页只演示界面状态，不会改变真实项目或云端配置。</p>
              </div>
              <span class="range-status">未保存到云端</span>
            </section>
            <section v-if="design.id === 'scada'" class="wb-panel appearance-panel">
              <div class="wb-panel-heading">
                <div>
                  <span class="panel-kicker">番茄温室 · 运维工作台</span>
                  <h2>外观与可读性</h2>
                  <p>保留 SCADA 信息布局，按棚内光线和岗位习惯调整显示。</p>
                </div>
              </div>
              <fieldset class="appearance-palette-fieldset">
                <legend>主题配色</legend>
                <div aria-label="温室主题配色" class="appearance-palette-grid" role="group">
                  <button
                    v-for="item in scadaPalettes"
                    :key="item.id"
                    :aria-label="`选择主题配色 ${item.name}`"
                    :aria-pressed="palette === item.id"
                    class="appearance-palette-card"
                    type="button"
                    @click="palette = item.id"
                  >
                    <span class="palette-swatches"
                      ><i
                        v-for="color in item.swatches"
                        :key="color"
                        :style="{ backgroundColor: color }" /></span
                    ><strong>{{ item.name }}</strong
                    ><small>{{ item.description }}</small>
                  </button>
                </div>
              </fieldset>
              <div class="appearance-font-control">
                <label for="scada-font-size"
                  ><span
                    ><strong>工作台字号</strong
                    ><small>调整指标、设备表格与辅助信息的文字大小</small></span
                  ><output>{{ fontSize }} px</output></label
                ><input
                  id="scada-font-size"
                  v-model.number="fontSize"
                  aria-label="工作台字号"
                  max="18"
                  min="12"
                  step="1"
                  type="range"
                />
                <div class="font-size-scale-labels">
                  <span>紧凑</span><span>标准</span><span>大字</span>
                </div>
              </div>
              <p class="appearance-local-note">仅对当前 SCADA 预览生效，不写入账户或 Supabase。</p>
            </section>
            <section class="wb-panel settings-panel">
              <div class="wb-panel-heading">
                <div>
                  <span class="panel-kicker">工作台偏好</span>
                  <h2>值班视图</h2>
                </div>
              </div>
              <div v-for="setting in settings" :key="setting.title" class="setting-row">
                <span
                  ><strong>{{ setting.title }}</strong
                  ><small>{{ setting.detail }}</small></span
                ><button
                  :aria-checked="settingValues[setting.title] ?? setting.default"
                  :aria-label="`切换${setting.title}`"
                  class="toggle-switch"
                  role="switch"
                  type="button"
                  @click="
                    settingValues[setting.title] = !(
                      settingValues[setting.title] ?? setting.default
                    )
                  "
                >
                  <i />
                </button>
              </div>
            </section>
          </template>
          <footer class="wb-footer">
            <span>番茄智农 · {{ design.name }} 方案</span
            ><span>仅使用本地模拟数据，不连接 Supabase 或真实设备</span
            ><button type="button" @click="emit('back')">返回方案选择</button>
          </footer>
        </div>
      </section>
    </div>
    <div v-if="drawer" class="drawer-scrim" @click="drawer = null">
      <section
        :aria-label="drawerTitle"
        aria-modal="true"
        class="preview-drawer"
        role="dialog"
        @click.stop
      >
        <header class="drawer-header">
          <div>
            <span class="panel-kicker">模拟详情</span>
            <h2>{{ drawerTitle }}</h2>
          </div>
          <button aria-label="关闭详情" class="drawer-close" type="button" @click="drawer = null">
            ×
          </button>
        </header>
        <div v-if="selectedDevice" class="drawer-content">
          <span :class="`drawer-state ${selectedDevice.tone}`"
            >{{ selectedDevice.status }} · 模拟状态</span
          >
          <dl>
            <div>
              <dt>设备名称</dt>
              <dd>{{ selectedDevice.name }}</dd>
            </div>
            <div>
              <dt>硬件参考</dt>
              <dd>{{ selectedDevice.model }}</dd>
            </div>
            <div>
              <dt>通信方式</dt>
              <dd>{{ selectedDevice.protocol }}</dd>
            </div>
            <div>
              <dt>空间位置</dt>
              <dd>{{ selectedDevice.location }}</dd>
            </div>
            <div>
              <dt>最近上报</dt>
              <dd>{{ selectedDevice.report }}</dd>
            </div>
          </dl>
          <button
            v-if="selectedDevice.kind === '控制器'"
            class="actuator-toggle"
            type="button"
            @click="actuatorOn = !actuatorOn"
          >
            {{ actuatorOn ? '模拟运行中 · 点击停止' : '模拟启动风机' }}
          </button>
          <p class="drawer-disclaimer">预览操作只改变当前页面状态，不会控制真实设备。</p>
        </div>
        <div v-else-if="selectedAlarm" class="drawer-content">
          <span :class="`alarm-status status-${selectedAlarm.severity}`">{{
            alarmStatuses[selectedAlarm.id] ?? selectedAlarm.status
          }}</span>
          <p>{{ selectedAlarm.description }}</p>
          <dl>
            <div>
              <dt>发生时间</dt>
              <dd>{{ selectedAlarm.time }}</dd>
            </div>
            <div>
              <dt>空间位置</dt>
              <dd>{{ selectedAlarm.location }}</dd>
            </div>
            <div>
              <dt>当前值</dt>
              <dd>{{ selectedAlarm.actual }}</dd>
            </div>
          </dl>
          <button
            v-if="(alarmStatuses[selectedAlarm.id] ?? selectedAlarm.status) === '待确认'"
            class="drawer-primary-action"
            type="button"
            @click="acknowledgeAlarm(selectedAlarm.id)"
          >
            确认告警
          </button>
          <p class="drawer-disclaimer">告警为模拟闭环，确认操作不会调用后端。</p>
        </div>
      </section>
    </div>
  </main>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, ref, type Component } from 'vue'
import {
  Connection,
  Cpu,
  Crop,
  List,
  Odometer,
  Setting,
  Sunny,
  TrendCharts,
  Warning,
} from '@element-plus/icons-vue'
import GreenhousePreviewScene from './GreenhousePreviewScene.vue'
import {
  previewAlarms,
  previewDesigns,
  previewDevices,
  previewEnvironmentMetrics,
  previewLogs,
  previewSections,
  previewStats,
  scadaPalettes,
  type PreviewDesignId,
  type PreviewSectionId,
  type ScadaPaletteId,
} from '@/features/preview/previewData'

const props = defineProps<{ designId: PreviewDesignId }>()
const emit = defineEmits<{ back: []; selectDesign: [id: PreviewDesignId] }>()
const activeSection = ref<PreviewSectionId>('overview')
const collapsed = ref(false)
const range = ref('24 小时')
const alarmStatuses = ref<Record<string, string>>({})
const searchOpen = ref(false)
const searchValue = ref('')
const updatedTime = ref('10:42:08')
const aiSampleVisible = ref(false)
const actuatorOn = ref(false)
const settingValues = ref<Record<string, boolean>>({})
const palette = ref<ScadaPaletteId>('field')
const fontSize = ref(14)
const drawer = ref<{ kind: 'device' | 'alarm'; id: string } | null>(null)
const design = computed(() => previewDesigns.find((item) => item.id === props.designId)!)
const activeLabel = computed(
  () => previewSections.find((item) => item.id === activeSection.value)?.label ?? '综合总览',
)
const selectedDevice = computed(() =>
  drawer.value?.kind === 'device'
    ? previewDevices.find((device) => device.id === drawer.value?.id)
    : undefined,
)
const selectedAlarm = computed(() =>
  drawer.value?.kind === 'alarm'
    ? previewAlarms.find((alarm) => alarm.id === drawer.value?.id)
    : undefined,
)
const drawerTitle = computed(() =>
  selectedDevice.value
    ? `${selectedDevice.value.code} 设备详情`
    : (selectedAlarm.value?.title ?? '详情'),
)
const sectionIcons: Record<PreviewSectionId, Component> = {
  overview: Odometer,
  environment: Sunny,
  devices: Cpu,
  alarms: Warning,
  ai: Crop,
  analytics: TrendCharts,
  logs: List,
  connectivity: Connection,
  settings: Setting,
}
const metricGlyphs = ['♨', '◌', '♨', '⌁', '☼', '◉']
const settings = [
  { title: '严重告警提醒', detail: '设备离线或环境超限时显示高优先级状态', default: true },
  { title: '展示模拟数据标识', detail: '在样例指标、识别结果和日志中保留来源标记', default: true },
  { title: '紧凑信息密度', detail: '优先展示设备、告警和运行记录', default: false },
]
function acknowledgeAlarm(id: string) {
  alarmStatuses.value[id] = '已确认'
}
function toggleSearch() {
  searchOpen.value = !searchOpen.value
  searchValue.value = ''
}
function openDevice(id: string) {
  drawer.value = { kind: 'device', id }
}
function openAlarm(id: string) {
  drawer.value = { kind: 'alarm', id }
}
function onKeyDown(event: KeyboardEvent) {
  if (event.key === 'Escape') drawer.value = null
}
window.addEventListener('keydown', onKeyDown)
onBeforeUnmount(() => window.removeEventListener('keydown', onKeyDown))
</script>

<script lang="ts">
/* eslint-disable vue/one-component-per-file -- preview-only render helpers stay near their single consumer. */
import { defineComponent, h } from 'vue'

const RangeControls = defineComponent({
  props: { modelValue: { type: String, required: true } },
  emits: ['update:modelValue'],
  setup(props, { emit }) {
    return () =>
      h(
        'div',
        { class: 'trend-ranges', 'aria-label': '趋势时间范围' },
        ['6 小时', '24 小时', '7 天'].map((value) =>
          h(
            'button',
            {
              type: 'button',
              'aria-pressed': props.modelValue === value,
              onClick: () => emit('update:modelValue', value),
            },
            value,
          ),
        ),
      )
  },
})

const TrendGraphic = defineComponent({
  props: { range: { type: String, required: true } },
  setup(props) {
    return () => {
      const temp =
        props.range === '6 小时'
          ? 'M0 145 C80 110 150 130 220 92 S350 110 420 78 S580 70 720 29'
          : props.range === '7 天'
            ? 'M0 116 C80 130 150 95 220 112 S350 76 420 103 S580 88 720 46'
            : 'M0 150 C80 130 130 98 190 113 S300 84 360 96 S470 74 530 85 S640 39 720 34'
      const humidity =
        props.range === '6 小时'
          ? 'M0 123 C90 110 170 120 250 110 S400 120 500 100 S640 92 720 84'
          : 'M0 116 C90 124 160 107 240 112 S360 129 440 106 S580 119 720 101'
      return h(
        'div',
        {
          class: 'trend-graphic',
          role: 'img',
          'aria-label': `${props.range}环境趋势，空气温度 25.8 摄氏度，湿度 68%`,
        },
        [
          h(
            'div',
            { class: 'trend-axis' },
            ['32°', '26°', '20°', '14°'].map((value) => h('span', value)),
          ),
          h('svg', { viewBox: '0 0 720 230', preserveAspectRatio: 'none', 'aria-hidden': 'true' }, [
            h('path', { class: 'trend-gridlines', d: 'M0 20H720 M0 80H720 M0 140H720 M0 200H720' }),
            h('path', { class: 'trend-temp-line', d: temp }),
            h('path', { class: 'trend-humidity-line', d: humidity }),
          ]),
          h(
            'div',
            { class: 'trend-time-labels' },
            ['00:00', '06:00', '12:00', '18:00', '现在'].map((value) => h('span', value)),
          ),
        ],
      )
    }
  },
})

const CameraIllustration = defineComponent({
  setup() {
    return () =>
      h('svg', { class: 'camera-illustration', viewBox: '0 0 360 170', 'aria-hidden': 'true' }, [
        h('rect', { width: 360, height: 170, fill: '#d9e4d1' }),
        h('path', { d: 'M0 98 180 14 360 98v72H0Z', fill: '#c6d4bb' }),
        h('path', {
          d: 'M16 170V81L180 16l164 65v89M16 81h328M80 56v114m100-154v154m100-114v114',
          fill: 'none',
          stroke: '#f8f8e9',
          'stroke-width': 4,
        }),
        h('path', {
          d: 'M30 170V137m30 33v-44m30 44v-57m30 57v-68m30 68v-72m30 72v-62m30 62v-68m30 68v-56m30 56v-42m30 42v-32',
          stroke: '#507b4d',
          'stroke-width': 8,
          'stroke-linecap': 'round',
        }),
      ])
  },
})

const DeviceRows = defineComponent({
  props: { query: { type: String, default: '' } },
  emits: ['select'],
  setup(props, { emit }) {
    const devices = computed(() =>
      previewDevices.filter(
        (device) =>
          !props.query.trim() ||
          `${device.code} ${device.name} ${device.kind}`
            .toLocaleLowerCase()
            .includes(props.query.trim().toLocaleLowerCase()),
      ),
    )
    return () =>
      h(
        'div',
        { class: 'device-list' },
        devices.value.length
          ? devices.value.map((device) =>
              h(
                'button',
                { class: 'device-row', type: 'button', onClick: () => emit('select', device.id) },
                [
                  h(
                    'span',
                    { class: `device-kind ${device.tone}` },
                    device.kind === '网关' ? '⌘' : device.kind === '传感器' ? '◉' : '◌',
                  ),
                  h('span', { class: 'device-copy' }, [
                    h('strong', device.name),
                    h('small', `${device.code} · ${device.model}`),
                  ]),
                  h('span', { class: `device-state ${device.tone}` }, [h('i'), device.status]),
                  h('span', { class: 'device-report' }, device.report),
                  h('span', { class: 'device-open-icon' }, '↗'),
                ],
              ),
            )
          : h('p', { class: 'empty-search' }, '没有找到匹配设备。试试输入设备编号或类型。'),
      )
  },
})

const AlarmRows = defineComponent({
  props: { statuses: { type: Object as () => Record<string, string>, required: true } },
  emits: ['open', 'acknowledge'],
  setup(props, { emit }) {
    return () =>
      h(
        'div',
        { class: 'alarm-list' },
        previewAlarms.map((alarm) => {
          const status = props.statuses[alarm.id] ?? alarm.status
          return h('article', { class: `alarm-row alarm-${alarm.severity}` }, [
            h(
              'span',
              { class: 'alarm-priority' },
              alarm.severity === 'critical' ? '高' : alarm.severity === 'warning' ? '中' : '恢',
            ),
            h('div', { class: 'alarm-row-copy' }, [
              h(
                'button',
                {
                  class: 'alarm-open-title',
                  type: 'button',
                  onClick: () => emit('open', alarm.id),
                },
                alarm.title,
              ),
              h('small', `${alarm.location} · ${alarm.time} · ${alarm.actual}`),
            ]),
            h('span', { class: `alarm-status status-${alarm.severity}` }, status),
            status === '待确认'
              ? h(
                  'button',
                  {
                    class: 'alarm-action',
                    type: 'button',
                    'aria-label': '确认',
                    onClick: () => emit('acknowledge', alarm.id),
                  },
                  '确认',
                )
              : h(
                  'button',
                  {
                    class: 'alarm-detail-button',
                    type: 'button',
                    'aria-label': `查看告警详情：${alarm.title}`,
                    onClick: () => emit('open', alarm.id),
                  },
                  '↗',
                ),
          ])
        }),
      )
  },
})

export default {
  components: { RangeControls, TrendGraphic, CameraIllustration, DeviceRows, AlarmRows },
}
</script>

<style scoped>
.nav-glyph {
  width: 17px;
  height: 17px;
  flex: none;
  text-align: center;
}
.trend-ranges button {
  color: inherit;
}
.device-list button {
  font: inherit;
}
</style>
