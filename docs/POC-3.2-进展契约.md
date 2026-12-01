# POC 3.2 · 按上轮计划反馈的闭环

## 用户流程

只导出「新建项目」「记录进展」。记录进展先列最新一轮承诺的工作（只读），按项反馈；可以添加计划外工作。第二步独立填写一至多条下轮计划，也可明确「暂无下一步」。第三步是默认折叠的 G0/G1/G2/G4 补充，按需选择阶段；它不改变项目阶段，不发起评审。新建只收立项必需信息，第一轮进展选填；也允许只安排首轮计划。HTML 可离线编辑并生成新的可读 HTML 回执，经企业微信人工转发；DSH 从回执读取数据、校验并生成待审差异，不执行其中的代码。

## 台账 3.2（优先级：结构化字段是唯一事实来源）

- `projects/*.yaml` 的 `schema_version` 和 `schemas/enums.yaml` 升为 `"3.2"`。迁移保留所有旧轮次和原有字段；过渡读取仍支持 3.1。3.1 轮次（没有 `lines`、`next_plans`、`submission_id`）沿用既有语义；不从文字猜测历史工作项，也不重写历史。旧 `items` 仍禁止。
- 新轮次保留 `seq`、`date`、`type`、`change`。`seq` 由导入器按已有最大值加一；按 append 顺序（数组末项）确定上轮，允许日期补录，不按日期倒推计划。新轮次同时要求 `submission_id`（UUID，同一回执重放键）、`lines` 和 `next_plans`。结构化轮次禁止同时写 `actual`、`next`、`goal`、`evidence`、`criteria_ids`、`scenario_ids`、`customer`、`completion`、`gate3_1`、`gate3_2` 的轮级镜像，以免数据有两个版本。
- `next_plans[]`：`{id: "plan-<UUID>", goal, owner, deadline}`；`goal`、`owner`、有效日历日期必填，每个计划 ID 在项目内唯一。
- `lines[]`：`{plan_id?, title, status, actual, evidence?, customer?, scenario_ids?, criteria_ids?, completion?, review?}`。`title`、`status`、`actual` 必填。`status`（工作项执行情况）为 `已完成 | 进行中 | 未开始 | 延期 | 取消`，不是 Gate 判定；未做/取消仍可解释原因。`plan_id` 仅可引用直接上一轮的 `next_plans[].id`，一项一次，标题同上轮 `goal`。计划外不带 `plan_id`。上一轮是旧格式且有 `next.goal` 时，视作一项历史兼容计划，ID 为 `legacy-<旧轮次 seq>`（无稳定 seq 时用当前数组位置，1-based）；其余语义相同。上轮 `next_plans: []` 不回落到更早的计划。所有上轮计划必须逐项反馈。可接受计划首录或明确「无实质进展」的空 `lines`（之前没有计划），不可静默把未填的卡变成事实。
- 条目 `evidence[]`（`title`、可选 `link`/`type`）、`customer`（`synced_with`/`feedback`）、`completion`（实报比例）、`scenario_ids` / `criteria_ids` 沿用既有枚举与 ID。`review` 为人工审核后可随轮次入账的可选字段 `{gate3_1?, gate3_2?, recognition?}`，不接受表单传入。后续 Super Agent 判断写单独的 `signals/`，不修改历史。空证据、只有别项的证据、只有任务「已完成」均不能产生验证或客户认可。派生按每条关联 ID 的工作项独立计算，不跨条目借证据或判定、不累计同一份证据、不取“最强的那个”。未审的证据不能升为已证明，缺测量不猜完成度。

## 保存与导入

保存后的表单文件内嵌数据协议独立版本 `format: "poc-report/1"`，`ledger_version: "3.2"`，`intent: "new" | "progress"`，`changes[]`。`new` 提交 `poc_id` 和立项 `identity` / `gate0`；`progress` 提交 `poc_id`、导出时的稳定 `base` 摘要（对整个单项目事实快照；用于拒绝旧表单覆盖）、`round`。`round` 只含事实，无 `seq`，由导入器追加。各阶段补充和基线引用不可伪装成审计字段，白名单剔除/拒绝越权输入，不能清空历史。默认离线准备候选，不写 DSH 缓存、不启动 GitHub 写请求。重复导入同一 `submission_id` 不追加；发现基线变动或编号既有/不存在冲突时需人工核对，不能覆盖。用户审阅后才在独立台账分支走 Draft PR。

## 分工与上线

台账校验器/迁移/推导、插件、异机可逐层在样例验收；新格式的回执不能写入旧台账，先让 3.2 校验器就绪，再启用接收。另一台电脑的 Super Agent 保留只写 `signals/` 的权限，试运行应比对当前 Policy/Prompts revision、有真实新旧样例、无事实写入；真实机核验不能用本地文件替代。真实台账可重导，但本次不自动删除/重置真实数据。
