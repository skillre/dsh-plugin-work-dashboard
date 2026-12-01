#!/usr/bin/env node
// End-to-end verification against the independent 3.2 ledger implementation.
// Use only synthetic project files; this never stages a real ledger change.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { cpSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { tmpdir } from 'node:os'
import { fileURLToPath } from 'node:url'
import YAML from 'yaml'
import { buildReportHtml } from '../lib/report-form.js'
import { LEDGER_VERSION, previousPlans, projectBase, REPORT_FORMAT } from '../lib/report-contract.js'

const source = process.argv[2]
if (!source) throw new Error('Usage: node scripts/verify-report-pipeline.mjs <workbranch 3.2 checkout>')
const root = mkdtempSync(join(tmpdir(), 'poc-v32-proof-'))
const ledger = join(root, 'ledger')
mkdirSync(join(ledger, 'projects'), { recursive: true })
mkdirSync(join(ledger, 'signals'))
mkdirSync(join(ledger, 'node_modules'))
for (const key of ['schemas', 'config', 'tools']) cpSync(join(resolve(source), key), join(ledger, key), { recursive: true })
cpSync(fileURLToPath(new URL('../node_modules/yaml', import.meta.url)), join(ledger, 'node_modules/yaml'), { recursive: true, dereference: true })
const run = (args) => execFileSync(process.execPath, args, { cwd: ledger, encoding: 'utf8', timeout: 20_000 })
const prepare = fileURLToPath(new URL('../skills/poc-submit/prepare-return.mjs', import.meta.url))
const file = join(ledger, 'projects/POC-900.yaml')
const format = { format: REPORT_FORMAT, ledger_version: LEDGER_VERSION }
const planId = (n) => `plan-50000000-0000-4000-8000-00000000000${n}`
const previous = [{ id: planId(1), goal: '完成弱网重连测试', owner: '项目组·甲', deadline: '2026-12-10' },
  { id: planId(2), goal: '提交培训材料', owner: '项目组·乙', deadline: '2026-12-14' }]
const next = [{ id: planId(3), goal: '补测 5% 丢包条件', owner: '项目组·甲', deadline: '2026-12-18' }]

function feed(name, payload) {
  const path = join(root, name + '.html')
  const json = JSON.stringify(payload).replace(/</g, '\\u003c')
  writeFileSync(path, `<!doctype html><html><body><script type="application/json" id="poc-return-data">${json}</script></body></html>`)
  return () => JSON.parse(run([prepare, '--input', path, '--ledger', ledger]))[0]
}
function validate() {
  process.stdout.write(run(['tools/derive.mjs', '--write']))
  process.stdout.write(run(['tools/validate.mjs']))
  process.stdout.write(run(['tools/derive.mjs', '--check']))
}
const readProject = () => YAML.parse(readFileSync(file, 'utf8'))
const newReceipt = feed('new-receipt', { ...format, intent: 'new', changes: [{ poc_id: 'POC-900',
  identity: { name: '离线接入验证（演示）', company: '示例客户', owner: '项目组·甲', tech_owner: '示例客户·技术负责人' },
  gate0: { why_customer: '弱网环境影响连续使用', why_us: '明确方案适用范围', decision_chain: '技术测试后由业务团队评审', post_poc_decision: '决定是否扩大试点' },
  round: { date: '2026-12-01', change: '目标调整', type: 'Checkpoint', submission_id: '50000000-0000-4000-8000-000000000000', lines: [], next_plans: previous },
}] })
const created = newReceipt()
assert.equal(created.action, 'create')
writeFileSync(file, created.yaml)
const seed = readProject()
seed.plan.scenarios = [{ id: 'scn-01', name: '弱网接入' }]
seed.plan.criteria = [{ id: 'cri-01', name: '重连成功率' }]
writeFileSync(file, YAML.stringify(seed))
validate()
const baseline = readProject()
assert.deepEqual(previousPlans(baseline), previous)
writeFileSync(join(root, '记录进展-演示.html'), buildReportHtml('progress', [baseline], new Date('2026-12-12T02:00:00Z')))
writeFileSync(join(root, '新建项目-演示.html'), buildReportHtml('new', [], new Date('2026-12-12T02:00:00Z')))
const report = feed('progress-receipt', { ...format, intent: 'progress', changes: [{ poc_id: 'POC-900', base: projectBase(baseline),
  stage_notes: [{ stage: 'G2', text: '客户提出补测 5% 丢包条件，尚未复核。' }],
  round: { date: '2026-12-02', change: '证据补充', type: '客户阶段同步', submission_id: '60000000-0000-4000-8000-000000000000', next_plans: next,
    lines: [
      { plan_id: planId(1), title: previous[0].goal, status: '已完成', actual: '已完成基准环境的重连测试', evidence: [{ title: '基准报告' }], scenario_ids: ['scn-01'], criteria_ids: ['cri-01'], completion: '100%' },
      { plan_id: planId(2), title: previous[1].goal, status: '延期', actual: '材料等待截图复核' },
      { title: '新增现场答疑', status: '已完成', actual: '解释了网络重试行为' },
    ],
  },
}] })
const appended = report()
assert.equal(appended.action, 'append')
assert.equal(appended.seq, 2)
writeFileSync(file, appended.yaml)
validate()
assert.equal(report().action, 'unchanged')
const second = readProject()
assert.deepEqual(second.progress[0], baseline.progress[0])
assert.deepEqual(previousPlans(second), next)
assert.equal(second.plan.criteria[0].status, '未验证', 'unreviewed evidence cannot mark a criterion complete')
assert.notEqual(second.plan.scenarios[0].status, '已证明')
const inputs = JSON.parse(run(['tools/signals.mjs', '--inputs', '--project', 'POC-900']))
writeFileSync(join(ledger, 'signals/POC-900.yaml'), YAML.stringify({ schema_version: '2.0', poc_id: 'POC-900', ...inputs,
  generated_by: 'fixture-only', generated_at: '2026-12-12T12:00:00+08:00',
  health: { level: 'warn', reasons: ['本轮 1 项延期，基准报告尚待人审'], next_action: { text: next[0].goal, owner: next[0].owner, due: next[0].deadline } },
}))
process.stdout.write(run(['tools/signals.mjs', '--check']))
writeFileSync(join(ledger, 'expected-audit.json'), run(['tools/audit-input.mjs']))
process.stdout.write(run(['tools/audit-input.mjs', '--verify', 'expected-audit.json']))
console.log(`Synthetic fixture and preview files: ${root}`)
