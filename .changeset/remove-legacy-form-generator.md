---
"@skillre/dsh-plugin-work-dashboard": patch
---

移除已废弃的旧表单生成器，导出链路只剩一条。

包里长期并存两套生成器：现役的 `src/report-form.ts`（一项目一文件、写入 3.2 契约）和 `src/form.ts`（3625 行的旧版 v3 生成器）。旧版只被它自己的测试引用，却仍在 `lib/` 里发布、在 `tsconfig` 里排除、在文档里被当作「导出表单在哪」的答案。改导出相关代码时走错文件是迟早的事，所以整条移除：

- 删除 `src/form.ts`、`tests/form.spec.ts` 及其构建产物 `lib/form.js` / `lib/form.d.ts`（含 45 项测试）。
- `tsconfig.json` / `tsconfig.client.json` 不再为它保留 include / exclude 条目。
- 导出 RPC 上那个从未生效的 `intent` 参数一并收掉：`src/index.ts` 的实现签名是 `exportForm(mode, pocIds)`，第三参数在 Host 侧一直被丢弃，客户端靠把 `new` 映射成 `mode: 'blank'` 才没出错。现在 `mode` 是唯一契约，`supplement` 这个从未有调用方的意图值也从 `FormIntentKind` 移除。
- 线路仍**容忍**旧的 `intent` 字段（已加载的浏览器标签页还在发它），但不再读取；新增一条测试锁住这个兼容行为。

验证：`npm run typecheck` 双配置通过；`vitest run` 19 个文件 293 项通过（原 338 项减去旧生成器的 45 项）；`scripts/export-check.mjs` 对真实台账仍产出 3 个自包含文件；`publint` 两条告警与改动前一致，非本次引入。
