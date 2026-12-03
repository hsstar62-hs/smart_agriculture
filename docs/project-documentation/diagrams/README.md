# 图表目录与再生成方法

[返回文档入口](../README.md)

13 张图均使用中文标注，每张保留 `.mmd` 可编辑源码和实际渲染的 `.svg`。主色为蓝/绿，规划或需核验节点用浅黄并写出状态；不依赖颜色单独表达含义。正文引用 SVG，不要求阅读器支持 Mermaid 插件。

| 图号 | 标题 | 可编辑源文件 | 渲染图 |
| --- | --- | --- | --- |
| 01 | 当前软件技术架构 | [MMD](architecture/01-system-architecture.mmd) | [SVG](architecture/01-system-architecture.svg) |
| 02 | 软件功能模块结构 | [MMD](architecture/02-function-modules.mmd) | [SVG](architecture/02-function-modules.svg) |
| 03 | 物联网硬件拓扑与规划边界 | [MMD](hardware/03-hardware-topology.mmd) | [SVG](hardware/03-hardware-topology.svg) |
| 04 | ESP32 传感器采集流程 | [MMD](hardware/04-sensor-collection.mmd) | [SVG](hardware/04-sensor-collection.svg) |
| 05 | 系统业务流程 | [MMD](business/05-business-flow.mmd) | [SVG](business/05-business-flow.svg) |
| 06 | 前后端交互时序 | [MMD](business/06-frontend-sequence.mmd) | [SVG](business/06-frontend-sequence.svg) |
| 07 | 核心业务数据库 ER | [MMD](database/07-core-er.mmd) | [SVG](database/07-core-er.svg) |
| 08 | AI 预览现状与规划流程 | [MMD](business/08-ai-status.mmd) | [SVG](business/08-ai-status.svg) |
| 09 | 部署架构与证据边界 | [MMD](deployment/09-deployment.mmd) | [SVG](deployment/09-deployment.svg) |
| 10 | 开发生命周期与产物 | [MMD](business/10-lifecycle.mmd) | [SVG](business/10-lifecycle.svg) |
| 11 | 模拟告警生命周期 | [MMD](business/11-alarm-lifecycle.mmd) | [SVG](business/11-alarm-lifecycle.svg) |
| 12 | 土壤水分—泵机模拟状态 | [MMD](business/12-pump-state.mmd) | [SVG](business/12-pump-state.svg) |
| 13 | 认证、名单与审核 ER | [MMD](database/13-auth-er.mmd) | [SVG](database/13-auth-er.svg) |

ER 图来自 [迁移字段提取](../assets/collect-schema.mjs) 后的关键字段选择及实际 FK 人工复核；不表示读取了生产数据库。图 08 的推理链是规划，当前仅存在 UI 模拟预览。

## 渲染环境与命令

本次使用 Mermaid CLI `12.2.0`、本机 Google Chrome，以及 [统一主题](../assets/mermaid-config.json) 和 [Puppeteer 配置](../assets/puppeteer-config.json)。配置中的 Chrome 路径是本次工作站路径，迁移到另一机器时应调整新文档配置。依赖通过 npm 缓存获取，没有修改应用依赖清单。

在项目根目录使用已安装的 `mmdc` 执行：

```bash
mmdc -i docs/project-documentation/diagrams/architecture/01-system-architecture.mmd \
  -o docs/project-documentation/diagrams/architecture/01-system-architecture.svg \
  -c docs/project-documentation/assets/mermaid-config.json \
  -p docs/project-documentation/assets/puppeteer-config.json \
  -b white --size 1800
```

CLI `12.2.0` 使用 `--size`，不接受旧式 `-w`；本次首轮旧参数失败后已按实际 `--help` 修正并重新渲染全部 13 张。具体结果见 [渲染记录](../assets/diagram-validation.json)。更新 `.mmd` 后应同步生成 SVG，并再次运行文档校验。
