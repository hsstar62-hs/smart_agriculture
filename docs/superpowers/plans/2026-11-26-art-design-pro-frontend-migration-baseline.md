# 智慧农业前端迁移基线

- 日期：2026-11-26（迁移开始前）
- 基线 commit：`0c9775de29698e2a41b20514d871f6b67445df35`
- 执行分支：`codex/art-design-pro-frontend-migration`

## 路由与认证基线

| URL | 当前页面/行为 |
|---|---|
| `/demo` | 公开的模拟数据总览 |
| `/ops/login` | 单账号 Supabase 运维登录 |
| `/ui-preview` | 六套工作台视觉预览 |
| `/ops` | 受保护的运维总览 |
| `/ops/greenhouse` | 温室空间与设备节点工作台 |
| `/ops/devices` | 设备台账与筛选 |
| `/ops/alarms` | 告警筛选、确认和解决闭环 |
| `/ops/integrations/mqtt` | MQTT 接入健康状态与说明 |

`/ops` 下全部深层页面受认证保护；匿名访问应先恢复 session，再 replace 导航到 `/ops/login`。未知路径回到 `/demo`。温室空间路由不启动 Ops MQTT 健康轮询。

## 自动化覆盖

- Vitest：dashboard、auth、设备/告警 selectors、Ops shell、外观偏好、温室布局/模拟上传等纯 TS 与 React Testing Library 测试。
- Playwright `e2e/dashboard.spec.ts`：`/demo` 桌面/手机；匿名 Ops 重定向；已登录总览、设备、MQTT；设备表触屏/键盘滚动；三主题/字号与模拟说明。
- Playwright `e2e/greenhouse-space.spec.ts`：温室空间保存和显式模拟上传、告警闭环、手机面板、横截面及字号两端。

## 环境变量和运行端口

- `VITE_SUPABASE_URL`：Supabase URL；本地默认 `http://127.0.0.1:54321`。模拟空间/遥测写入只允许 loopback URL。
- `VITE_SUPABASE_ANON_KEY`：公开 anon key（不在本文件记录值）。
- Vite/Playwright 前端：`127.0.0.1:5173`。
- Vite `/api/mqtt` 开发代理目标：`http://127.0.0.1:1880`。
- Supabase 本地 API 默认端口：`54321`。

## 迁移前命令结果

| 命令 | 结果 |
|---|---|
| `npm --prefix web test` | 通过：29 个测试文件、189 项测试。Three.js 在 jsdom 中尝试取得 canvas context 时输出 `Not implemented` 警告；不影响测试退出结果。 |
| `npm --prefix web run build` | 通过。Vite 生成 React build；Rolldown 提示有超过 500 kB 的 chunk。 |
| `npm --prefix web run test:e2e` | 9/10 通过。唯一失败：`desktop greenhouse workbench saves spatial data and persists an explicitly uploaded simulation` 等待节点按钮 `/西段冠层环境模拟节点/` 包含 `15.0m` 超时 30 秒；其余 9 项包括登录保护、demo 桌面/手机、Ops 设备/外观和温室手机/告警/字号用例通过。按迁移计划只记录基线，不在 Task 1 修复。Playwright/Node 另输出 `NO_COLOR` 与 `FORCE_COLOR` 环境变量警告。 |

## 工作区保护清单

开始迁移前 `git status --short` 已有大量改动；它们全部视为用户已有内容，不能归为迁移新增，也不得 reset、clean、全量 stash 或宽泛暂存。主要范围：

- 已修改：根 `README.md`、启动脚本、Supabase seed/tests、`web/README.md`、React dashboard/ops/auth 源码与测试、`web/package.json`/lockfile、Vite/Playwright 配置。
- 已有未跟踪：技能配置、研究与旧计划/spec、Supabase 本地配置/migrations/tests、温室空间与模拟数据逻辑、preview 页面、E2E 用例、构建输出，以及项目报告 DOCX。
- 具体路径以迁移开始时 `git status --short` 输出为准；迁移新增文件必须由此基线区分。不得覆盖与迁移无关的 Supabase、MQTT 或启动器改动。

迁移计划确认前实际观察到的完整短状态快照（不含本 baseline 文件本身）：

```text
 M README.md
 M scripts/test-start-local.sh
 M start-local.sh
 M supabase/seed.sql
 M supabase/tests/tomato_mqtt_ingestion_test.sql
 M supabase/tests/tomato_seed_test.sql
 M web/README.md
 M web/e2e/dashboard.spec.ts
 M web/package-lock.json
 M web/package.json
 M web/playwright.config.ts
 M web/src/app/router.tsx
 M web/src/components/AlarmList.tsx
 M web/src/components/DeviceTable.tsx
 M web/src/components/MetricGrid.tsx
 M web/src/components/TrendPanel.tsx
 M web/src/features/auth/auth.test.tsx
 M web/src/features/dashboard/DashboardPage.test.tsx
 M web/src/features/dashboard/DashboardPage.tsx
 M web/src/features/dashboard/GreenhousePlan.test.tsx
 M web/src/features/dashboard/GreenhousePlan.tsx
 M web/src/features/dashboard/OpsDashboardPage.test.tsx
 M web/src/features/dashboard/api.test.ts
 M web/src/features/dashboard/styles.css
 M web/src/features/dashboard/types.ts
 M web/src/features/ops/DevicesPage.test.tsx
 M web/src/features/ops/DevicesPage.tsx
 M web/src/features/ops/MqttHealthProvider.test.tsx
 M web/src/features/ops/MqttHealthProvider.tsx
 M web/src/features/ops/OpsLayout.test.tsx
 M web/src/features/ops/OpsLayout.tsx
 M web/src/features/ops/deviceSelectors.test.ts
 M web/src/features/ops/deviceSelectors.ts
 M web/src/features/ops/ops.css
 M web/src/test/factories.ts
 M web/vite.config.ts
?? .agents/
?? .codex/
?? docs/research/
?? docs/superpowers/plans/2026-11-18-tomato-greenhouse-simulation.md
?? docs/superpowers/plans/2026-11-19-greenhouse-persisted-simulation.md
?? docs/superpowers/plans/2026-11-19-greenhouse-workbench-ux.md
?? docs/superpowers/plans/2026-11-25-agriculture-six-ui-preview.md
?? docs/superpowers/plans/2026-11-25-real-ops-scada-theme.md
?? docs/superpowers/plans/2026-11-26-art-design-pro-frontend-migration.md
?? docs/superpowers/specs/2026-11-18-tomato-greenhouse-3d-simulation-design.md
?? docs/superpowers/specs/2026-11-19-greenhouse-persisted-simulation-design.md
?? docs/superpowers/specs/2026-11-19-greenhouse-workbench-ux-design.md
?? docs/superpowers/specs/2026-11-25-agriculture-six-ui-preview-design.md
?? docs/superpowers/specs/2026-11-25-real-ops-scada-theme-design.md
?? docs/superpowers/specs/2026-11-26-art-design-pro-frontend-migration-design.md
?? docs/superpowers/specs/2026-11-26-art-design-pro-ops-design.md
?? skills-lock.json
?? supabase/local/
?? supabase/migrations/20261118000000_tomato_greenhouse_spatial_model.sql
?? supabase/migrations/20261118000001_tomato_cultivation_dimensions.sql
?? supabase/migrations/20261119000000_tomato_device_model_references.sql
?? supabase/migrations/20261119000001_tomato_simulated_telemetry.sql
?? supabase/migrations/20261124000000_tolerate_decimal_layout_precision.sql
?? supabase/tests/tomato_device_model_references_test.sql
?? supabase/tests/tomato_greenhouse_spatial_model_test.sql
?? supabase/tests/tomato_simulated_telemetry_cleanup_test.sql
?? supabase/tests/tomato_simulated_telemetry_test.sql
?? web/e2e/greenhouse-space.spec.ts
?? web/output/
?? web/src/features/greenhouse/
?? web/src/features/ops/GreenhouseSpacePage.test.tsx
?? web/src/features/ops/GreenhouseSpacePage.tsx
?? web/src/features/ops/greenhouse-space.css
?? web/src/features/ops/greenhouseSpaceApi.test.ts
?? web/src/features/ops/greenhouseSpaceApi.ts
?? web/src/features/ops/opsAppearance.test.ts
?? web/src/features/ops/opsAppearance.ts
?? web/src/features/preview/
?? web/src/lib/supabase/guards.ts
?? 番茄智慧农业系统开发模块与接口架构设计.docx
```
