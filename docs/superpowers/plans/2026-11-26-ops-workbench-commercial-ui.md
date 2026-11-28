# 运维工作台商业化 UI 优化实施计划

> **For agentic workers:** execute in the current worktree with the project’s frontend and testing skills. Steps use checkbox syntax for progress tracking.

**Goal:** 在不改变业务行为或数据接口的前提下，统一运维工作区设计系统并改善总览信息层级、导航和多尺寸体验。

**Architecture:** 复用现有 Vue 页面和组件，通过语义化 CSS tokens、展示层的派生数据和局部组件扩展完成。`/ops` 专属呈现保持在工作区作用域；共用数据组件不改变 `/demo` 的既有默认行为。

**Tech Stack:** Vue 3 Composition API、TypeScript、Vue Router、Element Plus、ECharts、Vitest、Playwright。

**Spec:** `docs/superpowers/specs/2026-11-26-ops-workbench-commercial-ui-design.md`

## Global Constraints

- 不修改认证、Supabase schema/API、MQTT、遥测获取、设备状态语义、告警处置逻辑。
- 不新增虚构指标；土壤湿度保留为土壤湿度。
- 所有趋势/变化只来自已有有效 `SensorReading`；空缺使用明确空态。
- `/demo`、`/ops/login`、`/ui-preview` 保持隔离且回归通过。
- 保留三个主题、字号控制、可访问焦点与减少动态效果。

## Review Focus

- 没有第二条有效读数时不得显示变化百分比或微趋势。
- `inventory` 设备不计入已接入设备在线率分母；分母为零显示“—”。
- 无 MQTT 健康数据时显示未知/等待，不推断 Broker 在线。
- 320px 窄屏和字号最大时不能出现页面级横向滚动；设备表只允许自身横向滚动。
- 侧栏折叠不可隐藏屏幕阅读器导航名称，也不可作用于移动端抽屉。

---

### Task 1: 环境指标的真实变化与状态

**Files:** `web/src/components/MetricGrid.vue`, `web/src/components/MetricGrid.test.ts`, `web/src/features/dashboard/OpsDashboardPage.vue`

- [x] 先加单元测试：两条有效读数显示真实差值与微型趋势；一条/无效读数不显示趋势；未解决告警映射到相应指标状态；无关告警不污染指标。
- [x] 单独运行对应 Vitest，确认缺少呈现时按预期失败。
- [x] 基于 `toTrendSeries` 和已有告警扩展 MetricGrid 的可选展示 props，不改变原调用方默认输出。
- [x] 运行 `npm test -- --maxWorkers=1`，确认全量通过。

### Task 2: 总览告警、设备率与 MQTT 摘要

**Files:** `web/src/features/dashboard/OpsDashboardPage.vue`, `web/src/features/dashboard/OpsDashboardPage.test.ts`, `web/src/components/AlarmList.vue`, `web/src/components/AlarmList.test.ts`

- [x] 先加组件测试，锁定在线率分母、无分母状态、最近真实通信/上报为空状态、告警设备名和“查看全部告警”入口。
- [x] 运行对应 Vitest 确认红测。
- [x] 只从 `snapshot.devices`、`snapshot.alarms` 与 `mqtt.health` 派生展示值；告警操作保持原处理器。
- [x] 运行全量 Vitest。

### Task 3: 工作区导航与页面头部

**Files:** `web/src/features/ops/OpsLayout.vue`, `web/src/features/ops/OpsLayout.test.ts`, `web/src/features/ops/ops-vue.css`

- [x] 先增加侧栏折叠、分组导航、全路由温室选择器与当前路由标题的 DOM/交互测试。
- [x] 运行对应 Vitest 确认失败。
- [x] 实现桌面侧栏折叠；保留移动端抽屉；保持 nav link 的可访问名称与现有路由。
- [x] 顶部统一展示温室、当前 MQTT/模拟状态；移除总览中重复的温室选择器。
- [x] 运行全量 Vitest。

### Task 4: 语义设计令牌与跨页面精修

**Files:** `web/src/features/ops/ops.css`, `web/src/features/ops/ops-vue.css`, `web/src/features/ops/mqtt-vue.css`, `web/src/features/dashboard/styles.css`, `web/src/components/TrendPanel.vue`

- [x] 加测试覆盖 ECharts option 中的实际有效数据、平滑曲线、tooltip 和运维页的柔和渐变填充（不改变原时间范围与指标选择）。
- [x] 运行对应测试确认渐变选项缺失。
- [x] 实施提供的农业主题 tokens、卡片层级、状态对比、告警显著性与表格/筛选/连接条统一；避免重复嵌套表面。
- [x] 运行 lint、build 与单元测试。

### Task 5: 响应式与功能回归验收

**Files:** `web/e2e/dashboard.spec.ts`, `web/e2e/vue-migration-smoke.spec.ts`

- [x] 增加 320/390/768/1024/1366/1600/1920 viewport 回归以及侧栏折叠/展开交互验证。
- [x] 截取桌面、移动与主题状态图，人工查看总览、设备、告警、MQTT 页面；验证无横向溢出和控制项重叠。
- [x] 运行全量 Playwright、Vitest、lint 和 build；检查浏览器 console。

## Verification

`cd web && npm test -- --maxWorkers=1 && npm run lint && npm run build && WEB_PORT=5187 npm run test:e2e`
