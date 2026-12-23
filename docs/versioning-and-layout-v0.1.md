# V0.1 版本、草稿与布局规则

> Legacy prototype / design reference. For the current workspace editor, see the root README and docs/github-workspace-storage-v1.md. Planned API/MCP behavior in this document is not a current product feature.

## 1. 三层分离

Astermio 星图 V0.1 必须严格区分三类数据：

### 1.1 规范模型（Canonical Model）

回答：**系统是什么？**

包括 Unit、Type、Containment、Relationship 以及定义性 Facet / 属性。

### 1.2 视图 / 布局状态（View / Layout State）

回答：**当前怎么看、画在哪里？**

包括：

- `x / y`
- `width / height`
- `collapsed`
- `viewport`
- 其他纯展示状态

### 1.3 动态 / 工作状态（Dynamic / Work State）

回答：**系统现在怎么样、谁正在做什么？**

包括 Runtime、Health、Deployment、Alert、Incident、Issue、PR、Human / AI Work Session 等高频变化。

## 2. 三条硬规则

> **Model answers what the system is.**  
> 模型（Model）决定系统是什么。

> **Layout answers where it is drawn.**  
> 布局（Layout）决定画在哪里。

> **View answers what the user wants to see.**  
> 视图（View）决定当前看什么。

以及：

> **Position is not semantics.**  
> 位置不是语义。

## 3. Canvas 拖动规则

Canvas 上的普通拖动只修改 Layout。

不得因为以下行为隐式改变 Canonical Model：

- 把 Unit 拖进另一个大框；
- 把两个 Unit 拖近；
- 调整 Unit 大小；
- 展开 / 折叠；
- 改变 Zoom / Viewport。

如果要修改 Parent / Containment、Relationship、Type 或定义性属性，必须走显式语义修改操作。

## 4. Parent 与视觉容器

虽然“视觉位置不决定语义”，但为了避免图看起来与模型矛盾，V0.1 约束：

- Child Unit 只能在 Parent 的视觉容器内移动；
- Child 超出可用空间时，Parent 视觉容器自动扩展；
- 移动 Parent 时，Child 作为整体随 Parent 移动；
- Child 的位置优先保存为相对 Parent 的坐标。

## 5. Draft 模型

每个 Workspace 同时只有：

```text
Published Revision N
        │
        ▼
Current Draft
```

Draft 是一个可变工作副本。

人或 AI 可以多次修改 Draft：

```text
Published Revision 18
        │
        ▼
Draft
  change A
  change B
  change C
        │
        ▼
Publish
        │
        ▼
Published Revision 19
```

`change A/B/C` 不分别产生正式 Revision。

## 6. Change Log 与 AI 上下文

Draft 持续记录 Change Log（变更日志），但 **Change Log 不属于 AI 每次读取 Draft 时的默认负载**。

默认读取：

```text
Workspace
Current Draft（最新完整状态）
```

按需读取：

```text
Draft Change Log
Published ↔ Draft Diff
Revision A ↔ Revision B Diff
```

这样既保留可追溯性，也避免历史变更持续占用 AI 上下文。

## 7. Publish 规则

V0.1 不做复杂审批流。

Publish 的唯一硬要求：**必须来自用户明确指令。**

允许：

- 用户在 Web 点击“发布”；
- 用户在 ChatGPT / 其他 AI 中明确说“发布当前草稿”，AI 再调用 MCP / Tool 执行 Publish。

不允许：

- AI 根据自己的判断自动发布；
- Adapter / Automation 在没有用户明确授权的情况下发布定义性模型。

## 8. Revision

Published Revision 是不可静默覆盖的正式系统版本。

至少应保留：

```yaml
revision_id:
parent_revision:
actor:
timestamp:
source:
rationale:
change_set:
```

支持比较：

- Published Revision A ↔ Published Revision B；
- Published Revision ↔ Current Draft。

## 9. Default / Personal Layout

每个可查看的 Model Target（模型目标）可以拥有：

```text
Model Target
├── Default Layout
└── Personal Layout(s)
```

### 默认布局（Default Layout）

- Active Draft 的初版 Default Working Layout（默认工作布局）可以由 AI 生成；
- 人和 AI 都可以修改；
- 只有显式“保存为默认布局”才更新 Default Layout。

### 个人布局（Personal Layout）

- 普通用户拖动优先修改 Personal Layout；
- 可以一键恢复为同一 Model Target 的 Default Layout；
- 不影响 Canonical Model。

## 10. Draft Working Layout 与 Revision Layout

Layout 必须显式绑定一个 Model Target：

```text
Layout Target
├── Active Draft
└── Published Revision
```

### Draft Working Layout（草稿工作布局）

Active Draft 必须允许持久化 Working Layout，否则新增 Unit 在 Publish 前无法完成位置调整和 Review。Draft Working Layout 与当前 Draft 一起变化，但仍与 Canonical Model 分离；拖动只改 Layout，不改 Parent / Relationship / Type。

### Publish 时固化布局

Publish 形成新 Revision 时，将当前 Draft 的 Default / Personal Working Layout 固化为新 Revision 的对应 Layout 起点。这个动作属于 Draft → Revision 的同一次发布生命周期。

### 不做跨 Published Revision 自动迁移

V0.1 仍不实现两个 Published Revision 之间的自动 Layout Migration（布局迁移）：

```text
Revision 18 / Layout 18
Revision 19 / Layout 19
```

系统不要求在 Revision 19 生成后，再智能推断如何把 Revision 18 的布局迁移过去。新 Revision 的布局来自发布前已经与 Draft 对齐的 Working Layout，从而保持行为明确、可预测。

## 11. Dynamic / Work State

以下变化不产生 Definition Revision：

- CPU / 延迟 / 错误率变化；
- Running → Degraded → Running；
- Alert / Incident；
- 部署状态；
- 开发进度；
- Issue / PR 状态；
- AI 开始或结束 Work Session。

使用 Event（事件）、Snapshot（快照）、Timeline（时间线）保存历史。


### Experience 布局交互

首次显示 Frame 时固化自动计算的坐标。删除展示 Frame 时，保留其余 Frame 的坐标；存续的子框传递被移除父框的相对偏移量，保持绝对位置。Experience 工作台默认锁定布局和语义编辑，两个开关独立；View 管理独立于两个开关。Undo / Redo 与 Save 均为 Workspace 范围，历史记录包含操作视图和导航上下文；Save 成功后清空 Undo / Redo，失败则保留本地草稿和历史。Import 仅替换本地工作副本，必须显式 Save 才提交服务端。Reload 重新加载服务端最新版本，明确确认后丢弃本地草稿并清空历史。服务端以单个条件写入提交 Workspace 的 Model 与 Layout，旧版本保存失败，不静默覆盖。

