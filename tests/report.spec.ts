import { describe, expect, it } from 'vitest'
import { JSDOM } from 'jsdom'
import YAML from 'yaml'
import { buildReportHtml, reportArchiveName, reportFileNames } from '../src/report-form.js'
import { buildDossier, previousPlans, projectBase, readReport } from '../src/report-contract.js'
import { prepareReport } from '../src/report-import.js'
import { scanGaps } from '../src/gap.js'
import type { PocRecord } from '../src/types.js'

const now = new Date('2026-12-01T18:00:00Z')
const poc = 'POC-900'
const seedId = 'plan-abcd1234-0000-4000-8000-000000000001'
const followUpId = 'plan-abcd1234-0000-4000-8000-000000000002'
const seed: PocRecord = {
  schema_version: '3.2', poc_id: poc, name: '测试项目', stage: 'G2-方案验证', status: '进行中',
  org: { company: '示例客户' }, owner: '示例负责人', gate0: { why_us: '原值' },
  plan: { scenarios: [{ id: 'scn-01', name: '只验证一项' }] }, outcome: {},
  progress: [
    { seq: 7, date: '2026-11-28', type: 'Checkpoint', change: '目标调整', next: { goal: '不要复活的旧计划' } },
    { seq: 9, date: '2026-11-20', type: 'Checkpoint', change: '目标调整', submission_id: '9ced0010-581f-4d23-9fe6-ff8111223344',
      lines: [], next_plans: [{ id: seedId, goal: '验证上轮计划', owner: '甲', deadline: '2026-12-10' }] },
  ],
}
const newIdentity = { name: '示例', company: '示例客户', owner: '负责人甲', tech_owner: '客户乙' }
const gate0 = { why_customer: '客户当前存在问题', why_us: '验证能力', decision_chain: '技术与业务评审', post_poc_decision: '确认下一阶段' }
const round = {
  submission_id: '9ced0010-581f-4d23-9fe6-ff8111223355', date: '2026-12-02', type: 'Checkpoint', change: '证据补充',
  lines: [{ plan_id: seedId, title: '验证上轮计划', status: '已完成', actual: '测试项已记录', evidence: [{ title: '报告' }] }],
  next_plans: [{ id: followUpId, goal: '下次逐项对照的计划', owner: '乙', deadline: '2026-12-15' }],
}
const make = (entry = round, project = seed) => ({ format: 'poc-report/1', ledger_version: '3.2', intent: 'progress', changes: [{
  poc_id: poc, base: projectBase(project), round: entry,
}] })
const loaded = (project = seed) => new Map([[poc, '# 同事的注释\n' + YAML.stringify(project)]])
const decode = (value: unknown) => readReport(JSON.stringify(value))

function boot(html: string) {
  const errors: string[] = []
  const blobs: Blob[] = []
  const downloads: Array<{ name: string; href: string }> = []
  const dom = new JSDOM(html, {
    runScripts: 'dangerously', url: 'https://form.test/poc.html',
    beforeParse(win) {
      const window = win as Window & typeof globalThis
      win.addEventListener('error', (e) => errors.push(e.message))
      window.Blob = Blob
      window.URL.createObjectURL = (blob: Blob) => { blobs.push(blob); return 'blob:https://form.test/receipt' }
      window.URL.revokeObjectURL = () => {}
      window.HTMLAnchorElement.prototype.click = function () { downloads.push({ name: this.download, href: this.href }) }
      win.scrollTo = () => {}
    },
  })
  const { window: win } = dom
  const doc = win.document
  function node<T extends HTMLElement = HTMLElement>(selector: string, root: ParentNode = doc): T {
    const el = root.querySelector<T>(selector)
    if (!el) throw new Error(`控件不存在：${selector}`)
    return el
  }
  function fill(selector: string, value: string, root: ParentNode = doc) {
    const el = node<HTMLInputElement>(selector, root)
    el.value = value
    el.dispatchEvent(new win.Event('input', { bubbles: true }))
    el.dispatchEvent(new win.Event('change', { bubbles: true }))
  }
  return { doc, node, fill, blobs, downloads, errors, close: () => win.close() }
}

function scriptInput(html: string): Record<string, unknown> {
  const dom = new JSDOM(html)
  try { return JSON.parse(dom.window.document.getElementById('poc-report-input')!.textContent!) }
  finally { dom.window.close() }
}

describe('POC 3.2 append and read contract', () => {
  it('reads only the latest appended plan; an empty next list is authoritative', () => {
    expect(previousPlans(seed).map((p) => p.id)).toEqual([seedId])
    expect(previousPlans({ ...seed, progress: [...seed.progress!, { next_plans: [] }] })).toEqual([])
    expect(previousPlans({ progress: [seed.progress![0]!] })[0]?.id).toBe('legacy-7')
  })

  it('preserves YAML comments and existing fields, appends exactly once, and echoes next plans', () => {
    const input = decode(make())
    const first = prepareReport(input, loaded())[0]!
    expect(first.action).toBe('append')
    expect(first.seq).toBe(10)
    expect(first.yaml).toContain('# 同事的注释')
    const result = YAML.parse(first.yaml!)
    expect(result.progress.slice(0, 2)).toEqual(seed.progress)
    expect(result.gate0).toEqual(seed.gate0)
    expect(result.progress.at(-1)).not.toHaveProperty('actual')
    expect(result.progress.at(-1).lines[0]).not.toHaveProperty('review')
    expect(prepareReport(input, new Map([[poc, first.yaml!]]))).toEqual([{ pocId: poc, action: 'unchanged', seq: 10 }])
    expect(() => prepareReport(decode(make({ ...round, date: '2026-12-03' })), new Map([[poc, first.yaml!]]))).toThrow(/编号已入账.*内容不同/)
    const next = scriptInput(buildReportHtml('progress', [result], now))
    expect(next).toMatchObject({ today: '2026-12-02', projects: [{ round_count: 3, previous_plans: round.next_plans }] })
  })

  it('rejects wrong/stale/missing facts and foreign plans', () => {
    expect(() => prepareReport(decode(make()), loaded({ ...seed, name: '期间有改动' }))).toThrow(/重新导出/)
    expect(() => prepareReport(decode(make()), new Map())).toThrow(/不存在/)
    expect(() => prepareReport(decode(make({ ...round, lines: [] })), loaded())).toThrow(/逐项/)
    expect(() => prepareReport(decode(make({ ...round, lines: [{ ...round.lines[0]!, title: '错误标题' }] })), loaded())).toThrow(/不匹配/)
    expect(() => decode({ ...make(), changes: [{ ...make().changes[0], poc_id: '../x' }] })).toThrow(/poc_id/)
    expect(() => decode(make({ ...round, date: '2026-02-31' }))).toThrow(/date/)
    expect(() => decode(make({ ...round, lines: [{ ...round.lines[0]!, review: { gate3_1: '可证明' } } as typeof round.lines[number]] }))).toThrow(/Unrecognized/)
    expect(() => readReport(buildReportHtml('progress', [seed], now))).toThrow(/原始空白表单/)
  })

  it('refuses progress export and import for an ended project', () => {
    for (const ended of [{ ...seed, stage: 'closed' }, { ...seed, status: '已取消' }]) {
      expect(() => buildReportHtml('progress', [ended], now)).toThrow(/已结束/)
      expect(() => prepareReport(decode(make(round, ended)), loaded(ended))).toThrow(/已结束/)
    }
  })

  it('allows new registration with no progress and never overwrites an existing id', () => {
    const input = decode({ format: 'poc-report/1', ledger_version: '3.2', intent: 'new', changes: [{ poc_id: poc, identity: newIdentity, gate0 }] })
    expect(YAML.parse(prepareReport(input, new Map())[0]!.yaml!)).toMatchObject({ progress: [], stage: 'G0-立项', status: '未开始', gate0 })
    expect(() => prepareReport(input, loaded())).toThrow(/已存在/)
  })

  it('does not borrow proof from a sibling item or mistake a plan-only round for testing', () => {
    expect(scanGaps({ ...seed, progress: [seed.progress![1]!] }, { now, stallDays: 45 }).map((gap) => gap.rule)).not.toContain('R7-g2-not-ready')
    const decoded = decode(make({ ...round, lines: [...round.lines, { title: '未有证据的另一项', status: '已完成', actual: '实际情况' } as typeof round.lines[number]] }))
    const project = YAML.parse(prepareReport(decoded, loaded())[0]!.yaml!)
    const rules = scanGaps(project, { now, stallDays: 45 }).map((gap) => gap.rule)
    expect(rules).toContain('R8-progress-no-evidence')
    expect(rules).toContain('R9-evidence-no-recognition')
  })
})

describe('one form file per project', () => {
  it('names each file 项目名称_负责人 and keeps duplicates apart', () => {
    const date = new Date('2026-12-02T02:00:00Z')
    const names = reportFileNames('progress', [
      { name: '人保财险SDL安全测试', owner: '苑炳轩', pocId: 'POC-001' },
      { name: '人保财险SDL安全测试', owner: '苑炳轩', pocId: 'POC-002' },
      { name: '含 / 非法:字符 的项目', owner: '', pocId: 'POC-003' },
    ], date)
    expect(names).toEqual([
      '人保财险SDL安全测试_苑炳轩_记录进展_2026-12-02.html',
      '人保财险SDL安全测试_苑炳轩_记录进展_2026-12-02_2.html',
      '含 非法 字符 的项目_未填负责人_记录进展_2026-12-02.html',
    ])
    expect(reportFileNames('new', [], date)).toEqual(['新建项目_2026-12-02.html'])
    for (const name of names) expect(name).not.toMatch(/[\\/:*?"<>|]/)
    // A batch travels as one archive: a single click may start one download.
    expect(reportArchiveName(date)).toBe('记录进展_2026-12-02.zip')
  })

  it('warns instead of merging when a closed project is selected', () => {
    expect(() => buildReportHtml('progress', [{ ...seed, status: '已关闭' }], new Date('2026-12-02T02:00:00Z')))
      .toThrow(/已结束/)
  })
})

describe('real standalone form script ↔ saved form file ↔ import', () => {
  it('saves answers back into the form, then imports them and carries the next plan', async () => {
    const t = boot(buildReportHtml('progress', [seed], now))
    try {
      expect(t.errors).toEqual([])
      // One previous plan is a real work item. The blank plan-external field that
      // section 3 opens with carries no head and no status control, so it is not
      // counted here: `.rp-planhead` marks an actual row.
      expect(t.doc.querySelectorAll('.rp-planhead')).toHaveLength(1)
      expect(t.doc.querySelector('[data-role="line-status"][aria-pressed="true"]')).toBeNull()
      t.fill('[data-role="round"][data-field="type"]', 'Checkpoint')
      t.fill('[data-role="round"][data-field="change"]', '证据补充')
      const card = t.node('.rp-item')
      t.node('[data-value="已完成"]', card).click()
      t.fill('[data-role="line-actual"]', '逐项填报，保留 </script> 和 & 安全文本', card)
      t.node('[data-act="add-line"]').click()
      // The newly added row is the last one with a head; the blank field before it
      // is the section's standing empty slot.
      const heads = t.doc.querySelectorAll('.rp-planhead')
      const extra = heads[heads.length - 1]!.closest('.rp-item') as HTMLElement
      t.fill('[data-role="line-title"]', '计划外培训', extra)
      t.node('[data-value="进行中"]', extra).click()
      t.fill('[data-role="line-actual"]', '范围已沟通', extra)
      t.node('[data-role="plans-choice"][data-value="has"]').click()
      const firstPlan = t.doc.querySelector('[data-role="plan-goal"]')
      if (!firstPlan) t.node('[data-act="add-plan"]').click()
      const goalInput = t.node<HTMLInputElement>('[data-role="plan-goal"]')
      expect(goalInput.maxLength).toBe(500)
      t.fill('[data-role="plan-goal"]', '甲'.repeat(501))
      t.fill('[data-role="plan-owner"]', '责任人')
      t.fill('[data-role="plan-deadline"]', '2026-12-12')
      t.node('[data-act="save"]').click()
      expect(t.blobs).toHaveLength(0)
      expect(t.doc.body.textContent).toContain('目标不能超过 500 字')
      t.fill('[data-role="plan-goal"]', '下次就照这条做')
      t.node('[data-act="save"]').click()
      expect(t.errors).toEqual([])
      expect(t.blobs).toHaveLength(1)
      const saved = await t.blobs[0]!.text()
      const parsed = readReport(saved)
      expect(parsed).toMatchObject({ intent: 'progress', changes: [{ round: { lines: [{ plan_id: seedId, actual: expect.stringContaining('</script>') }, { title: '计划外培训' }] } }] })
      const next = YAML.parse(prepareReport(parsed, loaded())[0]!.yaml!)
      expect(previousPlans(next).map((plan) => plan.goal)).toEqual(['下次就照这条做'])
      // The saved file is the form again: it carries its own answers, so it can
      // be re-opened and corrected, and it still carries the inert report block.
      expect(saved).toContain('id="poc-form-script"')
      const savedDom = new JSDOM(saved)
      try {
        expect(savedDom.window.document.querySelectorAll('#poc-return-data')).toHaveLength(1)
        expect(savedDom.window.document.querySelectorAll('#poc-report-input')).toHaveLength(1)
      } finally { savedDom.window.close() }
      expect(t.downloads[0]!.name).toBe('测试项目_示例负责人_记录进展_2026-12-02.html')
      const reopened = boot(saved)
      try {
        expect(reopened.errors).toEqual([])
        expect(reopened.doc.querySelector('.rp-item')).toBeTruthy()
        expect(reopened.node<HTMLTextAreaElement>('[data-role="line-actual"]').value).toContain('</script>')
        expect(reopened.node<HTMLInputElement>('[data-role="plan-goal"]').value).toBe('下次就照这条做')
      } finally { reopened.close() }
    } finally { t.close() }
  })

  it('adds a plan-external row on demand and reopens with the same count', async () => {
    // Section 3 no longer seeds a blank row: it opens empty, one button adds a
    // row already expanded, and reopening a saved file must restore exactly the
    // saved rows — the old boot placeholder was what made every reopen grow the
    // list by one.
    const t = boot(buildReportHtml('progress', [seed], now))
    try {
      expect(t.doc.querySelectorAll('#rp-extras .rp-item')).toHaveLength(0)
      t.fill('[data-role="round"][data-field="type"]', 'Checkpoint')
      t.fill('[data-role="round"][data-field="change"]', '证据补充')
      const card = t.node('.rp-item')
      t.node('[data-value="已完成"]', card).click()
      t.fill('[data-role="line-actual"]', '实际做到', card)
      t.node('[data-act="add-line"]').click()
      const extras = t.doc.querySelectorAll('#rp-extras .rp-item')
      expect(extras).toHaveLength(1)
      const extra = extras[0] as HTMLElement
      expect(extra.className).toContain('is-open')
      expect(extra.querySelector('[data-role="line-title"]')).toBeTruthy()
      expect(extra.querySelector('[data-role="line-status"]')).toBeTruthy()
      expect(extra.querySelector('[data-role="customer-feedback"]')).toBeTruthy()
      // Evidence is no longer collected by the form.
      expect(extra.querySelector('[data-role="ev-title"]')).toBeNull()
      expect(extra.textContent).not.toContain('证据')
      t.fill('[data-role="line-title"]', '计划外培训', extra)
      t.node('[data-value="进行中"]', extra).click()
      t.fill('[data-role="line-actual"]', '范围已沟通', extra)
      t.node('[data-role="plans-choice"][data-value="none"]').click()
      t.node('[data-act="save"]').click()
      expect(t.errors).toEqual([])
      expect(t.blobs).toHaveLength(1)
      const saved = await t.blobs[0]!.text()
      const reopened = boot(saved)
      try {
        expect(reopened.errors).toEqual([])
        expect(reopened.doc.querySelectorAll('#rp-extras .rp-item')).toHaveLength(1)
        expect(reopened.doc.querySelector('#rp-extras')!.textContent).toContain('计划外培训')
      } finally { reopened.close() }
    } finally { t.close() }
  })

  it('collapses an empty plan-external row by removing it', () => {
    const t = boot(buildReportHtml('progress', [seed], now))
    try {
      t.node('[data-act="add-line"]').click()
      expect(t.doc.querySelectorAll('#rp-extras .rp-item')).toHaveLength(1)
      t.node('[data-act="close-line"]').click()
      expect(t.doc.querySelectorAll('#rp-extras .rp-item')).toHaveLength(0)
    } finally { t.close() }
  })

  it('shows customer feedback, not evidence, in the pre-save preview', () => {
    const t = boot(buildReportHtml('progress', [seed], now))
    try {
      const card = t.node('.rp-item')
      t.node('[data-value="已完成"]', card).click()
      t.fill('[data-role="line-actual"]', '测试项已记录', card)
      t.node('.rp-mini[data-part="customer"]', card).click()
      t.fill('[data-role="customer-synced"]', '李工')
      t.fill('[data-role="customer-feedback"]', '客户当场认可结果')
      t.node('#rp-preview-btn').click()
      const modal = t.doc.querySelector('#rp-modal-body')!
      expect(modal.textContent).toContain('客户反馈')
      expect(modal.textContent).toContain('客户当场认可结果')
      expect(modal.textContent).toContain('已同步 李工')
      expect(modal.textContent).toContain('plan-abcd')
      expect(modal.textContent).not.toContain('证据')
    } finally { t.close() }
  })

  it('saves from the preview dialog when the form is complete', async () => {
    const t = boot(buildReportHtml('progress', [seed], now))
    try {
      const card = t.node('.rp-item')
      t.node('[data-value="已完成"]', card).click()
      t.fill('[data-role="line-actual"]', '做完了', card)
      t.fill('[data-role="round"][data-field="type"]', 'Checkpoint')
      t.fill('[data-role="round"][data-field="change"]', '证据补充')
      t.node('[data-role="plans-choice"][data-value="none"]').click()
      t.node('#rp-preview-btn').click()
      t.node('.rp-modalactions .rp-btn.is-dark').click()
      expect(t.errors).toEqual([])
      expect(t.blobs).toHaveLength(1)
      expect(t.downloads).toHaveLength(1)
    } finally { t.close() }
  })

  it('saves a new-project form without any first round', async () => {
    const t = boot(buildReportHtml('new', [], now))
    try {
      for (const [name, value] of Object.entries({ pocId: poc, name: '测试立项', owner: '甲', company: '示例单位' })) t.fill(`[data-role="identity"][data-field="${name}"]`, value)
      for (const name of ['whyCustomer', 'whyUs', 'decisionChain', 'postPocDecision', 'techOwner']) t.fill(`[data-role="gate0"][data-field="${name}"]`, '立项事实')
      t.node('[data-act="save"]').click()
      expect(t.errors).toEqual([])
      expect(t.blobs).toHaveLength(1)
      expect(t.downloads[0]!.name).toBe('测试立项_甲_新建项目_2026-12-02.html')
      const report = readReport(await t.blobs[0]!.text())
      expect(report.changes[0]).not.toHaveProperty('round')
      expect(YAML.parse(prepareReport(report, new Map())[0]!.yaml!).progress).toEqual([])
    } finally { t.close() }
  })
})

  it('lets the hidden attribute win over display rules', () => {
    // A flex button with `display` set ignores the hidden attribute; the add-plan
    // link stayed visible while its group was closed, and clicking it did nothing
    // visible. The sheet has to make the attribute authoritative.
    expect(buildReportHtml('progress', [seed], now)).toContain('[hidden]{display:none!important}')
  })

describe('the two-screen dossier', () => {
  const withDossier = () => {
    const summary = { daysInStage: 18, stageSince: '2026-11-15', g0Conclusion: '', g0Complete: false, unverifiedCriteria: 2 }
    return buildDossier(seed, summary)
  }

  it('flattens a project into the read-only shape the page renders', () => {
    const dossier = buildDossier(seed, { daysInStage: 18, stageSince: '2026-11-15', g0Conclusion: '', g0Complete: false, unverifiedCriteria: 1 })
    expect(dossier.pocId).toBe(poc)
    expect(dossier.daysInStage).toBe(18)
    // `''` rather than a missing key: the page prints 台账未填写 from an empty string
    // and must not have to guess why a field is absent.
    expect(dossier.gate0.whyUs).toBe('原值')
    expect(dossier.gate0.whyCustomer).toBe('')
    expect(dossier.roundTotal).toBe(2)
    expect(dossier.gaps.stalled).toBe(true)
  })

  it('reads evidence, ids and customer feedback from the round lines, not round-level mirrors', () => {
    // 3.2 keeps these facts on `lines[]` and forbids round-level copies. Reading
    // the mirrors left every offline dossier saying "0 条证据" and dropping the
    // customer conversation entirely, even though the ledger had both.
    const lineRound = {
      seq: 10, date: '2026-12-02', type: 'Checkpoint', change: '证据补充',
      submission_id: '11111111-2222-4333-8444-555566667777',
      lines: [{
        plan_id: seedId, title: '验证上轮计划', status: '已完成', actual: '测试项已记录',
        evidence: [{ title: '报告' }],
        customer: { synced_with: '李工', feedback: '结果符合预期' },
        scenario_ids: ['scn-01'],
      }],
      next_plans: [],
    } as unknown as NonNullable<PocRecord['progress']>[number]
    const project: PocRecord = { ...seed, progress: [seed.progress![0]!, lineRound] }
    const summary = { daysInStage: 3, stageSince: '', g0Conclusion: '', g0Complete: false, unverifiedCriteria: 0 }
    const dossier = buildDossier(project, summary)
    const newest = dossier.rounds[0]!
    expect(newest.evidenceCount).toBe(1)
    expect(newest.ids).toBe('scn-01')
    expect(newest.customer).toBe('')
    expect(newest.lines[0]?.customer).toContain('结果符合预期')
    const t = boot(buildReportHtml('progress', [project], now, dossier))
    try {
      const screen2 = t.node('#rp-screen-2')
      expect(screen2.textContent).toContain('结果符合预期')
      expect(screen2.textContent).toContain('证据 1 条')
      expect(t.doc.querySelectorAll('#rp-screen-2 .rp-feedback')).toHaveLength(1)
    } finally { t.close() }
  })

  it('keeps only the recent rounds and says how many were left out', () => {
    const dossier = buildDossier(seed, { daysInStage: 1, stageSince: '', g0Conclusion: '', g0Complete: false, unverifiedCriteria: 0 }, 1)
    expect(dossier.rounds).toHaveLength(1)
    expect(dossier.roundTotal).toBe(2)
    // Newest first: the page reads top-down as "most recent, then before that".
    expect(dossier.rounds[0]?.seq).toBe('9')
  })

  it('embeds the dossier and the export stamp in the generated page', () => {
    const input = scriptInput(buildReportHtml('progress', [seed], now, withDossier()))
    expect(input.exported_at).toBe('2026-12-02 02:00')
    expect((input.dossier as { pocId: string }).pocId).toBe(poc)
    // A blank new-project form has no project, so it carries no dossier.
    expect(scriptInput(buildReportHtml('new', [], now)).dossier).toBeNull()
  })

  it('renders both screens, and the tabs switch between them', () => {
    const t = boot(buildReportHtml('progress', [seed], now, withDossier()))
    try {
      expect(t.errors).toEqual([])
      expect(t.node('#rp-screen-1').className).toContain('is-on')
      expect(t.node('#rp-screen-2').className).not.toContain('is-on')
      // The dossier is populated, not an empty shell.
      expect(t.doc.querySelectorAll('#rp-screen-2 .rp-dsectitle')).toHaveLength(5)
      t.node('[data-act="screen"][data-n="2"]').click()
      expect(t.node('#rp-screen-1').className).not.toContain('is-on')
      expect(t.node('#rp-screen-2').className).toContain('is-on')
      // The footer swaps its actions: the dossier has nothing to fill in.
      expect(t.node<HTMLElement>('#rp-save-btn').hidden).toBe(true)
      expect(t.node<HTMLElement>('#rp-back').hidden).toBe(false)
      t.node('#rp-back').click()
      expect(t.node('#rp-screen-1').className).toContain('is-on')
    } finally { t.close() }
  })

  it('says 台账未填写 instead of hiding an empty Gate 0 argument', () => {
    const t = boot(buildReportHtml('progress', [seed], now, withDossier()))
    try {
      const args = [...t.doc.querySelectorAll('#rp-screen-2 .rp-arg')]
      expect(args.length).toBe(4)
      const empties = args.filter((row) => row.querySelector('.is-empty') !== null)
      expect(empties.length).toBeGreaterThan(0)
      expect(empties[0]!.textContent).toContain('台账未填写')
    } finally { t.close() }
  })

  it('keeps the dossier when the saved file is opened again', async () => {
    const t = boot(buildReportHtml('progress', [seed], now, withDossier()))
    try {
      t.node('[data-value="已完成"]').click()
      t.fill('[data-role="line-actual"]', '本轮结果')
      t.fill('[data-role="round"][data-field="type"]', 'Checkpoint')
      t.fill('[data-role="round"][data-field="change"]', '证据补充')
      t.node('[data-role="plans-choice"][data-value="has"]').click()
      t.fill('[data-role="plan-goal"]', '下轮目标')
      t.fill('[data-role="plan-owner"]', '甲')
      t.fill('[data-role="plan-deadline"]', '2026-12-20')
      t.node('[data-act="save"]').click()
      await viWait()
      expect(t.blobs).toHaveLength(1)
      const saved = await t.blobs[0]!.text()
      const reopened = boot(saved)
      try {
        expect(reopened.errors).toEqual([])
        // The second screen is the reason the file carries the dossier: without
        // it, correcting a saved form would mean losing the project context.
        expect(reopened.doc.querySelectorAll('#rp-screen-2 .rp-dsectitle')).toHaveLength(5)
        expect(reopened.node('[data-act="screen"][data-n="2"]').textContent).toContain('项目档案')
      } finally { reopened.close() }
    } finally { t.close() }
  })
})

describe('the progress ring tells the truth', () => {
  it('reads zero on an untouched form, not 100%', async () => {
    // The validator has no complaints about an empty progress form, so a naive
    // "total minus issues" percentage reaches 100% on a page nobody has filled
    // in. The ring and the message must agree.
    const t = boot(buildReportHtml('progress', [seed], now, buildDossier(seed, {
      daysInStage: 18, stageSince: '', g0Conclusion: '', g0Complete: false, unverifiedCriteria: 0,
    })))
    try {
      await viWait(150)
      expect(t.node('#rp-barmain').textContent).toContain('请先填写')
      expect(t.node('#rp-ringnum').textContent).toBe('0')
      expect(t.node('#rp-ring').className).not.toContain('is-done')
    } finally { t.close() }
  })

  it('reaches a tick only once every required fact is there', async () => {
    const t = boot(buildReportHtml('progress', [seed], now, buildDossier(seed, {
      daysInStage: 18, stageSince: '', g0Conclusion: '', g0Complete: false, unverifiedCriteria: 0,
    })))
    try {
      t.node('[data-value="已完成"]').click()
      t.fill('[data-role="line-actual"]', '做完了')
      t.fill('[data-role="round"][data-field="type"]', 'Checkpoint')
      t.fill('[data-role="round"][data-field="change"]', '证据补充')
      t.node('[data-role="plans-choice"][data-value="has"]').click()
      t.fill('[data-role="plan-goal"]', '下轮目标')
      t.fill('[data-role="plan-owner"]', '甲')
      t.fill('[data-role="plan-deadline"]', '2026-12-20')
      await viWait(150)
      expect(t.node('#rp-barmain').textContent).toContain('可以保存')
      expect(t.node('#rp-ringnum').textContent).toBe('✓')
      expect(t.node('#rp-ring').className).toContain('is-done')
    } finally { t.close() }
  })
})

/** Let the page's debounced bar update and download settle. */
function viWait(ms = 60): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

describe('a project whose last round set no plans', () => {
  /** `progress: []` is the no-plans case: there is nothing to compare against. */
  const noPlans: PocRecord = { ...seed, progress: [] }

  it('offers the no-progress option as a full-width row, not an inline chip', () => {
    const t = boot(buildReportHtml('progress', [noPlans], now))
    try {
      expect(t.errors).toEqual([])
      const row = t.node('.rp-noop')
      // The previous version reused the mini-button used inside dense plan rows,
      // which wrapped its label onto three lines in a 174px box. A statement about
      // the whole round must not borrow that surface.
      expect(row.className).not.toContain('rp-mini')
      expect(row.getAttribute('data-n')).toBeNull()
      expect(t.node<HTMLInputElement>('.rp-noop input[type=checkbox]').checked).toBe(false)
      expect(row.textContent).toContain('本轮无实质进展')
      // The explanation sits under the title, so the row is readable at a glance.
      expect(t.node('.rp-noop .rp-noop-t').textContent).toBe('本轮无实质进展')
      expect(t.node('.rp-noop .rp-noop-s').textContent).toContain('记录为「无实质进展」')
    } finally { t.close() }
  })

  it('marks the row as chosen and disables the change select', () => {
    const t = boot(buildReportHtml('progress', [noPlans], now))
    try {
      const box = t.node<HTMLInputElement>('.rp-noop input[type=checkbox]')
      box.checked = true
      box.dispatchEvent(new t.doc.defaultView!.Event('change', { bubbles: true }))
      expect(t.node('.rp-noop').getAttribute('data-n')).toBe('1')
      expect(t.node<HTMLSelectElement>('[data-role="round"][data-field="change"]').disabled).toBe(true)
      expect(t.node<HTMLSelectElement>('[data-role="round"][data-field="change"]').value).toBe('无实质进展')
      // Unchecking restores the select instead of leaving it stuck.
      box.checked = false
      box.dispatchEvent(new t.doc.defaultView!.Event('change', { bubbles: true }))
      expect(t.node('.rp-noop').getAttribute('data-n')).toBeNull()
      expect(t.node<HTMLSelectElement>('[data-role="round"][data-field="change"]').disabled).toBe(false)
    } finally { t.close() }
  })

  it('saves 无实质进展 without inventing a work line', async () => {
    const t = boot(buildReportHtml('progress', [noPlans], now))
    try {
      t.fill('[data-role="round"][data-field="type"]', 'Checkpoint')
      const box = t.node<HTMLInputElement>('.rp-noop input[type=checkbox]')
      box.checked = true
      box.dispatchEvent(new t.doc.defaultView!.Event('change', { bubbles: true }))
      // A round still has to say what comes next; "nothing this round" is about
      // the past, not an answer to the next-plan question.
      t.node('[data-role="plans-choice"][data-value="none"]').click()
      t.node('[data-act="save"]').click()
      expect(t.errors).toEqual([])
      expect(t.blobs).toHaveLength(1)
      const report = readReport(await t.blobs[0]!.text())
      expect(report.changes[0]?.round).toMatchObject({ change: '无实质进展', lines: [] })
    } finally { t.close() }
  })
})
