# Astermio 星图 V0.1 领域模型

> Legacy prototype / design reference. For the current workspace editor, see the root README and docs/github-workspace-storage-v1.md. Planned API/MCP behavior in this document is not a current product feature.

## 1. 规范系统图谱（Canonical System Graph）

Astermio 的核心不是图片，而是一张结构化、机器可读、可版本化的规范系统图谱（Canonical System Graph）。

其基础抽象为：

**Workspace + Unit + Type + Containment + Relationship + Facet + View + Layout + Draft + Revision + Dynamic / Work State**

## 2. 工作区（Workspace）

Workspace 是 V0.1 的顶层隔离边界。

规则：

- 支持多个 Workspace；
- Workspace 之间不建立跨域 Relationship；
- 每个 Workspace 有且只有一个 Root Unit（根单元）；
- 每个 Workspace 独立拥有 Published Revision、Draft、Layout 与动态状态。

## 3. 单元（Unit）

Unit 是 Astermio 中最小的统一系统对象。大框和小框不是两套数据结构。

系统、项目、应用、服务、组件、Agent、Workflow、Runtime、Datastore、External System 等都可以是 Unit。

V0.1 的 Unit 至少需要：

```yaml
id: example-app.gateway
name: Example Gateway
type: service
parent: example-app
```

要求：

- `id` 必须稳定；
- `id` 用于关联 Relationship、Layout、Runtime State、Work State 和外部事实源；
- 展示名称（name）可以修改，但不应轻易改变稳定 ID。

当前 Experience 的 Unit 可包含 `properties`（结构化文本属性）与可选的 `notes`（Markdown 正文）。同一 Unit 可以在一个 View 中具有多个同等地位的展示 Frame，共享同一份属性与 Notes；不复制语义数据。每个可见实例均参与同一 Unit 的 Relationship 展示；两端存在多个实例时优先在共同容器中配对，避免生成无意义的全组合连线。每条展示连线可拥有独立布局，语义 Relationship 仍只有一条。Duplicate 和 Remove from View 仅修改 Layout，Delete Unit 才删除语义对象及全部展示。移除 Unit 展示 Frame 时，嵌套于该实例的展示子树一并隐藏，不自动提升到画布上；其他独立实例仍保留。删除虚拟 Frame 则保留其内部 Unit 的画布绝对位置。

## 4. 类型（Type）

Type 回答：**这个 Unit 是什么？**

建议的 V0.1 核心内置类型：

- `system`
- `project`
- `application`
- `service`
- `component`
- `agent`
- `workflow`
- `runtime`
- `datastore`
- `external-system`

核心原则：

> **Type is semantics. Shape is presentation.**  
> 类型（Type）属于语义；图形（Shape）属于展示。

Canonical Model 不保存“六边形 / 圆柱”这种 UI 决策。Web 根据 Type 映射视觉形态。

Workspace 可以扩展自定义 Type。当前 Experience 中，Type 定义包含属性字段及可选 `defaultColor`（十六进制 RGB）。创建 Unit 时记录这一初始展示默认值；已有 Unit 不随 Type 默认色变化而自动重着色。实际 Frame 色彩由独立 Layout 覆盖。用户界面统一称 Type，Schema 仅指技术结构定义。当前 Experience 格式以名称作为类型键：重命名在单个模型变更中同步 Type 定义、所有 Unit 的 type 以及 View 的 types 筛选；关系类型重命名同步 Relation 的 type 和 View 的 relations、hierarchy。禁止与同类别已有类型键冲突，保留对象 ID、属性和布局，不改变存储格式。

## 5. 包含关系（Containment）

Containment 回答：**这个 Unit 属于谁 / 在谁里面？**

V0.1 使用单父级（Single Parent）层级：

```text
Root Unit
└── Project
    └── Service
        └── Component
```

规则：

- 除 Root Unit 外，每个 Unit 有一个 Parent；
- Parent 必须位于同一 Workspace；
- 不允许循环包含；
- Containment 是语义模型的一部分；
- 改变 Parent 属于定义性变更（Definition Change），必须进入 Draft。

## 6. 关系（Relationship）

Relationship 回答：**两个 Unit 之间是什么关系？**

与 Containment 分开建模。

建议核心关系类型：

- `depends_on`
- `calls`
- `reads`
- `writes`
- `publishes`
- `subscribes`
- `authenticates_with`
- `delegates_to`
- `deployed_on`
- `observed_by`

Relationship 也应有稳定 ID，方便未来增加说明、来源、状态、证据和版本追踪。

示例：

```yaml
id: rel.example-app-gateway.example-platform-identity
from: example-app.gateway
to: example-platform.identity
type: depends_on
```

V0.1 不允许 Relationship 跨 Workspace。当前 Experience 要求有向关系三元组 `(from, to, type)` 唯一；反向关系及不同类型均允许。

## 7. 侧面（Facet）

Unit 不设置一个包打天下的 `status`，而是通过可扩展的 Facet 描述不同侧面。

一个 Unit 可以同时：

```text
Development: Implemented
Runtime: Running
Health: Warning
Work: AI 正在修 Issue #42
```

建议第一批 Facet：

- `architecture`：架构定位、稳定性、当前 / 规划等；
- `development`：开发状态、进度、Issue / PR；
- `runtime`：运行状态；
- `health`：健康 / 风险；
- `deployment`：环境、版本、Release；
- `work`：Human / AI Work Session 与当前工作。

后续可以扩展 Security、Cost、Ownership、SLA、Documentation、Test Coverage、Incident、Observability 等。

Facet Type 采用“核心内置 + Workspace 自定义扩展”。

Machine-readable Schema（机器可读模式）中的 Facet 必须显式标记 `state_class`，取值为 `definition`、`runtime` 或 `work`，以落实 Definition / Runtime / Work（三类数据）边界。只有 `definition` Facet 进入 Draft / Revision；动态的运行事实与工作事实分别进入 Runtime State / Work State。

## 8. 视图（View）

View 回答：**当前想看系统的哪一面？**

例如：

- Overview View（总览视图）
- Architecture View（架构视图）
- Development View（开发视图）
- Runtime View（运行视图）
- Operations View（运维视图）
- Collaboration View（协作视图）

V0.1 的多个 View 共享同一套结构 Layout，只切换显示哪些 Facet / 状态信息。

当前 Experience 的 View 可设置 `showRelationLabels`，默认为 true；隐藏关系名称不会隐藏线或撤销关系。虚拟 Frame 背景位于同级 Unit 展示框下方，Frame 的显示层级不属于 Unit 语义。虚拟 Frame 的名称、背景和归属属于 Layout；框的展示归属通过画布操作调整，不作为 Unit 的第二种 Parent 字段暴露。

## 9. 布局（Layout）

Layout 回答：**Unit 画在哪里？**

Layout 与 Canonical Model 完全分离。

典型字段：

```yaml
unit_id: example-app.gateway
position:
  x: 680
  y: 320
size:
  width: 220
  height: 100
collapsed: false
```

子 Unit 坐标优先采用相对 Parent 的坐标。

Layout 必须显式绑定一个 Model Target（模型目标）：当前 Active Draft（活动草稿）或某个 Published Revision（已发布修订版本）。Active Draft 使用 Working Layout（工作布局）支持新增 Unit、拖动和发布前 Review（评审）；Published Revision 使用正式 Layout。Layout Target 不改变 Parent、Type、Containment 或 Relationship 等语义。

## 10. 草稿（Draft）与修订版本（Revision）

每个 Workspace：

- 一个当前已发布修订版本（Published Revision）；
- 一个活动草稿（Draft）。

Draft 是可持续修改的工作副本。修改不会每次立即产生新的 Published Revision。

用户明确 Publish 后，Draft 一次性形成新的 Published Revision。

Active Draft 同时可以拥有 Default / Personal Working Layout（默认 / 个人工作布局）。Publish 时，当前 Draft 的工作布局与语义模型一起固化为新 Revision 的布局起点；这属于同一次 Publish 生命周期，不等同于在两个已发布 Revision 之间执行自动 Layout Migration（布局迁移）。

## 11. 三类状态数据

### 11.1 定义性数据（Definition）

回答“系统是什么”。进入 Draft / Revision。

### 11.2 运行性数据（Runtime State）

回答“系统现在运行得怎么样”。进入 Current State / Event / Snapshot / Timeline。

### 11.3 工作性数据（Work State）

回答“现在谁在对它做什么”。进入 Current State / Event / Timeline。

## 12. V0.1 不变量（Invariants）

以下规则应直接进入领域校验：

1. Workspace 之间不允许建立 Relationship；
2. 每个 Workspace 必须且只能有一个 Root Unit；
3. 除 Root Unit 外，每个 Unit 必须有且只有一个 Parent；
4. Containment 不允许循环；
5. Position / Size / Collapsed 等 Layout 字段不得改变 Parent、Type 或 Relationship；
6. 拖动 Child Unit 不允许脱离 Parent 的视觉容器；必要时 Parent 自动扩展；
7. Type 是语义，Shape 是 View；
8. 每个 Workspace 只有一个活动 Draft；
9. Publish 必须显式发生；
10. Runtime State / Work State 变化不得制造 Definition Revision；
11. Layout 必须显式绑定 Active Draft 或 Published Revision；Draft Working Layout 只能绑定当前 Draft，Published Layout 必须绑定具体 Revision；
12. V0.1 不在两个 Published Revision 之间自动迁移 Layout。

