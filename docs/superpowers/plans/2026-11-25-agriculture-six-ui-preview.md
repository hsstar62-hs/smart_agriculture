# 智慧农业六套运维 UI 预览 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 将 `/ui-preview` 改造成六种有明显差异、可切换、可操作的智慧农业运维工作台选择与预览入口。

**Architecture:** 保留正式业务路由不变；在 `features/preview` 内提供静态领域样例数据、选择首页、统一业务内容和六套不同的信息架构/视觉壳。D 方案懒加载复用 `GreenhouseScene`，其模型由本地模拟夹具构造。

**Tech Stack:** React 19、TypeScript、Vite、lucide-react、现有 Three.js 场景与 Vitest/Testing Library/Playwright CLI。

**Spec:** `docs/superpowers/specs/2026-11-25-agriculture-six-ui-preview-design.md`

## Global Constraints

- 不改正式 `/ops`、`/demo` 业务实现、数据库、API、MQTT 协议或模型。
- 不添加依赖、不更改 `package.json` 或 lock 文件。
- 所有预览数值均为本地模拟数据，不向 Supabase 写入，也不伪称真实设备或 AI 状态。
- 只在预览需要时加载 Three.js 数字孪生组件。
- 保持 `/ui-preview` 路由与已有色彩偏好；六方案自身遵循 spec 的各自配色。
- Industrial SCADA 保持紧凑工控信息布局，默认使用温室农业绿；配色和 12–18px 字号控制仅作用于当前预览，不同步真实运维区。

## Review Focus

- 选择页和工作台在 390px 宽度下不造成整页横向溢出；窄表格使用局部滚动。
- 六方案具有结构差异，不是单一布局的颜色切换；测试检查主题和方案标题。
- 选择/返回/快速切换后活动方案与工作台标题一致；键盘可以操作按钮和导航。
- 弹出抽屉可由关闭按钮及 Escape 关闭，不遮挡移动端主要操作。
- 数字孪生模型保持估算属性，设备状态和温室指标均明确为模拟；不会加载真实 API。

---

### Task 1: 选择页和方案切换状态

**Files:**
- Modify: `web/src/features/preview/UiPreviewPage.tsx`
- Modify: `web/src/features/preview/UiPreviewPage.test.tsx`
- Create: `web/src/features/preview/previewData.ts`
- Create: `web/src/features/preview/preview-data.test.ts`

**Interfaces:**
- Produces: `PreviewDesignId` union, six-entry `previewDesigns` catalog, and typed static business data consumed by the dashboard.
- `UiPreviewPage` defaults to the six-card chooser; card selection enters a design; “返回方案选择” returns; top-level design buttons switch variant without losing preview safety.

- [ ] **Step 1: Write failing tests** for six selectable design cards, required names A–F, entering a chosen preview, back-to-selection and quick switch.
- [ ] **Step 2: Run preview tests and observe the expected missing-card/navigation failures.**
- [ ] **Step 3: Implement typed catalog, local-only preview data and chooser state in the preview feature.**
- [ ] **Step 4: Re-run preview tests and confirm selection flow passes.**

### Task 2: Shared agriculture dashboard and distinct visual compositions

**Files:**
- Create: `web/src/features/preview/PreviewWorkbench.tsx`
- Create: `web/src/features/preview/GreenhousePreviewModel.ts`
- Create: `web/src/features/preview/preview-workbench.test.tsx`
- Modify: `web/src/features/preview/UiPreviewPage.tsx`
- Modify: `web/src/features/preview/ui-preview.css`

**Interfaces:**
- `PreviewWorkbench({ designId, onSelectDesign, onBack })` renders a shared scenario with design-specific shell/regions.
- Navigation sections are `overview | environment | devices | alarms | ai | analytics | logs | settings`.
- Preview model exports `greenhousePreviewModel` typed as `GreenhouseModel` with locally derived zones/placements and no network calls.

- [ ] **Step 1: Write failing tests** for all eight navigation destinations, common business metric labels, clear simulated-data disclosure, alarm/device detail drawers, responsive-safe semantics, and 3D canvas presence/fallback.
- [ ] **Step 2: Run tests and observe failures before implementation.**
- [ ] **Step 3: Implement shared panels/sections, interactive mock operations, and the static greenhouse fixture.**
- [ ] **Step 4: Implement six distinct compositions: dark command layout, spacious top-nav bento, dense SCADA console, central Three.js digital twin, editorial field journal, and HUD command center.**
- [ ] **Step 5: Re-run targeted tests; verify all controls alter state without API access.**

### Task 3: Design system polish and verification

**Files:**
- Modify: `web/src/features/preview/ui-preview.css`
- Modify: `web/src/features/preview/UiPreviewPage.test.tsx`
- Optional create: `web/e2e/ui-preview.spec.ts` only if browser smoke coverage fits current test config.

- [ ] **Step 1: Add targeted assertions** for responsive theme classes, accessible navigation, and the dashboard’s mock data labels.
- [ ] **Step 2: Run tests to verify uncovered requirements fail before CSS/behavior polish.**
- [ ] **Step 3: Add six visual systems, selection thumbnails, interaction states, reduced-motion behavior, and tablet/mobile breakpoints.**
- [ ] **Step 4: Run focused tests, full `npm --prefix web run test`, `npm --prefix web run lint`, and `npm --prefix web run build`.**
- [ ] **Step 5: Use Playwright CLI to inspect the chooser, each of six dashboards, the digital twin, mobile overflow and console errors; save useful screenshots in `web/output/playwright/`.**

### Task 4: Industrial SCADA 农业主题与字号调节

**Files:**
- Modify: `web/src/features/preview/previewData.ts`
- Modify: `web/src/features/preview/PreviewWorkbench.tsx`
- Modify: `web/src/features/preview/ui-preview.css`
- Modify: `web/src/features/preview/preview-workbench.test.tsx`

- [x] 默认采用温室绿，并提供田野青绿、日光暖白、夜间墨绿三组配色。
- [x] 在系统设置提供主题切换和 12–18px 字号滑条；字号改变覆盖预览中的整套字体层级。
- [x] Playwright 验证配色实际生效、字号滑条改变 computed font-size，且 320px/390px 手机宽度无横向溢出；小字号最小 9px，滑条触控高度 28px。

## Completion Checks

- `/ui-preview` opens the chooser without requiring login or Supabase credentials.
- All six options enter working previews; chooser/back and quick switching work.
- The eight operational sections are navigable and demonstrate real interactions over static mock data.
- Formal operations routes and package/dependency files remain untouched by this feature.
- Tests, lint, build, and browser smoke checks report their actual results.
