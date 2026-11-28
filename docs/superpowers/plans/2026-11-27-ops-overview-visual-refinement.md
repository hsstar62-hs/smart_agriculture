# 运维总览 UI 精修实施计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 在不改业务逻辑、接口、数据和功能的前提下，提升运维总览卡片、状态层次和趋势图的视觉质感。

**Architecture:** 保留 `OpsDashboardPage` 的 DOM、数据组件和布局，用总览作用域 CSS 为其增加轻量毛玻璃表面、农业科技配色和克制悬停反馈。只允许调整 `TrendPanel` 的视觉选项（提示框、网格、渐变色），不改变输入、输出、图表数据或交互。

**Tech Stack:** Vue 3、TypeScript、CSS、ECharts、Playwright。

**Spec:** `docs/superpowers/specs/2026-11-27-ops-overview-visual-refinement-design.md`

## Global Constraints

- 不改变业务逻辑、接口、数据、功能、路由或布局结构。
- 总览视觉改动必须限定在 `.ops-shell-overview` / `.dashboard-content-ops` 页面范围。
- 浅色主题的主色为 `#145C42`，强调色为 `#F59E0B`；夜间主题沿用已有高对比主题变量。
- 继续支持 320px–1920px 视口、字号缩放、键盘焦点和 `prefers-reduced-motion`。
- 不引入依赖，不生成或写入模拟数据。

## Review Focus

- 三套主题：卡片、图表提示和状态文字在 field/daylight/night-shift 均保持对比度；用主题切换浏览器测试验证。
- 窄屏与大字号：不产生横向溢出或挤压交互；用现有 320–1920px E2E 断言验证。
- 告警与设备状态：红/橙/绿/蓝/中性色仍按原业务语义显示；用总览真实 fixture 检查告警强调和设备状态。
- 趋势图：现有指标切换、时间范围、tooltip 和读数不变；用现有图表 E2E 交互检查。
- 减少动态偏好和键盘：不新增自动动画，保留焦点样式；用现有 reduced-motion E2E 与人工键盘检查验证。

---

### Task 1: 精修运维总览卡片与趋势图外观

**Files:**
- Modify: `web/src/features/dashboard/styles.css` — 仅添加/调整总览作用域样式。
- Modify: `web/src/components/TrendPanel.vue` — 仅调整 ECharts tooltip/grid/area 的视觉配置，不变更数据和事件。
- Test: `web/e2e/dashboard.spec.ts` — 增加总览卡片表面、主题适配和交互不变的浏览器断言。

**Interfaces:**
- Consumes: `OpsDashboardPage` 现有 `.dashboard-content-ops` 类、主题 CSS 变量及 `TrendPanel` 现有 props/events。
- Produces: 只改变视觉呈现；任何组件 props、events、API 调用和数据结构保持原样。

- [x] **Step 1: 增加视觉与回归 E2E 断言**

  扩展现有总览浏览器测试，断言指标/摘要/图表表面使用克制的 blur、统一圆角与细边框；三主题对比可读；指标和告警卡状态色保留语义；仍可切换趋势指标和时间范围。

- [x] **Step 2: 运行新断言确认 RED**

  Run: `WEB_PORT=5187 npm run test:e2e -- --grep "overview visual treatment"`
  Expected: 新增的毛玻璃/圆角呈现断言失败，现有总览及页面功能保持可加载。

- [x] **Step 3: 添加总览作用域卡片与背景样式**

  在 `styles.css` 中调校总览背景雾绿光晕、半透明高可读表面、细边框、柔和阴影、14–16px 圆角、图标/状态强调和轻量 hover；用主题变量适配夜间墨绿，尊重减少动态偏好。

- [x] **Step 4: 统一趋势图展示参数**

  在 `TrendPanel.vue` 的现有 ECharts 选项中调整 tooltip、坐标网格和面积渐变颜色，使其使用总览主题 token；不改序列、筛选、时间范围、事件和 tooltip 内容。

- [x] **Step 5: 运行目标 E2E 确认 GREEN 并人工截图复核**

  Run: `WEB_PORT=5187 npm run test:e2e -- --grep "overview visual treatment|authenticated ops navigation"`
  Expected: 断言通过；桌面与移动端无溢出；主题切换和图表控件仍可用。

- [x] **Step 6: 完整验证**

  Run: `npm test -- --maxWorkers=1 && npm run lint && npm run build && WEB_PORT=5187 npm run test:e2e`
  Expected: 单元测试、lint、生产构建和全量 E2E 全部退出码为 0。
