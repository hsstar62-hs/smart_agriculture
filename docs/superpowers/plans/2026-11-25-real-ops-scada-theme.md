# 正式运维工作区农业 SCADA 主题实施计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 将农业 SCADA 主题、三种配色和 12–18 px 字号控制应用到正式 `/ops/*` 工作区并持久化。

**Architecture:** 在持久挂载的 `OpsLayout` 上读取并保存版本化本地外观偏好，通过根 `data-ops-theme` 与字号 CSS 变量向所有子页面传递主题。页面样式使用农业色彩令牌；不改变路由、认证、数据或设备交互。

**Tech Stack:** React、TypeScript、React Router、CSS、Vitest、Testing Library、Playwright CLI。

**Spec:** `docs/superpowers/specs/2026-11-25-real-ops-scada-theme-design.md`

## Global Constraints

- 只作用于已登录 `/ops/*`，不影响 `/demo`、`/ops/login` 或 `/ui-preview`。
- 默认主题 `field`，字号 14 px；可选 `daylight`、`night-shift`，字号范围 12–18 px。
- 使用版本化 localStorage 键 `tomato-ops-appearance:v1`，仅保存主题 ID 与字号。
- 颜色必须保留正常、提示、告警、故障的既有语义；不引入新依赖、不写云端偏好。

## Review Focus

- localStorage 缺失、JSON 损坏、未知主题或不可用时应回退默认偏好；由偏好读写测试覆盖。
- 主题切换后跨运维路由与刷新仍保持；由 OpsLayout 集成测试覆盖。
- 字号最小值不能把辅助标签缩到 9 px 以下；由字体控制与 CSS 断言/浏览器检查覆盖。
- 320 px 手机宽度顶栏、外观面板不能产生整页横向溢出；由 Playwright 浏览器检查覆盖。
- 更换主题不应改变 MQTT 状态、告警文本或设备状态；由现有业务测试回归与浏览器检查覆盖。

---

### Task 1: 本地偏好模型与存储

**Files:**
- Create: `web/src/features/ops/opsAppearance.ts`
- Create: `web/src/features/ops/opsAppearance.test.ts`

**Interfaces:**
- `OpsThemeId`: `'field' | 'daylight' | 'night-shift'`
- `OpsAppearance`: `{ theme: OpsThemeId; fontSize: number }`
- `readOpsAppearance(): OpsAppearance` 与 `writeOpsAppearance(value: OpsAppearance): void`

- [ ] 先写测试：缺少设置返回 `{ theme: 'field', fontSize: 14 }`；有效值可回读；损坏 JSON、未知主题、非 12–18 整数与 Storage 异常均安全回退。
- [ ] 运行 `npm --prefix web run test -- src/features/ops/opsAppearance.test.ts`，确认测试因模块/实现缺失失败。
- [ ] 实现 3 个方案元数据、校验、版本键和安全读写；Storage 异常不得使页面崩溃。
- [ ] 重跑该测试，确认通过。

### Task 2: 运维外观控件与跨页面保存

**Files:**
- Modify: `web/src/features/ops/OpsLayout.tsx`
- Modify: `web/src/features/ops/OpsLayout.test.tsx`

**Interfaces:**
- 页面根传递 `data-ops-theme`、`data-font-size` 与 `--ops-text-scale`。
- 顶栏「外观设置」按钮打开可键盘关闭的面板；面板包含主题组、字号滑条和当前字号输出。

- [ ] 先写集成测试：控件默认可访问；选夜间主题写入 localStorage 并设置根属性；字号 18 更新根属性与存储；切换子路由仍保持同一选择。
- [ ] 运行 `npm --prefix web run test -- src/features/ops/OpsLayout.test.tsx`，确认新断言失败。
- [ ] 在 `OpsLayout` 懒初始化读取偏好并通过 effect 保存；提供三种主题按钮、12–18 px range、Escape/关闭按钮和响应式外观面板。
- [ ] 重跑 OpsLayout 测试，确认通过且原有导航、温室选择、MQTT 状态和登出测试不回归。

### Task 3: 主题令牌与字号覆盖

**Files:**
- Modify: `web/src/features/ops/ops.css`
- Modify: `web/src/features/dashboard/styles.css`
- Modify: `web/src/features/ops/greenhouse-space.css`

- [ ] 为 `field`、`daylight`、`night-shift` 建立 SCADA 颜色令牌，并把运维侧栏、总览卡片、表格、温室参数与状态面板接入变量。
- [ ] 将上述工作区样式中的固定像素字号接入 `--ops-text-scale`，声明 `--ops-min-font-size: 9px`；变量缺失时回退原尺寸，保证演示路由不受影响。
- [ ] 添加 popover、焦点样式和 820/560 px 响应式布局；保持温室 3D 场景与语义状态色可辨。

### Task 4: 回归与视觉验收

**Files:**
- No source changes expected; if findings require fixes, update the owning task's source/test.

- [ ] 运行 `npm --prefix web run test`、`npm --prefix web run lint`、`npm --prefix web run build`。
- [ ] 用 Playwright 在登录后 `/ops` 与至少 `/ops/greenhouse`、`/ops/devices` 检查默认/夜间/暖白主题、字号和刷新持久化。
- [ ] 在 320 px 与桌面视口检查外观面板、页面无整页横向溢出；检查控制台错误为 0；保存桌面和手机截图到 `web/output/playwright/`。
