# 工作看板的设计源

本目录有两份 pen.dev 设计源，都不是运行时产物，也不参与构建。

## 控制台改版设计源

`poc-console-vibrancy.pen` 是「工作看板 · POC 运营」模块改版的设计源，用 pen.dev 打开，页面为 `POC 运营 · macOS 毛玻璃`，共四帧：

| 帧 | 内容 |
|---|---|
| `工作台 · 组合视图展开` | 1440px 宽的工作台：应用工具栏、标题区、筛选条、KPI、六图组合视图、三行项目卡片、预算 + 阻塞右栏、状态栏 |
| `工作台 · 笔记尺寸（组合视图折叠）` | 同一工作台在较矮/较窄窗口下的默认形态：组合视图收成摘要条，项目列表进入首屏 |
| `项目详情 · 人保财险网络处负载均衡` | 项目 banner、Gate 0 六卡、成功指标 / 验证场景 / 下一步、右侧基本信息 / 进展流 / 风险 |
| `导出表单弹层` | 工作台上叠加毛玻璃遮罩与导出弹窗：意图选择、阶段筛选、项目勾选、底部操作 |

它对应的是现有控制台的实现层，不是另起一套页面：

| 关注点 | 文件 |
|---|---|
| 材质与页面框架 | [`src/client/css/base.ts`](../src/client/css/base.ts) |
| 组合视图与项目列表 | [`src/client/css/overview.ts`](../src/client/css/overview.ts)、[`src/client/overview.tsx`](../src/client/overview.tsx) |
| 详情页 | [`src/client/css/detail.ts`](../src/client/css/detail.ts)、[`src/client/detail.tsx`](../src/client/detail.tsx) |
| 风险 / 时间线 | [`src/client/css/insights.ts`](../src/client/css/insights.ts) |

## 导出表单设计源

`poc-form-redesign.pen` 是导出表单（`poc-export` / 看板「导出表单」）两屏视觉的设计源。真正的实现是：

| 关注点 | 文件 |
|---|---|
| 页面结构与交互 | [`src/report-page.ts`](../src/report-page.ts) |
| 样式 | [`src/report-style.ts`](../src/report-style.ts) |
| 档案数据投影 | [`src/report-contract.ts`](../src/report-contract.ts)（`buildDossier`） |

改设计时先改 `.pen`，再同步到上面三个文件；两边的类名（`rp-*`）与结构应对应。

页面里另有一帧 `§1 空态 · 无上轮计划`：上一轮没有约定计划时第 1 节长什么样（未选 / 已选两种状态）。它不是第二屏，而是同一屏的空态参考，改「本轮无实质进展」那个选项时以它为准。

一份真实表单不需要这里：看板里点「导出表单」，或运行
`node skills/poc-export/scripts/export-form.mjs`。
