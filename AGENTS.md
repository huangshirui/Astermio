# Astermio contributor instructions

Astermio is an independent visual workspace for structured thinking. These instructions apply to contributors changing the application; agents managing user workspaces should use [the workspace skill](skills/astermio/SKILL.md).

## Open-source and public-repository safety model（开源与公开仓库安全模型）

这是一个 **公开开源仓库（Public Open-source Repository）**。将每个被追踪的文件、Commit（提交）、Branch（分支）、Pull Request（拉取请求）、Issue（议题）、Review Comment（评审评论）、CI Log / Artifact（持续集成日志 / 产物）、Screenshot（截图）、Fixture（测试夹具）、生成示例和文档片段，都视为可能被公开、永久索引并长期保留。

本仓库只用于**明确适合公开且有必要公开的源代码、技术契约、示例及文档**。默认不公开内部项目关系、实际部署信息、内部决策与迭代计划、未发布的验收记录、私人 AI 工作上下文；这些内容必须留在授权的私有项目空间或部署环境。README 仅介绍产品、公开能力、使用方式及贡献入口。禁止将内部文档简单转移到公开仓库的其他目录。提交前同时审查代码、配置、示例、提交消息和 PR 描述，不仅检查凭据，还应检查公开必要性。

### Never publish private or sensitive data（禁止发布私人或敏感数据）

不得 Commit（提交）、粘贴、生成、快照、记录日志、作为测试数据或以其他形式暴露：

- 真实用户的对话、Prompt（提示词）、记忆、邮件、联系人、日历、任务、文件、照片、音频、精确位置、身份标识，以及健康、金融、家庭等私人数据；
- Production / Staging（生产 / 预发布）数据集、导出、数据库 Dump、真实 Request / Response Capture（请求 / 响应抓包）、Analytics Sample（分析样本）、Trace（链路）或 Log（日志）；
- 任何 Secret / Credential（密钥 / 凭据）：API Key、OAuth Client Secret、Access / Refresh Token、JWT、Cookie、Session、Private Key、Webhook Secret、Password、Recovery Code、Signed URL 等；
- 非公开的线上基础设施信息：Provider Account / Resource ID、Origin IP、Private Hostname / Route、Tunnel / Access Identifier、数据库连接串、部署专用拓扑、内部服务元数据、私有仓库 / 文档链接等；
- 通过 Connector（连接器）、MCP / Tool（模型上下文协议 / 工具）或个人系统读取到的非公开内容，除非该内容明确应当公开且确有必要进入仓库。

示例和测试只能使用 **Synthetic Data（合成数据）**。使用 `example.com`、虚构主体和明显的假 ID。不得把真实私人数据“匿名化”后再提交；匿名化并不等于适合公开。

Runtime Secret（运行时密钥）和线上配置必须通过 GitHub / Cloudflare 等平台的 Secret / Environment / Binding（密钥 / 环境 / 绑定）机制注入，不得进入 Git 历史。被追踪的配置文件只能包含可公开的便携配置或安全占位符。

如发现敏感信息已经进入仓库：立即停止传播；必要时先吊销 / 轮换凭据；默认 Git 历史仍长期存在，直到明确完成历史清理；同时检查 CI 日志、Artifact（产物）、PR / Issue 文本和外部缓存是否存在二次泄露。

## Licensing and third-party material（许可与第三方材料）

- 本仓库采用 **GNU Affero General Public License v3.0 or later（GNU Affero 通用公共许可证第 3 版或更高版本）**，SPDX 标识为 `AGPL-3.0-or-later`，除非某文件明确声明其他兼容许可。
- 未经项目所有者明确同意，不得改变许可策略或引入与当前许可不兼容的第三方代码、Schema（模式）、Prompt、图片、字体、图标、文档或其他资产。
- 复制第三方代码或较大段文字前，必须核验 License / Attribution（许可 / 署名）要求。**Publicly accessible does not mean reusable（公开可访问不等于可自由复用）**。
- 不要将未知来源、生成来源不明或许可不清楚的资产直接提交到仓库。

## Current implementation and contracts

- Read README, FEATURE_BASELINE, docs/github-workspace-storage-v1.md and relevant tests before changing behavior.
- Current editor: apps/experience/worker.mjs, frame-domain.mjs, frame-runtime.mjs, workspace-validation.mjs and GitHub storage modules. Model format 3, GitHub storage format 1.
- The older apps/web, apps/api, packages/domain and schemas/v0.1 describe the legacy prototype; keep its tests and storage compatibility unless a separately reviewed migration removes it. Do not apply its single-root or single-layout rules to the current editor.
- Keep model, View and Layout separate. Units may have null or a single parentId; prevent parent cycles. Relations are typed directed edges, not composition. A Unit can have multiple visual frames.
- Preserve stable IDs, Notes Markdown, existing properties, unknown metadata, user-edited layouts and isolated workspaces. Changes to visual arrangement must not silently mutate semantic data.
- Cloud Save uses optimistic concurrency and an atomic snapshot; GitHub Save uses expected branch HEAD and atomic commits. Drafts stay local until explicit Save. Do not force-push or silently discard drafts.
- Use the shared snapshot validator; update the public contract and tests together if the format changes.
- Keep public examples synthetic, product-neutral and free of real deployment details. Storage identifiers retained for compatibility must not become product-facing labels.
- Validate changes with npm run check, npm run test:workspace-skill, schema checks, and npm audit. Report any checks not run. Do not treat planned functionality as implemented.
- Keep production deployment and any irreversible migration subject to explicit authorization.
