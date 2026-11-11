# 运城番茄智慧农业 Supabase 数据模型设计

**状态：** 已由用户确认，适用于开发/演示项目

**日期：** 2026-11-11

## 目标

为运城番茄智慧农业监测网页建立最小可用的 Supabase 数据模型，并提供可重复导入的模拟数据。模型服务于环境监测、设备状态和告警展示，不负责真实硬件接入或设备控制。

## 背景与约束

- 作物为番茄，地点为山西省运城市。
- 设备方案包含 STM32 传感节点、ZigBee 和网关。
- 当前工作区已初始化并链接 Supabase CLI；现有网页是静态演示页面，没有应用源码或既有数据库模型。
- 本次数据全部为模拟值，不填入真实人员姓名、电话、精确地理位置或现场设备凭证。
- 本次按开发/演示项目执行。真实生产数据上线前必须收紧匿名访问策略并建立身份认证与授权。

## 方案

比较了两种落地方式：直接在 Supabase SQL Editor 执行 SQL 操作较快，但不利于版本管理和复现；在本地用版本化 migration 与 seed 文件管理，初次步骤稍多，却能审阅、追踪并在其他环境重放。由于本地 CLI 已链接项目，采用第二种方式。

使用版本化 SQL migration 建立表、约束、索引和行级安全策略；使用 `supabase/seed.sql` 放入虚构温室、设备、读数和告警。迁移和种子均须可重复运行，不得清空或重置远端数据库。部署前使用 `supabase db push --dry-run --remote` 预览，再使用 `supabase db push --include-seed --remote` 应用迁移与种子。

## 数据模型

所有对象位于 `public` schema。主键使用 UUID，服务器时间使用 `timestamptz`。

### `greenhouses`

保存温室基本信息：`id`、唯一编码 `code`、`name`、`province`、`city`、`crop`、可空的 `area_m2`、演示用 `responsible_person` 和 `created_at`。模拟责任人使用“演示值守员”等虚构标签。

### `devices`

保存网关和采集设备：`id`、所属 `greenhouse_id`、唯一设备编码 `code`、`name`、`device_type`、通信 `protocol`、`hardware_model`、可空 `gateway_id`、`status`、可空 `signal_strength_dbm`、`last_seen_at` 和 `created_at`。网关自身没有上级网关；STM32 传感节点通过 `gateway_id` 关联 ZigBee 网关。

### `sensor_readings`

保存时序测量：`id`、`device_id`、`metric`、数值 `value`、`unit`、设备采集时间 `recorded_at`、服务端接收时间 `received_at` 和 `quality`。指标限定为空气温度、空气湿度、土壤湿度、光照强度；单位分别为 `°C`、`%`、`%`、`lx`。通过 `(device_id, metric, recorded_at)` 唯一约束防止重复测量，并建立按设备、指标和时间查询的索引。

### `alarms`

保存阈值告警：`id`、`greenhouse_id`、可空 `device_id`、`metric`、`severity`、`title`、`details`、`actual_value`、`threshold_value`、`status`、`opened_at`、可空 `acknowledged_at`、可空 `acknowledged_by`、可空 `resolved_at` 和 `created_at`。处理人使用虚构演示标签，不建立用户账户表。

## 关系

- 一个温室拥有多个设备和告警。
- 传感节点属于一个温室，并可关联一个网关。
- 一个传感设备产生多条测量记录。
- 告警可关联到温室和具体设备；设备删除时，测量记录随设备删除，历史告警仍保留温室关联并允许设备引用为空。

## 模拟数据

- 一个运城番茄示范温室，面积保持未知，责任人字段使用虚构标签。
- 一个 `GW-01` ZigBee 网关；三个 STM32 节点分别采集空气温湿度、土壤湿度和光照。
- 生成最近 24 小时按小时采样的时序数据，温室环境数值位于合理展示范围。
- 建立一条土壤湿度偏低的未处理演示告警。
- 温室与设备使用稳定业务编码；读数依赖时间唯一约束并使用 upsert，重复执行种子脚本不会复制同一时刻的测量。

## 安全策略

- 四张表均启用 RLS。
- `anon` 与 `authenticated` 仅获 SELECT 权限，并各自只拥有对应的 SELECT RLS 策略；匿名写入和修改一律拒绝。
- 本次公开读取范围仅包含没有个人信息的模拟数据，以便当前无登录演示网页读取。
- 前端不得包含 PAT、数据库密码或 `service_role` 密钥。公开页面只能使用 Supabase anon/publishable key；这类公开密钥依靠 RLS 限制访问。
- 在接入真实读数、真实人员或开放生产网页前，先移除匿名读取并改用认证用户策略；真实硬件写入另行设计受控的服务端入口。

## 范围外

- 用户/角色账户体系和真实责任人档案。
- STM32、ZigBee 网关的 MQTT/HTTP/串口协议接入。
- 执行器控制、灌溉/施肥自动化和控制审计。
- 生产环境数据保留、分区、备份和告警通知。

## 验收标准

1. 迁移可以在空白数据库成功应用，且不会删除或重置已有对象。
2. 四张表、外键、检查约束、索引和 RLS 策略均存在。
3. 种子脚本产生一个温室、一个网关、三个传感节点、最近 24 小时读数和一条未处理告警；重复执行不会复制相同业务编码或时间测量。
4. anon 可以读取模拟记录，但不能插入、更新或删除。
5. 公开查询不返回真实个人信息，项目密钥和数据库凭证不写入 SQL、文档或前端。

## 部署与验证

先检查远端迁移预览；确认仅包含本设计中的新增表、约束、索引和策略后再执行部署。部署后检查四表记录数量，并以 anon 权限验证 SELECT 成功、写操作被 RLS 拒绝。禁止使用远端 `db reset`。

Supabase CLI 参考：

- [CLI workflows](https://supabase.com/docs/guides/local-development/cli-workflows)
- [Seeding your database](https://supabase.com/docs/guides/local-development/seeding-your-database)
