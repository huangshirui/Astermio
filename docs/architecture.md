# Astermio 星图系统架构边界

## 1. 独立项目

Astermio 是独立的观察与协作工作空间。被观察系统不能成为其运行的必需依赖，反之亦然。

## 2. V0.1 逻辑结构

```text
Human / AI Clients
       │
       ├── Web
       └── MCP / Tool
              │
              ▼
        Astermio 星图 API
              │
      ┌───────┼────────┐
      ▼       ▼        ▼
   Domain   Layout   State
   Model    Model    Model
      │
      ▼
Workspace / Unit Graph
Draft / Revision / Diff
```

## 3. 仓库模块边界

### `apps/web`

面向人的 Canvas（画布）与 View（视图）。负责可视化与交互，不拥有 Canonical Model 的业务规则。

### `apps/api`

Astermio API / 后端控制面。负责持久化、领域操作、Revision、Layout、State 等服务入口。

Online Experience V0.3（在线体验 V0.3）先在这里实现最小 Cloudflare Worker + D1 持久化边界。V0.3 可以暂时保存经过领域校验的 Workspace Experience Snapshot（工作区体验快照），但这只是在线闭环的存储形态，不得被误认为最终领域数据库已经定型。

### `packages/domain`

最核心模块。负责：

- Workspace / Unit / Relationship / Facet 等领域类型；
- V0.1 Invariants（不变量）；
- Draft / Publish / Diff 规则；
- Definition / Runtime / Work 三类数据边界；
- Schema 校验。

UI 和 MCP 都不应绕过 Domain Rule 直接改变模型语义。Online Experience V0.3 的 API 写入同样必须复用这里的校验，而不能仅依赖 Web 校验。

### `packages/mcp`

面向 ChatGPT、其他 AI / Agent 的 MCP / Tool 接口。

原则：AI 直接读取结构化 Model，不通过视觉识别理解架构。

### `packages/adapters`

GitHub、Cloudflare、n8n、Observability 等外部事实源适配器。

V0.1 只留边界，不要求自动接入完成。

### `schemas`

对外稳定的机器可读 Schema。Schema 版本与应用代码版本解耦管理。

## 4. 部署边界

Web、API 和持久化适配器保持模块独立。公开部署模板仅包含示例值；实际环境、资源标识、认证策略及运行配置由部署者在私有环境管理。实现选择不得反向污染领域模型。

## 5. 事实所有权

Astermio 拥有：

- Canonical System Graph（规范系统图谱）；
- Draft / Published Revision；
- Diff / Change Log；
- Layout；
- Unit 与外部事实源的映射；
- Astermio 自身的 Runtime / Work State 投影。

外部系统继续拥有各自事实：

- GitHub：代码、Issue、PR、CI；
- Notion：文档、计划、决策；
- Cloudflare / Runtime：部署和运行事实；
- n8n：工作流运行事实；
- 其他监控系统：Metrics / Logs / Alerts / Incidents。

Astermio 连接和投影这些事实，而不是复制并取代所有外部系统。

## 6. Experience Workspace storage adapters

The Experience Workbench's Save/Reload port accepts a complete validated
Model + Layout snapshot and an opaque revision. Astermio Cloud retains the
atomic object representation; the optional GitHub adapter serializes the
same snapshot into deterministic multi-file repository data, using Git
revision/branch semantics. The rest of the editor does not depend on the
repository file layout. See [GitHub workspace storage v1](github-workspace-storage-v1.md)
for the current Experience-specific contract and authorization boundary.
