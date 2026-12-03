# 证据索引与核验边界

核验日期：2026-12-03（Asia/Shanghai）。分支 codex/sim-alert-pump-release；HEAD d32589f2ffe9e5aafed28fcaf55db3d4a2fe0fcd。当前有大量既有未提交文件，本报告针对工作区，不能直接代表 master 或生产版本。[源文件哈希清单](source-inventory.json)记录文档编辑前 382 个已跟踪/非忽略文件。

本次未读取私有环境变量值，未执行数据库迁移，未连接生产数据库，未启动 MQTT 发布器。代码、测试、部署三种证据分开记录。

## E01 前端与依赖

[路由](../../../web/src/app/router.ts)、[依赖](../../../web/package.json)、[Vite](../../../web/vite.config.ts)、[入口](../../../web/src/main.ts)、[App](../../../web/src/App.vue)。实际为 Vue 3，不是 React。

## E02 查询和监测

[数据 API](../../../web/src/features/dashboard/api.ts)、[轮询](../../../web/src/features/dashboard/useDashboardVue.ts)、[选择器](../../../web/src/features/dashboard/selectors.ts)、[类型](../../../web/src/features/dashboard/types.ts)、[趋势](../../../web/src/components/TrendPanel.vue)、[指标卡片](../../../web/src/components/MetricGrid.vue)。

## E03 运维功能

[总览](../../../web/src/features/dashboard/OpsDashboardPage.vue)、[水泵状态机](../../../web/src/features/greenhouse/pumpControl.ts)、[告警页](../../../web/src/features/ops/AlarmsPage.vue)、[设备页](../../../web/src/features/ops/DevicesPage.vue)、[MQTT 页](../../../web/src/features/ops/MqttIntegrationPage.vue)、[健康契约](../../../web/src/features/ops/mqttHealth.ts)、[健康轮询](../../../web/src/features/ops/useMqttHealthVue.ts)、[布局](../../../web/src/features/ops/OpsLayout.vue)、[状态样式](../../../web/src/features/dashboard/styles.css)。

## E04 认证和权限

[Auth 服务](../../../web/src/features/auth/vueAuthService.ts)、[登录页](../../../web/src/features/auth/LoginPage.vue)、[Turnstile](../../../web/src/features/auth/TurnstileChallenge.vue)、[审核服务](../../../web/src/features/ops/operatorAccessReviewService.ts)、[审核页](../../../web/src/features/ops/OperatorAccessReviewPage.vue)、[Supabase 客户端](../../../web/src/lib/supabase/client.ts)、[环境模板](../../../web/.env.example)、[部署说明](../../deployment/turnstile-auth-setup.md)。

## E05 数据库

[14 个迁移](../../../supabase/migrations/)、[pgTAP 测试](../../../supabase/tests/)、[种子](../../../supabase/seed.sql)、[本地配置](../../../supabase/config.toml)、[清理 SQL](../../../supabase/local/simulated_telemetry_cleanup.sql)。[字段自动目录](schema-catalog.md)记录 10 张项目表；auth.users 为外部托管表，不把它虚构成自建表。迁移顺序和后续覆盖见第 06 章。

## E06 MQTT 双链路

[本地服务](../../../services/mqtt-bridge/src/main.ts)、[消息契约](../../../services/mqtt-bridge/src/contracts/schemas.ts)、[主题](../../../services/mqtt-bridge/src/contracts/topics.ts)、[处理器](../../../services/mqtt-bridge/src/ingest/handler.ts)、[健康接口](../../../services/mqtt-bridge/src/health.ts)。

[Wokwi 接收器](../../../services/wokwi-ingest/src/main.ts)、[校验](../../../services/wokwi-ingest/src/ingest.ts)、[固定契约](../../../services/wokwi-ingest/src/contracts.ts)、[RPC 适配器](../../../services/wokwi-ingest/src/supabaseIngest.ts)、[模拟发布器](../../../services/wokwi-ingest/src/simulatorPublisher.ts)。

[Broker 容器](../../../infra/mqtt/compose.yaml)、[Mosquitto 配置](../../../infra/mqtt/config/mosquitto.conf)、[ACL](../../../infra/mqtt/config/acl)、[Wokwi 服务说明](../../../services/wokwi-ingest/README.md)。

## E07 硬件与空间

[固件](../../../simulators/wokwi-esp32/wokwi-esp32.ino)、[电路](../../../simulators/wokwi-esp32/diagram.json)、[ADC 模型](../../../simulators/wokwi-esp32/src/telemetry_model.h)、[构建脚本](../../../simulators/wokwi-esp32/build.sh)。

[空间读取](../../../web/src/features/greenhouse/api.ts)、[布局校验](../../../web/src/features/greenhouse/layout.ts)、[三维场景](../../../web/src/features/greenhouse/sceneFactory.ts)、[情景模拟](../../../web/src/features/greenhouse/simulation.ts)、[快照上传](../../../web/src/features/greenhouse/simulationApi.ts)、[布局保存](../../../web/src/features/ops/greenhouseSpaceApi.ts)、[传感器研究](../../research/greenhouse-sensor-placement.md)。

## E08 AI 预览

[预览组件](../../../web/src/features/preview/PreviewWorkbench.vue)、[静态数据](../../../web/src/features/preview/previewData.ts)、[预览设计](../../superpowers/specs/2026-11-25-agriculture-six-ui-preview-design.md)。界面明确写有“YOLOv8 · 模拟”“演示不执行真实推理”。在应用/服务/模拟器/数据库中未发现模型权重、推理 API 或识别结果表。

## E09 开发和部署依据

[根 README](../../../README.md)、[启动脚本](../../../start-local.sh)、[RackNerd 方案](../../superpowers/specs/2026-12-02-racknerd-simulated-telemetry-design.md)、[RackNerd 计划](../../superpowers/plans/2026-12-02-racknerd-simulated-telemetry.md)、[方案目录](../../superpowers/specs/)、[实施计划](../../superpowers/plans/)。计划引用 deploy/systemd，但当前目录不存在，不能据此宣布服务部署完成。

## E10 既有 Word 材料

已读取根目录及个人指南目录的 DOCX 正文 XML，未修改原件。重要入口：
[背景分析](../../../基于物联网的智慧农业检测与管理系统背景分析.docx)、
[管理 V1.2](../../../基于物联网的智慧农业检测与管理系统项目管理文档V1.2.docx)、
[接口架构](../../../番茄智慧农业系统开发模块与接口架构设计.docx)、
[个人开发指南](../../../番茄智慧农业系统模块个人开发指南.docx)、
[个人指南目录](../../guides/个人模块开发指南/)、
[设计基线](../../../番茄智慧农业项目核心设计基线三页版.docx)。

V1.2 与接口架构材料仍写 React/Vite；个人 Web 指南把七条分页/删除写为待验收任务，当前源代码已有对应实现。文档中的验收标准不能当作已完成声明。

## 分析方法

采用 research 的证据整理方法及 verification-before-completion 的核验要求。前期并行委派未收到有效分析结果，主体结论由主会话直接检查；最终独立只读复核确认 React/Vue 口径差异及两条 MQTT 链路边界，未作为完整审计证明。安全部分使用 security-best-practices 的 Vue/通用前端检查方法，未开展渗透测试。未发现专门 Mermaid 或项目管理技能，图表采用 Mermaid CLI 实际渲染，不虚构技能调用。

分析覆盖目录、运行入口、数据查询、身份和权限、全部迁移、两条接入服务、固件、电路、模拟算法、测试配置、部署计划和 Word 版本。无用资源与重复模型采用静态检索判断；不宣称完成形式化证明或逐行安全审计。
