# 导出表单的设计源

`poc-form-redesign.pen` 是导出表单（`poc-export` / 看板「导出表单」）两屏视觉的**设计源**，用 pen.dev 打开。

它不是运行时产物，也不参与构建。真正的实现是：

| 关注点 | 文件 |
|---|---|
| 页面结构与交互 | [`src/report-page.ts`](../src/report-page.ts) |
| 样式 | [`src/report-style.ts`](../src/report-style.ts) |
| 档案数据投影 | [`src/report-contract.ts`](../src/report-contract.ts)（`buildDossier`） |

改设计时先改 `.pen`，再同步到上面三个文件；两边的类名（`rp-*`）与结构应对应。

页面里另有一帧 `§1 空态 · 无上轮计划`：上一轮没有约定计划时第 1 节长什么样（未选 / 已选两种状态）。它不是第二屏，而是同一屏的空态参考，改「本轮无实质进展」那个选项时以它为准。

一份真实表单不需要这里：看板里点「导出表单」，或运行
`node skills/poc-export/scripts/export-form.mjs`。
