# 运维工作台统一视觉升级实施计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans (Native, current session). Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 在保持功能和页面结构不变的前提下，统一 `/ops` 五个路由的颜色令牌、卡片/表格材质、控件状态与主题响应。

**Architecture:** 以 `.ops-shell` 为样式边界，在共享主题 CSS 中定义设计令牌；在 `ops-vue.css` 和已有页面专属样式中消费令牌。总览仍限于其现有作用域，温室场景主体保持原始渲染，仅统一外围面板。用组件测试/E2E 证明主题、路由和功能未改变。

**Tech Stack:** Vue 3、CSS、Vitest、Playwright。

**Spec:** `docs/superpowers/specs/2026-11-27-ops-workbench-unified-visual-design.md`

## Global Constraints

- 只改 `/ops` 工作区视觉，不变更页面结构、业务逻辑、接口、数据、路由、认证或功能。
- 颜色基线使用雾蓝灰 `#EEF3F6`、白色 `#FFFFFF`、主文字 `#25313B`、科技蓝 `#347D9F`、生态绿 `#2F7958`、琥珀橙 `#D99536`；严重/错误沿用现有红色语义。
- 保留 field/daylight/night-shift 主题、字号滑条和现有响应式行为。
- 不改 `/demo`、`/ops/login`、`/ui-preview`，不引入依赖和模拟数据。
- 不在温室场景、图表、整页滚动层增加重型/持续装饰动效；尊重 `prefers-reduced-motion`。

## Review Focus

- 主题切换后表面、文本、状态标签仍有足够对比；由 OpsLayout 组件测试和主题 E2E 覆盖。
- 设备和告警表格在手机宽度可横向查看而不撑开主视口；由设备/告警页面 E2E 断言主视口无额外横向溢出、表格容器仍可滚动。
- 字号调节到两端时导航/工具栏不重叠；由外观面板交互 E2E 覆盖最小和最大字号。
- 温室空间工作区画布尺寸、图层控件、点位 hover 不被外围材质样式覆盖；由温室页面现有场景测试与 E2E 覆盖。
- 模拟/未连接/离线/维护等状态不得被颜色重映射成真实在线；由设备、MQTT现有语义测试和 E2E 文案断言覆盖。

## File Map

- Modify `web/src/features/ops/ops.css`: `.ops-shell` 主题令牌、工作区背景和公共 transitions；不改登录页规则。
- Modify `web/src/features/ops/opsAppearance.ts`: field 主题 swatch 改为新画布/生态绿/边框，以保持外观选择器预览与实际呈现一致。
- Modify `web/src/features/ops/ops-vue.css`: 公共导航/顶栏/表格/表面/状态/焦点细节。
- Modify `web/src/features/dashboard/styles.css`: 仅在现有 `.ops-shell-overview` 作用域统一总览局部面板与背景，保留 `/demo` 规则。
- Modify `web/src/features/ops/greenhouse-vue.css`: 温室表单、外围面板、说明/告警和控制样式；不改变场景布局/绘制逻辑。
- Modify `web/src/features/ops/mqtt-vue.css`: MQTT 信息区、代码块和复制控件的表面层级。
- Modify `web/e2e/vue-migration-smoke.spec.ts` 或既有工作区 E2E: 增加跨路由主题/视口/样式边界回归断言；不得覆盖或重写当前未提交迁移测试。

---

### Task 1: 用浏览器断言锁定工作区视觉边界

**Files:**
- Modify: `web/e2e/vue-migration-smoke.spec.ts` (或定位后的现有 ops E2E 文件)
- Test: `web/e2e/*.spec.ts`

**Interfaces:**
- Consumes: 现有 `/ops` 登录态 fixture、外观面板和 `data-ops-theme`。
- Produces: 可验证的页面边界（`.ops-shell`）、主题 token、窄屏无视口溢出及非目标路由隔离。

- [x] **Step 1: 写回归断言**：覆盖 `/ops`、`/ops/devices`、`/ops/alarms`、`/ops/integrations/mqtt`、`/ops/greenhouse` 的 `.ops-shell` token 与页面存活；选择 field/daylight/night-shift 后检查主题属性和关键文本；手机宽度检查 `documentElement.scrollWidth <= innerWidth`；检查 `/demo`、登录、预览页不带 `.ops-shell`。
- [x] **Step 2: 运行目标 E2E 确认 RED**：`npm run test:e2e -- --grep "ops unified visual system"`；至少一个针对新增 token/主题外观的断言应失败，不能因迁移或登录 fixture 错误而失败。
- [x] **Step 3: 保持测试名和测试隔离**：复用已有 setup/登录态，不改任何生产逻辑或业务 fixture。

### Task 2: 建立共享工作区视觉令牌与壳层材质

**Files:**
- Modify: `web/src/features/ops/ops.css`
- Modify: `web/src/features/ops/ops-vue.css`
- Modify: `web/src/features/ops/opsAppearance.ts`
- Test: Task 1 的主题/范围测试、`opsAppearance.test.ts` 和 `OpsLayout.test.ts`

**Interfaces:**
- Consumes: `.ops-shell[data-ops-theme]` 和现有主题状态。
- Produces: `.ops-shell` 内稳定的表面、文本、边框、状态、focus、selection、scrollbar 和过渡令牌。

- [x] **Step 1: 令牌**：field 主题使用雾蓝灰底、白色主体表面；daylight/night-shift 定义同语义的可读覆盖值；新增蓝、绿、橙的用途令牌且沿用现有错误/告警语义色。
- [x] **Step 2: 壳层样式**：在 `.ops-shell` 增加低强度静态背景光晕；顶栏、侧栏、导航和主要容器用轻微材质/边界区分；保持当前 grid 列宽、固定/粘性定位和移动导航行为。
- [x] **Step 3: 控件与状态**：整合焦点、悬停、在线提示和过渡；不新增永久动画，reduced-motion 时关闭非必要动效。同步更新 field 主题预览色样本，并为它增加精确测试。
- [x] **Step 4: 运行目标测试**：`npm test -- src/features/ops/OpsLayout.test.ts` 与 Task 1 定向 E2E，应通过。

### Task 3: 对齐总览、设备与告警内容面板

**Files:**
- Modify: `web/src/features/dashboard/styles.css`
- Modify: `web/src/features/ops/ops-vue.css`
- Test: `DashboardPage.test.ts` / `OpsDashboardPage.test.ts`、`DevicesPage.test.ts`、`AlarmsPage.test.ts`

**Interfaces:**
- Consumes: Task 2 的 `.ops-*` 令牌和现有页面 DOM。
- Produces: 总览摘要/指标/趋势、设备列表、告警列表共享相同表面层级，状态颜色不跨语义。

- [x] **Step 1: 总览外观**：只调整 `.ops-shell-overview` 子树的背景、面板和色调；保留 `/demo` 下原样式、布局、图表 props 和状态内容。
- [x] **Step 2: 表格与告警**：复用共享表面令牌统一表头、行 hover、设备状态、筛选器和告警强调；维持水平滚动容器和所有状态/操作。
- [x] **Step 3: 目标单测**：运行对应 dashboard/device/alarm Vitest 文件，现有渲染、筛选、设备详情和告警处理断言应通过。

### Task 4: 对齐 MQTT 与温室外围工作面

**Files:**
- Modify: `web/src/features/ops/mqtt-vue.css`
- Modify: `web/src/features/ops/greenhouse-vue.css`
- Test: `MqttIntegrationPage.test.ts`、`GreenhouseSpacePage.test.ts`

**Interfaces:**
- Consumes: Task 2 的共享令牌和现有组件 DOM。
- Produces: MQTT 状态/接入合同与温室工程面板具有一致边界、控件、focus 和主题对比。

- [x] **Step 1: MQTT surface**：状态条按已有 tone 变体；事实区、协议示例、复制控件使用统一表面/边框，不改状态来源、消息内容或复制行为。
- [x] **Step 2: 温室外围 surface**：统一尺寸面板、控制/告警卡、字段和设备列表；不覆盖 canvas/SVG 颜色逻辑、设备位置或场景尺寸计算。
- [x] **Step 3: 目标单测**：运行 MQTT 和温室工作台单测；现有 API/mock、设备选择、保存、图层和模拟状态行为保持通过。

### Task 5: 完整浏览器质检与回归

**Files:**
- Test: `web/e2e/vue-migration-smoke.spec.ts`、现有 ops E2E 与相关单测

**Interfaces:**
- Consumes: 全部工作区路由与当前模拟 fixture。
- Produces: 主题、字号、视口、焦点、模拟状态和样式边界验证结果。

- [x] **Step 1: 桌面与移动验收**：在 1440px 与 390px 视口走查五个页面；必要时增加 320px smoke 检查；确认无额外横向溢出。
- [x] **Step 2: 主题/字号验收**：循环三主题，滑动字号到最小与最大；检查可读性、换行和控件可用。
- [x] **Step 3: 浏览器验收**：Playwright 检查控制台无错误，导航/筛选/告警操作/复制/温室控制仍可用；截图供视觉复核。
- [x] **Step 4: 全量回归**：`npm test -- --maxWorkers=1 && npm run lint && npm run build && npm run test:e2e -- --workers=1`；报告任何既存、与本次无关的失败，不扩展到迁移修复。
