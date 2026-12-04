// @vitest-environment jsdom
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { WorkDashboardPage } from '../src/client/shell.jsx'
import type { ClientApi } from '../src/client/api.js'
import type { ClientLocaleLike } from '../src/client/contracts.js'
import { dictFor, format } from '../src/client/text.js'
import type { PocRecord, PortfolioAnalysis, ProgressView, ProjectDetail, ProjectSummary, Snapshot } from '../src/types.js'

/**
 * Console page tests.
 *
 * These cover the acceptance criteria a screenshot cannot prove cheaply: the
 * empty state before any pull, the four dimensions rendered as four separate
 * cells, the G0→G4 rail, the pending ordering, the detail page, the settings
 * persistence, and the timer cadence (including that it stops on unmount).
 */

/**
 * Make sure this file really has a working `localStorage`.
 *
 * Node 26 defines its own experimental `globalThis.localStorage`, and vitest's
 * jsdom environment only copies a window property onto the global object when
 * that name is *not* already present there. So on Node 26 the real Storage
 * object never arrives: the runtime's stub (which is unusable without
 * `--localstorage-file`) shadows it, `browserStorage()` correctly reports
 * "unavailable", and every assertion in this file fails — while the identical
 * code passes on Node 22 and 24. The `jsdom` instance vitest exposes owns a
 * real Storage, so install that one whenever the global is not usable, which
 * keeps this suite meaningful on every supported Node line instead of skipping
 * the storage assertions on the newest one.
 */
beforeAll(() => {
  const usable = (candidate: unknown): boolean => {
    try {
      const storage = candidate as Storage
      storage.setItem('__storage-probe__', '1')
      const roundTripped = storage.getItem('__storage-probe__') === '1'
      storage.removeItem('__storage-probe__')
      return roundTripped
    } catch {
      return false
    }
  }

  if (usable(globalThis.localStorage)) return
  const storage = (globalThis as { jsdom?: { window: Window } }).jsdom?.window.localStorage
  if (storage === undefined) {
    throw new Error(
      'This suite needs a working localStorage: neither the global nor the jsdom window provides one, ' +
        'so the cadence-persistence assertions cannot be verified.',
    )
  }
  Object.defineProperty(globalThis, 'localStorage', { value: storage, configurable: true, writable: true })
})

afterEach(() => {
  cleanup()
  localStorage.clear()
  vi.useRealTimers()
})

/** A dictionary-backed translate function, mirroring the locale service. */
function makeTranslate(locale = 'zh') {
  const dict = dictFor(locale)
  return (key: string, params?: Record<string, string | number>) => format(dict[key] ?? key, params ?? {})
}

/** The locale service double; `active` is fixed per render. */
function makeLocale(active = 'zh'): ClientLocaleLike {
  return {
    getSnapshot: () => ({ active, locales: [{ id: 'zh' }, { id: 'en' }], revision: 1 }),
    subscribe: () => () => {},
    register: () => () => {},
    bind: () => makeTranslate(active),
  }
}

/** One v3 project summary as the Host sends it. */
function summary(overrides: Partial<ProjectSummary> = {}): ProjectSummary {
  return {
    pocId: 'POC-2026-001',
    name: '某某银行零信任试点',
    system: '人保体系',
    company: '人保财险',
    department: '信息技术部',
    pocType: '大体量项目',
    amountWan: 1500,
    priority: 'strategic',
    stageLabel: 'G2-方案验证',
    stage: 'G2',
    closed: false,
    status: '进行中',
    stageSince: '2026-10-01',
    daysInStage: 36,
    owner: '张三',
    techOwner: '王工',
    g0Conclusion: '通过',
    g0Passed: true,
    g0Complete: true,
    g0MissingCount: 0,
    stageDone: [true, true, true, false, false],
    dimensions: { achievement: true, evidence: true, recognition: false, nextMilestone: false },
    dimensionCount: 2,
    gapCount: 2,
    highGapCount: 2,
    progressCount: 1,
    lastProgressDate: '2026-10-15',
    lastProgressSummary: '内部Review · 完成150人灰度 · 75%',
    daysSinceProgress: 22,
    outcomeAchievement: '部分达成',
    outcomeRecognition: '部分认可',
    lastRecognition: '部分认可',
    ...overrides,
  }
}

/** The portfolio analysis the band renders, derived from the same three projects. */
function analysis(): PortfolioAnalysis {
  return {
    stages: [
      { key: 'G0', count: 1, amountWan: 300, highGapCount: 1 },
      { key: 'G1', count: 0, amountWan: 0, highGapCount: 0 },
      { key: 'G2', count: 1, amountWan: 1500, highGapCount: 2 },
      { key: 'G3', count: 0, amountWan: 0, highGapCount: 0 },
      { key: 'G4', count: 1, amountWan: 800, highGapCount: 1 },
      { key: 'closed', count: 0, amountWan: 0, highGapCount: 0 },
      { key: 'unknown', count: 0, amountWan: 0, highGapCount: 0 },
    ],
    orgs: [
      { system: '人保体系', company: '人保财险', count: 1, amountWan: 1500, highGapCount: 1 },
      { system: '人保体系', company: '人保寿险', count: 1, amountWan: 800, highGapCount: 1 },
      { system: '国寿体系', company: '国寿财险', count: 1, amountWan: 300, highGapCount: 1 },
    ],
    types: [
      { pocType: '大体量项目', count: 1, amountWan: 1500 },
      { pocType: 'SDL', count: 1, amountWan: 300 },
      { pocType: 'AI安全', count: 1, amountWan: 800 },
    ],
    topAmounts: [
      { pocId: 'POC-2026-001', pocName: '某某银行零信任试点', amountWan: 1500, share: 1500 / 2600, stage: 'G2', closed: false },
      { pocId: 'POC-2026-003', pocName: '某某制造产线安全接入', amountWan: 800, share: 800 / 2600, stage: 'G4', closed: false },
      { pocId: 'POC-2026-002', pocName: '某某集团办公网改造', amountWan: 300, share: 300 / 2600, stage: 'G0', closed: false },
    ],
    dimensions: [
      { key: 'achievement', present: 2, missing: 1, ratio: 2 / 3 },
      { key: 'evidence', present: 2, missing: 1, ratio: 2 / 3 },
      { key: 'recognition', present: 2, missing: 1, ratio: 2 / 3 },
      { key: 'nextMilestone', present: 1, missing: 2, ratio: 1 / 3 },
    ],
    gapRules: [
      { rule: 'R1-gate0-missing', ruleNo: 1, level: 'high', count: 1 },
      { rule: 'R11-no-next-milestone', ruleNo: 11, level: 'high', count: 1 },
    ],
    concentration: 1500 / 2600,
    amountMissing: 0,
    withProgress: 2,
    lastActivity: '2026-11-01',
  }
}

/** A v3 snapshot with three projects and a couple of gaps. */
function snapshot(overrides: Partial<Snapshot> = {}): Snapshot {
  const projects: ProjectSummary[] = [
    summary(),
    summary({
      pocId: 'POC-2026-002', name: '某某集团办公网改造', system: '国寿体系', company: '国寿财险',
      stageLabel: 'G0-立项', stage: 'G0', amountWan: 300, pocType: 'SDL',
      stageDone: [false, false, false, false, false],
      g0Conclusion: '', g0Passed: false, g0Complete: false, g0MissingCount: 5,
      dimensions: { achievement: false, evidence: false, recognition: false, nextMilestone: false },
      dimensionCount: 0, gapCount: 3, highGapCount: 3,
      progressCount: 0, lastProgressDate: null, lastProgressSummary: '', daysSinceProgress: null,
      outcomeAchievement: '', outcomeRecognition: '',
    }),
    summary({
      pocId: 'POC-2026-003', name: '某某制造产线安全接入', system: '人保体系', company: '人保寿险',
      stageLabel: 'G4-结果转化', stage: 'G4', amountWan: 800, pocType: 'AI安全',
      stageDone: [true, true, true, true, true],
      dimensions: { achievement: true, evidence: true, recognition: true, nextMilestone: false },
      dimensionCount: 3, gapCount: 1, highGapCount: 1,
      progressCount: 2, lastProgressDate: '2026-11-01', lastProgressSummary: '客户阶段同步 · 客户验收通过 · 100%',
      outcomeAchievement: '达成', outcomeRecognition: '认可',
    }),
  ]
  return {
    cacheReady: true,
    repository: 'skillre/workbranch',
    fetchedAt: '2026-11-05T04:00:00.000Z',
    cachePath: '/Users/u/.dsh/cache/work-dashboard/repo',
    projects,
    stats: { total: 3, g0Passed: 2, inProgress: 3, amountTotalWan: 2600, g0Complete: 2, awaitingCustomer: 0, succeeded: 1, stopped: 0 },
    analysis: analysis(),
    rules: {
      source: 'ledger' as const,
      rulesVersion: '3.2',
      schemaVersion: '3.1',
      schemaCurrent: true,
      healthSource: 'ledger' as const,
    },
    gaps: [
      {
        rule: 'R11-no-next-milestone', ruleNo: 11, level: 'high', priority: 96,
        pocId: 'POC-2026-003', pocName: '某某制造产线安全接入', field: 'outcome.business.milestone',
      },
      {
        rule: 'R1-gate0-missing', ruleNo: 1, level: 'high', priority: 90,
        pocId: 'POC-2026-002', pocName: '某某集团办公网改造', field: 'gate0.missing',
        params: { count: 5, missing: 'why_customer,why_us,decision_chain,post_poc_decision,tech_owner' },
      },
    ],
    // The blocker board merges the gap rules with the four completeness
    // sources. Only POC-2026-002 has no progress, and no project is stalled (the
    // fixture has no stage_since), so the counts describe exactly that.
    blockers: {
      rows: [
        {
          source: 'gap', level: 'high', priority: 96, pocId: 'POC-2026-003',
          pocName: '某某制造产线安全接入', stageLabel: 'G4-结果转化',
          rule: 'R11-no-next-milestone', ruleNo: 11, params: {},
        },
        {
          source: 'gap', level: 'high', priority: 90, pocId: 'POC-2026-002',
          pocName: '某某集团办公网改造', stageLabel: 'G0-立项',
          rule: 'R1-gate0-missing', ruleNo: 1,
          params: { count: 5, missing: 'why_customer,why_us,decision_chain,post_poc_decision,tech_owner' },
        },
        {
          source: 'no-progress', level: 'high', priority: 86, pocId: 'POC-2026-002',
          pocName: '某某集团办公网改造', stageLabel: 'G0-立项',
          rule: null, ruleNo: 0, params: {},
        },
      ],
      counts: { gap: 2, stalled: 0, 'missing-amount': 0, 'no-progress': 1, 'no-stage-since': 0 },
      projectsBlocked: 2,
      projectsTotal: 3,
    },
    warnings: [],
    ...overrides,
  }
}

/** One progress entry as the Host sends it. */
function progressEntry(overrides: Partial<ProgressView> = {}): ProgressView {
  return {
    seq: 2,
    date: '2026-11-01',
    type: '客户阶段同步',
    change: '证据补充',
    goal: '完成验收',
    scenarioIds: ['scn-01'],
    criteriaIds: ['cri-01'],
    actual: '客户验收通过',
    completion: '100%',
    evidence: [{ title: '验收报告.pdf', link: 'https://example.com/b', type: '文档' }],
    customer: { syncedWith: '吴工', feedback: '满意', recognition: '认可' },
    gate3_1: '可证明',
    gate3_2: '已确认',
    next: { goal: '', owner: '', deadline: '' },
    ...overrides,
  }
}

/** The v3 detail record for POC-2026-003. */
function detail(): ProjectDetail {
  return {
    summary: summary({
      pocId: 'POC-2026-003', name: '某某制造产线安全接入', system: '人保体系', company: '人保寿险',
      stageLabel: 'G4-结果转化', stage: 'G4', amountWan: 800, pocType: 'AI安全',
      stageDone: [true, true, true, true, true],
      dimensions: { achievement: true, evidence: true, recognition: true, nextMilestone: false }, dimensionCount: 3,
      progressCount: 2, lastProgressDate: '2026-11-01', outcomeAchievement: '达成', outcomeRecognition: '认可',
    }),
    org: { system: '人保体系', company: '人保寿险', department: '生产部' },
    sales: '周九',
    execSponsor: '',
    gate0: {
      whyCustomer: '产线设备远程运维存在安全风险',
      whyUs: '制造业是重点行业',
      decisionChain: '生产部提需求',
      postPocDecision: '采购',
      competitor: '',
      conclusion: '通过',
      reviewer: '杨闯',
      reviewedAt: '2026-09-01',
      missing: [],
      complete: true,
      checklist: [
        { field: 'why_customer', present: true, value: '产线设备远程运维存在安全风险' },
        { field: 'why_us', present: true, value: '制造业是重点行业' },
        { field: 'decision_chain', present: true, value: '生产部提需求' },
        { field: 'post_poc_decision', present: true, value: '采购' },
        { field: 'tech_owner', present: true, value: '吴工' },
      ],
    },
    plan: {
      customerPain: '设备远程运维风险',
      expectedRecognition: '客户验收',
      criteria: [{ id: 'cri-01', name: '50 台设备接入', metric: '接入成功率', baseline: '', target: '100%', status: '已达成' }],
      scenarios: [
        { id: 'scn-01', name: '产线设备远程运维', goal: '50 台设备稳定接入', status: '已证明', evidenceCount: 1, recognition: '认可' },
        { id: 'scn-02', name: '供应商临时接入', goal: '临时接入可控', status: '未开始', evidenceCount: 0, recognition: '' },
      ],
      ourEdge: '审计能力',
      timelineStart: '2026-09-01',
      timelineEnd: '2026-11-30',
      risks: [{ name: '产线不能停机', level: 'medium', mitigation: '分批次夜间实施' }],
      reportNodes: [],
      gate1Conclusion: '通过',
      gate2Ready: 'Ready',
    },
    progress: [
      progressEntry({ seq: 1, date: '2026-09-01', type: '内部Review', goal: '完成立项', actual: '立项通过', completion: '25%', evidence: [], customer: { syncedWith: '', feedback: '', recognition: '' }, gate3_1: '', gate3_2: '' }),
      progressEntry(),
    ],
    outcome: {
      achievement: '达成',
      customerRecognition: '认可',
      ourProof: '验收报告.pdf',
      remainingRisks: '',
      proved: '审计能力',
      recognized: '客户验收',
      nextBusiness: '复购',
      milestone: '',
      businessOwner: '',
      businessDeadline: '',
      businessStatus: '',
      overall: '成功',
      reviewedAt: '2026-11-01',
    },
    gaps: [{ rule: 'R11-no-next-milestone', ruleNo: 11, level: 'high', priority: 96, pocId: 'POC-2026-003', pocName: '某某制造产线安全接入', field: 'outcome.business.milestone' }],
  }
}

/** An API double whose refresh behaviour each test decides. */
function makeApi(options: {
  initial?: Snapshot
  refreshed?: Snapshot
  detailRecord?: ProjectDetail
  failRefresh?: string
} = {}): ClientApi & { refreshCalls: number; lastExport?: { mode: string; pocIds: string[] } } {
  const api = {
    refreshCalls: 0,
    lastExport: undefined as { mode: string; pocIds: string[] } | undefined,
    async list() {
      return options.initial ?? snapshot()
    },
    async refresh() {
      api.refreshCalls += 1
      if (options.failRefresh !== undefined) {
        const { ActionError } = await import('../src/client/api.js')
        throw new ActionError('work-dashboard/network', options.failRefresh, {})
      }
      return {
        snapshot: options.refreshed ?? options.initial ?? snapshot(),
        outcome: { mode: 'clone' as const, durationMs: 3000, finishedAt: '2026-11-05T04:00:00.000Z' },
      }
    },
    async detail(pocId: string) {
      const record = options.detailRecord ?? detail()
      // An unknown id is a real Host error and must still be testable; any id
      // the snapshot knows is served by adapting the record's identity, so a
      // test can open whichever project the current sort happens to put first.
      if (pocId !== record.summary.pocId) {
        const known = (options.initial ?? snapshot()).projects.some((project) => project.pocId === pocId)
        if (!known) {
          const { ActionError } = await import('../src/client/api.js')
          throw new ActionError('work-dashboard/unknown-project', `No project with poc_id ${pocId}.`, {})
        }
        const target = (options.initial ?? snapshot()).projects.find((project) => project.pocId === pocId)!
        return { ...record, summary: { ...record.summary, ...target } }
      }
      return record
    },
    async risks() {
      return {
        rows: [
          { pocId: 'POC-2026-003', pocName: '某某制造产线安全接入', stage: 'G4' as const, level: 'high', rank: 3, name: '产线不能停机', mitigation: '分批次夜间实施', gapCount: 1, highGapCount: 1 },
          { pocId: 'POC-2026-001', pocName: '某某银行零信任试点', stage: 'G2' as const, level: 'medium', rank: 2, name: '客户决策链长', mitigation: '同步推进', gapCount: 2, highGapCount: 2 },
          { pocId: 'POC-2026-001', pocName: '某某银行零信任试点', stage: 'G2' as const, level: '', rank: 0, name: '未评级的风险', mitigation: '', gapCount: 2, highGapCount: 2 },
        ],
        counts: { high: 1, medium: 1, low: 0, unset: 1, total: 3 },
        projectsWithRisks: 2,
        projectsTotal: 3,
      }
    },
    async timeline() {
      return {
        entries: [
          { pocId: 'POC-2026-003', pocName: '某某制造产线安全接入', stage: 'G4' as const, date: '2026-11-01', round: 3, goal: '完成验收', actual: '客户验收通过', evidence: '验收报告.pdf', customerFeedback: '高度认可', recognitionScope: '正式验收' },
          { pocId: 'POC-2026-001', pocName: '某某银行零信任试点', stage: 'G2' as const, date: '2026-10-28', round: 2, goal: '完成方案设计', actual: '完成', evidence: '', customerFeedback: '', recognitionScope: '无' },
        ],
        range: { from: '2026-10-28', to: '2026-11-01' },
        months: [{ month: '2026-11', count: 1 }, { month: '2026-10', count: 1 }],
        silentProjects: [{ pocId: 'POC-2026-002', pocName: '某某集团办公网改造' }],
      }
    },
    async exportForm(mode: string, pocIds: readonly string[]) {
      // The dialog decides the mode from the intent, so the test observes it.
      api.lastExport = { mode, pocIds: [...pocIds] }
      const files = mode === 'blank'
        ? [{ html: '<html></html>', fileName: '新建项目_2026-12-01.html', projectCount: 0, pocId: null }]
        : pocIds.map((pocId) => ({ html: '<html></html>', fileName: `${pocId}.html`, projectCount: 1, pocId }))
      return { files, fileCount: files.length, projectCount: pocIds.length, archiveName: files.length > 1 ? '记录进展_2026-12-01.zip' : null }
    },
  }
  return api as unknown as ClientApi & { refreshCalls: number; lastExport?: { mode: string; pocIds: string[] } }
}

/** Render the page and wait for the initial load to settle. */
async function renderPage(api: ClientApi, locale = makeLocale()) {
  const t = makeTranslate(locale.getSnapshot().active)
  render(<WorkDashboardPage api={api} locale={locale} t={t} />)
  await waitFor(() => {
    if (screen.queryByText('加载中…') !== null) throw new Error('still loading')
  })
  return { t }
}

describe('empty state', () => {
  it('shows "no data yet" with a refresh call to action on a cold cache', async () => {
    const api = makeApi({ initial: snapshot({ cacheReady: false, projects: [], stats: { total: 0, g0Passed: 0, inProgress: 0, amountTotalWan: 0, g0Complete: 0, awaitingCustomer: 0, succeeded: 0, stopped: 0 }, gaps: [] }) })
    await renderPage(api)
    expect(screen.getByText('还没有数据')).toBeTruthy()
    expect(screen.getByText('点【刷新】从 GitHub 拉取 POC 台账')).toBeTruthy()
    expect(screen.getByRole('button', { name: '立即刷新' })).toBeTruthy()
    // The data source and cache path are disclosed, not hidden.
    expect(screen.getAllByText(/github\.com\/skillre\/workbranch/).length).toBeGreaterThan(0)
  })

  it('does not pull data on its own: the empty state makes no refresh call', async () => {
    const api = makeApi({ initial: snapshot({ cacheReady: false, projects: [], gaps: [], stats: { total: 0, g0Passed: 0, inProgress: 0, amountTotalWan: 0, g0Complete: 0, awaitingCustomer: 0, succeeded: 0, stopped: 0 } }) })
    await renderPage(api)
    expect(api.refreshCalls).toBe(0)
  })

  it('pulls when the empty-state button is pressed, then shows the board', async () => {
    const api = makeApi({
      initial: snapshot({ cacheReady: false, projects: [], gaps: [], stats: { total: 0, g0Passed: 0, inProgress: 0, amountTotalWan: 0, g0Complete: 0, awaitingCustomer: 0, succeeded: 0, stopped: 0 } }),
      refreshed: snapshot(),
    })
    await renderPage(api)
    fireEvent.click(screen.getByRole('button', { name: '立即刷新' }))
    await waitFor(() => expect(screen.getByText('项目总览')).toBeTruthy())
    expect(api.refreshCalls).toBe(1)
  })
})

describe('overview page', () => {
  it('renders the portfolio band instead of a flat stat strip', async () => {
    await renderPage(makeApi())
    // The band is the answer to "where does the money and the risk sit": six
    // figures, each a chart rather than a number in a box.
    expect(document.querySelectorAll('.chart-block').length).toBeGreaterThanOrEqual(6)
    expect(screen.getAllByText('组合视图').length).toBeGreaterThan(0)
    expect(screen.getAllByText('阶段分布').length).toBeGreaterThan(0)
    expect(screen.getAllByText('公司 / 体系').length).toBeGreaterThan(0)
    expect(screen.getAllByText('金额集中度').length).toBeGreaterThan(0)
    expect(screen.getAllByText('四维覆盖').length).toBeGreaterThan(0)
  })

  it('puts the five portfolio figures in a KPI strip above everything', async () => {
    await renderPage(makeApi())
    const strip = document.querySelector('.kpi-strip')
    expect(strip).toBeTruthy()
    const cells = [...document.querySelectorAll('.kpi-cell')]
    expect(cells.length).toBe(5)
    // The strip states the counters the stats block carries, and the blocked
    // count comes from the blocker board — not from a second computation.
    const text = strip?.textContent ?? ''
    expect(text).toContain('项目总数')
    expect(text).toContain('进行中')
    expect(text).toContain('预算合计')
    expect(text).toContain('有阻障')
    expect(text).toContain('2,600')
  })

  it('offers one chip per stage, with its count, and filters on click', async () => {
    await renderPage(makeApi())
    const chips = [...document.querySelectorAll('.kpi-stage-chip')]
    // G0..G4 plus closed/unknown that hold projects; zero buckets may also show.
    expect(chips.length).toBeGreaterThanOrEqual(5)
    const g0 = chips.find((chip) => chip.textContent?.startsWith('G0')) as HTMLElement
    fireEvent.click(g0)
    // The chip becomes active and the list narrows.
    expect(g0.getAttribute('data-active')).toBe('true')
    // The result count appears in both the toolbar and the footer, by design.
    expect(screen.getAllByText(/筛出 1 \/ 3 个项目/).length).toBeGreaterThan(0)
    fireEvent.click(g0)
    expect(screen.getAllByText(/筛出 3 \/ 3 个项目/).length).toBeGreaterThan(0)
  })

  it('splits the budget into approved, pending and unset with a stated total', async () => {
    await renderPage(makeApi())
    const panel = document.querySelector('.budget-panel') as HTMLElement
    expect(panel).toBeTruthy()
    expect(panel.textContent).toContain('预算合计')
    // Three buckets, each with its own count and amount.
    const rows = [...panel.querySelectorAll('.budget-row')]
    expect(rows.length).toBe(3)
    expect(rows[0]?.textContent).toContain('G0 已通过')
    expect(rows[1]?.textContent).toContain('待评审')
    expect(rows[2]?.textContent).toContain('未填金额')
  })

  it('warns when a missing amount makes the budget total understate reality', async () => {
    // A project with no amount: the total cannot include it, so the panel has to
    // say so rather than present the figure as complete.
    const initial = snapshot()
    initial.projects = initial.projects.map((project) =>
      project.pocId === 'POC-2026-002' ? { ...project, amountWan: 0 } : project)
    await renderPage(makeApi({ initial }))
    const panel = document.querySelector('.budget-panel') as HTMLElement
    expect(panel.querySelector('.budget-warning')).toBeTruthy()
    expect(panel.textContent).toContain('1 个项目没有金额')
  })

  it('shows in-stage completion, so a one-column funnel still says something', async () => {
    await renderPage(makeApi())
    const figure = document.querySelector('.stage-progress') as HTMLElement
    expect(figure).toBeTruthy()
    // Every gate row is present; a bucket with no project says so rather than
    // drawing a 0% bar that would read as "all failed".
    const rows = [...figure.querySelectorAll('.stage-progress-row')]
    expect(rows.length).toBeGreaterThanOrEqual(5)
    expect(figure.textContent).toContain('本阶段没有项目')
  })

  it('renders four radial coverage meters, one per dimension', async () => {
    await renderPage(makeApi())
    const meters = document.querySelectorAll('.radial')
    expect(meters).toHaveLength(4)
    expect([...meters].map((meter) => meter.getAttribute('aria-label')?.slice(0, 2))).toEqual(['目标', '证据', '客户', '下一'])
  })

  it('defaults to the card view and shows one card per project', async () => {
    await renderPage(makeApi())
    // Cards are the default: they answer "what needs me" better than rows.
    expect(document.querySelectorAll('.pcard').length).toBe(3)
    expect([...document.querySelectorAll('.pcard-name')].map((node) => node.textContent)).toContain('某某银行零信任试点')
    expect([...document.querySelectorAll('.pcard-name')].map((node) => node.textContent)).toContain('某某集团办公网改造')
    // Cards keep the table's order: company first, system second.
    expect([...document.querySelectorAll('.pcard-org')].map((node) => node.textContent)).toContain('人保财险 · 人保体系')
  })

  it('switches to the board view with one column per stage', async () => {
    await renderPage(makeApi())
    fireEvent.click(screen.getByRole('button', { name: '看板' }))
    await waitFor(() => expect(document.querySelectorAll('.pboard-column').length).toBeGreaterThanOrEqual(5))
    // Each project lands in exactly one column, so the board total is the list.
    expect(document.querySelectorAll('.pboard-card').length).toBe(3)
  })

  it('switches to the table view with the seven spec columns', async () => {
    await renderPage(makeApi())
    fireEvent.click(screen.getByRole('button', { name: '表格' }))
    await waitFor(() => expect(document.querySelectorAll('.project-row').length).toBe(3))
    const headers = [...document.querySelectorAll('.table-head th')].map((cell) => cell.textContent?.replace(/[↑↓]/g, '').trim())
    expect(headers).toEqual(['项目', '公司/体系', '阶段', '金额', '最新进展', '缺口', '操作'])
    // The company reads as the primary line and the system as the quiet one.
    const row = [...document.querySelectorAll('.project-row')].find((node) => node.textContent?.includes('某某银行零信任试点'))
    const cell = row?.querySelectorAll('td')[1]
    expect(cell?.querySelector('.project-org')?.textContent).toBe('人保财险')
    expect(cell?.querySelector('.project-org-sub')?.textContent).toBe('人保体系')
  })

  it('filters by search text across name, id and owner', async () => {
    await renderPage(makeApi())
    const box = screen.getByRole('searchbox') as HTMLInputElement
    fireEvent.change(box, { target: { value: '制造' } })
    await waitFor(() => expect(document.querySelectorAll('.pcard').length).toBe(1))
    expect([...document.querySelectorAll('.pcard-name')].map((node) => node.textContent)).toEqual(['某某制造产线安全接入'])
    fireEvent.change(box, { target: { value: 'POC-2026-002' } })
    await waitFor(() => expect(document.querySelectorAll('.pcard').length).toBe(1))
    expect([...document.querySelectorAll('.pcard-name')].map((node) => node.textContent)).toEqual(['某某集团办公网改造'])
  })

  it('filters by a stage chip and clears it again', async () => {
    await renderPage(makeApi())
    const chip = [...document.querySelectorAll('.filter-chip')].find((node) => node.textContent?.includes('G2 方案验证'))
    expect(chip).toBeTruthy()
    fireEvent.click(chip!)
    await waitFor(() => expect(document.querySelectorAll('.pcard').length).toBe(1))
    fireEvent.click(chip!)
    await waitFor(() => expect(document.querySelectorAll('.pcard').length).toBe(3))
  })

  it('shows an explicit empty state when the filters match nothing', async () => {
    await renderPage(makeApi())
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'zzzz-no-such-project' } })
    await waitFor(() => expect(screen.getByText('没有符合条件的项目')).toBeTruthy())
    fireEvent.click(screen.getByRole('button', { name: /清除筛选/ }))
    await waitFor(() => expect(document.querySelectorAll('.pcard').length).toBe(3))
  })

  it('moves the keyboard cursor with the arrow keys and opens with Enter', async () => {
    await renderPage(makeApi())
    const shell = document.querySelector('.wd-shell') as HTMLElement
    fireEvent.keyDown(shell, { key: 'ArrowDown' })
    await waitFor(() => expect(document.querySelectorAll('.pcard[data-selected="true"]').length).toBe(1))
    fireEvent.keyDown(shell, { key: 'Enter' })
    await waitFor(() => expect(document.querySelectorAll('.dt-header').length).toBe(1))
  })

  it('shows the latest progress of the newest entry', async () => {
    await renderPage(makeApi())
    expect(screen.getAllByText(/客户阶段同步/).length).toBeGreaterThan(0)
    expect(screen.getAllByText(/还没有进展/).length).toBeGreaterThan(0)
  })

  it('merges every blocker source into one list, grouped by project', async () => {
    await renderPage(makeApi())
    expect(screen.getByText('阻障')).toBeTruthy()

    // The panel groups by PROJECT, not by rule: the reader acts on a project.
    const groups = [...document.querySelectorAll('.blocker-group')]
    expect(groups.length).toBe(2)
    // The Host ranks globally, so POC-2026-003 (R11, priority 96) leads.
    expect(groups[0]?.textContent).toContain('某某制造产线安全接入')
    expect(groups[0]?.textContent).toContain('已达成但无下一步里程碑')
    expect(groups[0]?.getAttribute('data-level')).toBe('high')
    // POC-2026-002 carries BOTH a gap and the no-progress blocker.
    expect(groups[1]?.textContent).toContain('G0 必填未齐')
    expect(groups[1]?.textContent).toContain('无进展记录')
  })

  it('offers a filter chip per blocker source, with its own count', async () => {
    await renderPage(makeApi())
    const chips = [...document.querySelectorAll('.blocker-chip')]
    // "All" plus the two sources that actually have rows.
    expect(chips.length).toBe(3)
    expect(chips[0]?.getAttribute('data-active')).toBe('true')
    const bySource = chips.map((chip) => chip.getAttribute('data-source')).filter(Boolean)
    expect(bySource).toEqual(['gap', 'no-progress'])
    // The gap chip counts rows, not projects: two gap rows in the fixture.
    const gapChip = chips.find((chip) => chip.getAttribute('data-source') === 'gap')
    expect(gapChip?.querySelector('.blocker-chip-count')?.textContent).toBe('2')
  })

  it('narrows the blocker list to one source when its chip is pressed', async () => {
    await renderPage(makeApi())
    const noProgressChip = [...document.querySelectorAll('.blocker-chip')]
      .find((chip) => chip.getAttribute('data-source') === 'no-progress') as HTMLElement
    fireEvent.click(noProgressChip)
    // Only POC-2026-002 has no progress, so exactly one group remains.
    expect(document.querySelectorAll('.blocker-group').length).toBe(1)
    expect(document.querySelector('.blocker-group')?.textContent).toContain('无进展记录')
    // Pressing the same chip again clears the filter.
    fireEvent.click(noProgressChip)
    expect(document.querySelectorAll('.blocker-group').length).toBe(2)
  })

  it('states how many projects are blocked, not just how many rows', async () => {
    await renderPage(makeApi())
    expect(screen.getByText('2 / 3 个项目有阻障')).toBeTruthy()
  })

  it('shows the refresh timestamp once data exists', async () => {
    await renderPage(makeApi())
    expect(screen.getAllByText(/已刷新/).length).toBeGreaterThan(0)
  })
})

describe('refresh', () => {
  it('pulls on the header button and adopts the new snapshot', async () => {
    const initial = snapshot({ fetchedAt: null })
    const api = makeApi({ initial, refreshed: snapshot({ fetchedAt: '2026-11-05T05:00:00.000Z' }) })
    await renderPage(api)
    fireEvent.click(screen.getByRole('button', { name: '刷新' }))
    await waitFor(() => expect(api.refreshCalls).toBe(1))
    await waitFor(() => expect(screen.getByText('项目总览')).toBeTruthy())
  })

  it('shows a clear failure reason and a retry button when a pull fails', async () => {
    const api = makeApi({ initial: snapshot({ cacheReady: false, projects: [], gaps: [], stats: { total: 0, g0Passed: 0, inProgress: 0, amountTotalWan: 0, g0Complete: 0, awaitingCustomer: 0, succeeded: 0, stopped: 0 } }), failRefresh: '无法连接 github.com' })
    await renderPage(api)
    fireEvent.click(screen.getByRole('button', { name: '立即刷新' }))
    await waitFor(() => expect(screen.getByText(/拉取失败/)).toBeTruthy())
    // The dictionary maps the Host's stable code to localized copy.
    expect(screen.getAllByText(/无法连接 github\.com/).length).toBeGreaterThan(0)
    const retry = screen.getByRole('button', { name: '重试' })
    expect(retry).toBeTruthy()
    fireEvent.click(retry)
    await waitFor(() => expect(api.refreshCalls).toBe(2))
  })

  it('does not stack two concurrent pulls', async () => {
    const gate: { release: (() => void) | null } = { release: null }
    const api = {
      async list() { return snapshot() },
      async refresh() {
        api.calls += 1
        await new Promise<void>((resolve) => { gate.release = resolve })
        return { snapshot: snapshot(), outcome: { mode: 'clone' as const, durationMs: 1, finishedAt: '2026-11-05T04:00:00.000Z' } }
      },
      async detail() { return detail() },
      calls: 0,
    } as unknown as ClientApi & { calls: number }
    await renderPage(api)
    const button = screen.getByRole('button', { name: '刷新' })
    fireEvent.click(button)
    fireEvent.click(button)
    fireEvent.click(button)
    expect(api.calls).toBe(1)
    gate.release?.()
    await waitFor(() => expect(api.calls).toBe(1))
  })
})

describe('export form', () => {
  /**
   * jsdom implements neither object URLs nor downloads, and clicking an `<a
   * download>` in it logs "Not implemented: navigation". Both are browser
   * features the dialog legitimately uses, so they are stubbed for the duration
   * of this block rather than the dialog being reshaped to suit jsdom.
   */
  beforeAll(() => {
    Object.defineProperty(URL, 'createObjectURL', { value: vi.fn(() => 'blob:mock'), configurable: true, writable: true })
    Object.defineProperty(URL, 'revokeObjectURL', { value: vi.fn(), configurable: true, writable: true })
    HTMLAnchorElement.prototype.click = vi.fn()
  })

  it('renders both dialogs inside the styled shell scope', async () => {
    // Every rule in this plugin is scoped under `.wd-shell`. A dialog rendered as
    // a SIBLING of the shell therefore picks up none of them: `position: fixed`
    // never applies and the overlay lays out in the page flow at the bottom of
    // the document. jsdom cannot see the layout, but it can see the ancestor —
    // which is precisely the bug the real-browser check found.
    await renderPage(makeApi())
    fireEvent.click(screen.getByRole('button', { name: '导出表单' }))
    const dialog = document.querySelector('.modal-overlay') as HTMLElement
    expect(dialog).toBeTruthy()
    expect(dialog.closest('.wd-shell')).not.toBeNull()

    fireEvent.click(screen.getByRole('button', { name: /取消/ }))
    fireEvent.click(screen.getByRole('button', { name: '刷新设置' }))
    const settings = document.querySelector('.modal-overlay') as HTMLElement
    expect(settings.closest('.wd-shell')).not.toBeNull()
  })

  it('requires explicit selection when the export dialog shows several projects', async () => {
    await renderPage(makeApi())
    fireEvent.click(screen.getByRole('button', { name: '导出表单' }))
    const dialog = document.querySelector('.modal-wide') as HTMLElement
    expect(dialog).toBeTruthy()
    const rows = dialog.querySelectorAll('.export-row')
    expect(rows).toHaveLength(3)
    expect([...rows].every((row) => row.getAttribute('data-selected') === 'false')).toBe(true)
    expect(screen.getByRole('button', { name: '生成表单文件' })).toHaveProperty('disabled', true)
  })

  it('asks the Host for a fill form covering the selection', async () => {
    const api = makeApi()
    await renderPage(api)
    fireEvent.click(screen.getByRole('button', { name: '导出表单' }))
    const dialog = document.querySelector('.modal-wide') as HTMLElement
    // Check exactly one row. The other two must not appear in the request.
    const first = dialog.querySelector('.export-row-signature') ?? dialog.querySelectorAll('.export-row input')[0]
    fireEvent.click(first as HTMLElement)
    fireEvent.click(screen.getByRole('button', { name: '生成表单文件' }))
    await waitFor(() => expect(api.lastExport).toBeDefined())
    expect(api.lastExport?.mode).toBe('fill')
    expect(api.lastExport?.pocIds).toHaveLength(1)
  })

  it('does not export previously selected projects hidden by the stage filter', async () => {
    const api = makeApi()
    await renderPage(api)
    fireEvent.click(screen.getByRole('button', { name: '导出表单' }))
    fireEvent.click(screen.getByRole('button', { name: '全选' }))
    const filters = screen.getByRole('group', { name: '按阶段筛选' })
    fireEvent.click(within(filters).getByRole('button', { name: /^G2/ }))
    fireEvent.click(screen.getByRole('button', { name: '生成表单文件' }))
    await waitFor(() => expect(api.lastExport?.pocIds).toEqual(['POC-2026-001']))
  })

  /**
   * Capture what the dialog hands the browser as downloads.
   *
   * A batch is ONE download: a click may start a single automatic download, and
   * the rest of a loop over files is blocked by the browser's "automatic
   * downloads" permission — which reads as "only one project exported". So the
   * assertion is on the number of downloads, not just their names.
   */
  function captureDownloads(): { names: string[]; restore(): void } {
    const names: string[] = []
    const originalClick = HTMLAnchorElement.prototype.click
    HTMLAnchorElement.prototype.click = function capture(this: HTMLAnchorElement) {
      if (this.download !== '') names.push(this.download)
    }
    return { names, restore: () => { HTMLAnchorElement.prototype.click = originalClick } }
  }

  it('downloads a batch of projects as one archive', async () => {
    const api = makeApi()
    await renderPage(api)
    fireEvent.click(screen.getByRole('button', { name: '导出表单' }))
    const capture = captureDownloads()
    try {
      fireEvent.click(screen.getByRole('button', { name: '全选' }))
      fireEvent.click(screen.getByRole('button', { name: '生成表单文件' }))
      await waitFor(() => expect(capture.names).toHaveLength(1), { timeout: 3000 })
    } finally {
      capture.restore()
    }
    expect(capture.names).toEqual(['记录进展_2026-12-01.zip'])
  })

  it('downloads a single project as a plain html file', async () => {
    const api = makeApi()
    await renderPage(api)
    fireEvent.click(screen.getByRole('button', { name: '导出表单' }))
    const capture = captureDownloads()
    try {
      const row = [...document.querySelectorAll('.export-row')].find((item) => item.textContent?.includes('POC-2026-001'))
      fireEvent.click(row!.querySelector('input')!)
      fireEvent.click(screen.getByRole('button', { name: '生成表单文件' }))
      await waitFor(() => expect(capture.names).toHaveLength(1), { timeout: 3000 })
    } finally {
      capture.restore()
    }
    expect(capture.names).toEqual(['POC-2026-001.html'])
  })

  it('says a batch arrives as one zip before it is generated', async () => {
    const api = makeApi()
    await renderPage(api)
    fireEvent.click(screen.getByRole('button', { name: '导出表单' }))
    fireEvent.click(screen.getByRole('button', { name: '全选' }))
    expect(screen.getByText(/会下载 1 个 zip/)).toBeTruthy()
    void api
  })

  it('asks for a blank form when the new-project intent is chosen', async () => {
    // "Empty selection" used to mean "new project" implicitly. It is now an
    // explicit intent, because the same dialog also produces a one-screen
    // progress form and the two must not be confused.
    const api = makeApi()
    await renderPage(api)
    fireEvent.click(screen.getByRole('button', { name: '导出表单' }))
    fireEvent.click(screen.getByRole('button', { name: /新建项目/ }))
    fireEvent.click(screen.getByRole('button', { name: '生成表单文件' }))
    await waitFor(() => expect(api.lastExport).toBeDefined())
    expect(api.lastExport?.mode).toBe('blank')
    expect(api.lastExport?.pocIds).toEqual([])
  })

  it('maps the progress intent to a fill request', async () => {
    // The dialog's intent is UI state; only the derived mode reaches the wire.
    const api = makeApi()
    await renderPage(api)
    fireEvent.click(screen.getByRole('button', { name: '导出表单' }))
    fireEvent.click(screen.getByRole('button', { name: /记录进展/ }))
    fireEvent.click(screen.getByRole('button', { name: '全选' }))
    fireEvent.click(screen.getByRole('button', { name: '生成表单文件' }))
    await waitFor(() => expect(api.lastExport).toBeDefined())
    expect(api.lastExport?.mode).toBe('fill')
  })

  it('closes on a successful download', async () => {
    await renderPage(makeApi())
    fireEvent.click(screen.getByRole('button', { name: '导出表单' }))
    expect(document.querySelector('.modal-wide')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: '全选' }))
    fireEvent.click(screen.getByRole('button', { name: '生成表单文件' }))
    await waitFor(() => expect(document.querySelector('.modal-wide')).toBeNull())
  })
})

describe('refresh settings', () => {
  it('offers the four documented cadences and defaults to manual only', async () => {
    await renderPage(makeApi())
    fireEvent.click(screen.getByRole('button', { name: '刷新设置' }))
    const dialog = screen.getByRole('dialog', { name: '刷新设置' })
    expect(within(dialog).getByText('关闭（仅手动）')).toBeTruthy()
    expect(within(dialog).getByText('每 10 分钟')).toBeTruthy()
    expect(within(dialog).getByText('每 1 小时')).toBeTruthy()
    expect(within(dialog).getByText('自定义')).toBeTruthy()
    const checked = within(dialog).getAllByRole('radio').find((radio) => (radio as HTMLInputElement).checked)
    expect((checked as HTMLInputElement).value).toBe('off')
  })

  it('persists the chosen cadence to localStorage', async () => {
    await renderPage(makeApi())
    fireEvent.click(screen.getByRole('button', { name: '刷新设置' }))
    const dialog = screen.getByRole('dialog', { name: '刷新设置' })
    fireEvent.click(within(dialog).getByText('每 10 分钟'))
    fireEvent.click(within(dialog).getByRole('button', { name: '保存' }))
    expect(localStorage.getItem('work-dashboard.refreshInterval')).toBe('10m')
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('validates a custom minute count and rejects an out-of-range value', async () => {
    await renderPage(makeApi())
    fireEvent.click(screen.getByRole('button', { name: '刷新设置' }))
    const dialog = screen.getByRole('dialog', { name: '刷新设置' })
    fireEvent.click(within(dialog).getByText('自定义'))
    const input = within(dialog).getByRole('spinbutton') as HTMLInputElement
    fireEvent.change(input, { target: { value: '0' } })
    expect(within(dialog).getByText(/请输入 1–1440 之间的整数分钟数/)).toBeTruthy()
    expect((within(dialog).getByRole('button', { name: '保存' }) as HTMLButtonElement).disabled).toBe(true)
    fireEvent.change(input, { target: { value: '30' } })
    fireEvent.click(within(dialog).getByRole('button', { name: '保存' }))
    expect(localStorage.getItem('work-dashboard.refreshInterval')).toBe('custom')
    expect(localStorage.getItem('work-dashboard.customMinutes')).toBe('30')
  })

  it('restores the stored cadence on the next mount', async () => {
    localStorage.setItem('work-dashboard.refreshInterval', 'custom')
    localStorage.setItem('work-dashboard.customMinutes', '45')
    await renderPage(makeApi())
    fireEvent.click(screen.getByRole('button', { name: '刷新设置' }))
    const dialog = screen.getByRole('dialog', { name: '刷新设置' })
    const checked = within(dialog).getAllByRole('radio').find((radio) => (radio as HTMLInputElement).checked)
    expect((checked as HTMLInputElement).value).toBe('custom')
    expect((within(dialog).getByRole('spinbutton') as HTMLInputElement).value).toBe('45')
  })
})

describe('the scheduled refresh', () => {
  it('fires automatically on the configured cadence', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    localStorage.setItem('work-dashboard.refreshInterval', '10m')
    const api = makeApi()
    await renderPage(api)
    // The cadence is read after mount; the timer only starts once it is known.
    await waitFor(() => expect(document.querySelector('.page-footer')?.textContent).toContain('每 10 分钟'))
    vi.advanceTimersByTime(10 * 60_000)
    await waitFor(() => expect(api.refreshCalls).toBe(1))
  })

  it('does not fire when the cadence is off', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    const api = makeApi()
    await renderPage(api)
    vi.advanceTimersByTime(60 * 60_000)
    expect(api.refreshCalls).toBe(0)
  })

  it('stops the timer when the page unmounts', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    localStorage.setItem('work-dashboard.refreshInterval', '10m')
    const api = makeApi()
    await renderPage(api)
    await waitFor(() => expect(document.querySelector('.page-footer')?.textContent).toContain('每 10 分钟'))
    cleanup()
    vi.advanceTimersByTime(60 * 60_000)
    expect(api.refreshCalls).toBe(0)
  })

  it('reports a scheduled failure in the status bar without replacing the board', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    localStorage.setItem('work-dashboard.refreshInterval', '10m')
    const api = makeApi({ failRefresh: '无法连接 github.com' })
    await renderPage(api)
    await waitFor(() => expect(document.querySelector('.page-footer')?.textContent).toContain('每 10 分钟'))
    vi.advanceTimersByTime(10 * 60_000)
    await waitFor(() => expect(document.querySelector('.page-footer')?.textContent).toContain('定时刷新失败'))
    // The table is still there: a scheduled failure is a note, not a takeover.
    expect(screen.getByText('项目总览')).toBeTruthy()
  })
})

describe('detail page', () => {
  /** Open a project from the card view (the default). */
  function openProject(name: string): void {
    const card = [...document.querySelectorAll('.pcard')].find((node) => node.textContent?.includes(name))
    if (card === undefined) throw new Error(`no card for ${name}`)
    fireEvent.click(card)
  }

  it('opens from a card and shows the layered record', async () => {
    await renderPage(makeApi())
    openProject('某某制造产线安全接入')
    await waitFor(() => expect(document.querySelectorAll('.dt-header').length).toBe(1))
    // The design's fixed block set: the banner carries identity, then the two
    // columns hold commitments and the record, and next actions close the page.
    expect(screen.getAllByText('进展流').length).toBeGreaterThan(0)
    expect(screen.getAllByText('Gate 0 · 关键信息区').length).toBeGreaterThan(0)
    expect(screen.getAllByText('成功指标').length).toBeGreaterThan(0)
    expect(screen.getAllByText('验证场景').length).toBeGreaterThan(0)
    expect(screen.getAllByText('风险').length).toBeGreaterThan(0)
  })

  it('keeps the same two-column contract at every gate', async () => {
    // The page is deliberately NOT gate-adaptive any more. An earlier version
    // reordered and collapsed sections per gate, which put the scenario status —
    // the one thing a G3/G4 reader opens the page for — inside a folded block.
    // Commitments stay left, the record stays right, at every gate.
    await renderPage(makeApi())
    openProject('某某制造产线安全接入')
    await waitFor(() => expect(document.querySelectorAll('.dt-columns').length).toBe(1))
    const main = document.querySelector('.dt-col-main') as HTMLElement
    const side = document.querySelector('.dt-col-side') as HTMLElement
    expect(main).toBeTruthy()
    expect(side).toBeTruthy()

    const mainTitles = [...main.querySelectorAll('.dsec-title')].map((node) => node.textContent)
    expect(mainTitles).toContain('Gate 0 · 关键信息区')
    expect(mainTitles).toContain('成功指标')
    expect(mainTitles).toContain('验证场景')

    const sideTitles = [...side.querySelectorAll('.dsec-title')].map((node) => node.textContent)
    expect(sideTitles).toContain('基本信息')
    expect(sideTitles).toContain('进展流')
    expect(sideTitles).toContain('风险')
  })

  it('never hides the scenario status behind a collapsed section', async () => {
    // The regression this guards: a G3/G4 project whose scenarios are the point
    // of the page must show them without opening anything.
    await renderPage(makeApi())
    openProject('某某制造产线安全接入')
    await waitFor(() => expect(document.querySelectorAll('.plan-scenario').length).toBeGreaterThan(0))
    const rows = [...document.querySelectorAll('.plan-scenario')]
    // Every row carries a derived tone, and each one offers a way into layer two.
    expect(rows.every((row) => row.getAttribute('data-tone') !== null)).toBe(true)
    expect(document.querySelectorAll('.plan-scenario-open').length).toBe(rows.length)
    // Nothing is folded away: the old page had a "其他区块" collapse.
    expect(document.querySelectorAll('.dt-fold').length).toBe(0)
  })

  it('closes the page with the next actions, spanning both columns', async () => {
    await renderPage(makeApi())
    openProject('某某制造产线安全接入')
    // This fixture has an empty `outcome.business.milestone` and no progress
    // `next`, so the block must say so rather than disappear: R11 ("achieved,
    // nothing followed") is the ledger's highest-value gap, and a silently absent
    // section is how it goes unnoticed.
    await waitFor(() => expect(document.querySelectorAll('.dt-body').length).toBe(1))
    const titles = [...document.querySelectorAll('.dsec-title')].map((node) => node.textContent)
    expect(titles).toContain('下一步工作目标及计划')
    const block = [...document.querySelectorAll('.dsec')]
      .find((node) => node.querySelector('.dsec-title')?.textContent === '下一步工作目标及计划') as HTMLElement
    expect(block.textContent).toContain('还没有下一步')
    // It sits outside the two-column grid so it reads as the page's closing line.
    expect(block.closest('.dt-columns')).toBeNull()
  })

  it('shows the derived status of each criterion', async () => {
    await renderPage(makeApi())
    openProject('某某制造产线安全接入')
    await waitFor(() => expect(document.querySelectorAll('.plan-criteria').length).toBe(1))
    const pills = [...document.querySelectorAll('.plan-criterion-status .status-pill')]
    expect(pills.length).toBeGreaterThan(0)
    // A criterion with no derived status reads as unverified, never as blank:
    // an empty cell would be read as "fine".
    expect(pills.every((pill) => (pill.textContent ?? '').trim() !== '')).toBe(true)
  })

  it('shows the customer name, which the Host sends but the page used to drop', async () => {
    await renderPage(makeApi())
    openProject('某某制造产线安全接入')
    await waitFor(() => expect(document.querySelectorAll('.dsec').length).toBeGreaterThan(0))
    const basic = [...document.querySelectorAll('.dsec')]
      .find((node) => node.querySelector('.dsec-title')?.textContent === '基本信息') as HTMLElement
    expect(basic).toBeTruthy()
    // The three org fields, the people, and the amount all live together.
    expect(basic.textContent).toContain('人保寿险')
    expect(basic.textContent).toContain('人保体系')
    expect(basic.textContent).toContain('生产部')
    expect(basic.textContent).toContain('张三')
  })

  it('lifts the decision chain out of the G0 meter into basic info', async () => {
    await renderPage(makeApi())
    openProject('某某制造产线安全接入')
    await waitFor(() => expect(document.querySelectorAll('.dt-basic-decisions').length).toBe(1))
    const decisions = document.querySelector('.dt-basic-decisions') as HTMLElement
    expect(decisions.textContent).toContain('决策链')
    expect(decisions.textContent).toContain('生产部提需求')
    expect(decisions.textContent).toContain('测后决策')
    expect(decisions.textContent).toContain('采购')
  })

  it('says a missing decision chain is missing instead of rendering nothing', async () => {
    const record = detail()
    const blank: ProjectDetail = {
      ...record,
      gate0: { ...record.gate0, decisionChain: '', postPocDecision: '' },
    }
    await renderPage(makeApi({ detailRecord: blank }))
    openProject('某某制造产线安全接入')
    await waitFor(() => expect(document.querySelectorAll('.dt-basic-decisions').length).toBe(1))
    const decisions = document.querySelector('.dt-basic-decisions') as HTMLElement
    // An empty decision chain is the finding the G0 gate exists to surface, so
    // it must be stated, not silently omitted.
    expect(decisions.textContent).toContain('还没有写清谁拍板')
    expect(decisions.textContent).toContain('还没有写清测完之后')
  })

  it('renders Gate 0 as a card grid naming each question', async () => {
    await renderPage(makeApi())
    openProject('某某制造产线安全接入')
    await waitFor(() => expect(document.querySelectorAll('.g0-card').length).toBe(6))
    const cards = [...document.querySelectorAll('.g0-card')]
    // The six cells are the six G0 questions, not a five-cell completeness meter:
    // a meter could say how many were missing but not which one.
    const labels = cards.map((card) => card.querySelector('.g0-card-label')?.textContent)
    expect(labels).toContain('客户为什么测')
    expect(labels).toContain('项目流程/决策链')
    expect(labels).toContain('G0 Review')
    // Presence is visible per cell, so an unanswered question is identifiable.
    expect(cards.every((card) => card.getAttribute('data-present') !== null)).toBe(true)
  })

  it('marks an unanswered Gate 0 question instead of only counting it', async () => {
    const record = detail()
    await renderPage(makeApi({
      detailRecord: {
        ...record,
        summary: { ...record.summary, pocId: 'POC-2026-002', name: '某某集团办公网改造', stage: 'G0', stageLabel: 'G0-立项', closed: false },
        gate0: {
          ...record.gate0,
          complete: false,
          decisionChain: '',
          postPocDecision: '',
          missing: ['decision_chain', 'post_poc_decision'],
          checklist: [
            { field: 'why_customer', present: true, value: '办公网改造需求' },
            { field: 'why_us', present: true, value: '标杆客户' },
            { field: 'decision_chain', present: false, value: '' },
            { field: 'post_poc_decision', present: false, value: '' },
            { field: 'tech_owner', present: true, value: '王工' },
          ],
        },
      },
    }))
    openProject('某某集团办公网改造')
    await waitFor(() => expect(document.querySelectorAll('.g0-card[data-present="false"]').length).toBe(3))
    const missing = [...document.querySelectorAll('.g0-card[data-present="false"]')]
    // Each unanswered card says "缺失" rather than rendering a blank cell.
    expect(missing.every((card) => card.textContent?.includes('缺失'))).toBe(true)
  })

  it('shows the progress stream newest-first as compact rows', async () => {
    await renderPage(makeApi())
    openProject('某某制造产线安全接入')
    await waitFor(() => expect(document.querySelectorAll('.prog-item').length).toBe(2))
    const items = [...document.querySelectorAll('.prog-item')]
    expect(items[0]?.textContent).toContain('2026/11/01')
    expect(items[1]?.textContent).toContain('2026/09/01')
    // The row carries the change marker and the result line; the proof behind a
    // round belongs to the scenario drill-down, which is why this is a timeline
    // rather than a full card.
    expect(items[0]?.querySelector('.prog-change')).not.toBeNull()
    expect(items[0]?.querySelector('.prog-actual-line')?.textContent).toContain('客户验收通过')
  })

  it('cites scenarios by name on a progress row', async () => {
    await renderPage(makeApi())
    openProject('某某制造产线安全接入')
    await waitFor(() => expect(document.querySelectorAll('.prog-item').length).toBe(2))
    const newest = document.querySelectorAll('.prog-item')[0]!
    // The ledger stores `scn-01`; the timeline resolves it to words.
    expect(newest.querySelector('.prog-scope-row')?.textContent).toContain('产线设备远程运维')
  })

  it('shows an explicit empty state when a project has no progress yet', async () => {
    // The live ledger currently has 23 projects with `progress: []`, so this is
    // the state the user will actually meet first.
    await renderPage(makeApi({
      detailRecord: {
        ...detail(),
        progress: [],
        summary: { ...detail().summary, progressCount: 0, lastProgressDate: null, lastProgressSummary: '' },
      },
    }))
    openProject('某某制造产线安全接入')
    await waitFor(() => expect(screen.getByText('还没有进展记录')).toBeTruthy())
    expect(screen.getByText('第一次进展后，这里会显示完整时间线。')).toBeTruthy()
  })

  it('returns to the overview with the back button', async () => {
    await renderPage(makeApi())
    openProject('某某制造产线安全接入')
    await waitFor(() => expect(screen.getAllByRole('button', { name: '← 返回' }).length).toBeGreaterThan(0))
    fireEvent.click(screen.getAllByRole('button', { name: '← 返回' })[0]!)
    await waitFor(() => expect(document.querySelectorAll('.pcard').length).toBe(3))
  })

  it('leaves the detail page with Escape', async () => {
    await renderPage(makeApi())
    openProject('某某制造产线安全接入')
    await waitFor(() => expect(document.querySelectorAll('.dt-header').length).toBe(1))
    fireEvent.keyDown(document.querySelector('.wd-shell') as HTMLElement, { key: 'Escape' })
    await waitFor(() => expect(document.querySelectorAll('.pcard').length).toBe(3))
  })
})

describe('milestone 3 views', () => {
  it('opens the risk board with severity lanes', async () => {
    await renderPage(makeApi())
    const header = document.querySelector('.header-actions') as HTMLElement
    fireEvent.click(within(header).getByText('风险看板'))
    await waitFor(() => expect(document.querySelectorAll('.risk-row').length).toBe(3))
    // The board is grouped into lanes, so severity reads as a shape not a sort.
    const lanes = [...document.querySelectorAll('.risk-lane')]
    expect(lanes.length).toBeGreaterThanOrEqual(2)
    expect(lanes[0]?.textContent).toContain('高')
    const rows = [...document.querySelectorAll('.risk-row')]
    expect(rows[0]?.textContent).toContain('某某制造产线安全接入')
  })

  it('shows the risk severity distribution figure', async () => {
    await renderPage(makeApi())
    const header = document.querySelector('.header-actions') as HTMLElement
    fireEvent.click(within(header).getByText('风险看板'))
    await waitFor(() => expect(document.querySelectorAll('.segbar-seg').length).toBeGreaterThanOrEqual(3))
  })

  it('opens the global timeline newest-first with the silent projects listed', async () => {
    await renderPage(makeApi())
    const header = document.querySelector('.header-actions') as HTMLElement
    fireEvent.click(within(header).getByText('时间线'))
    await waitFor(() => expect(document.querySelectorAll('.tl-entry').length).toBe(2))
    const items = [...document.querySelectorAll('.tl-entry')]
    expect(items[0]?.textContent).toContain('2026/11/01')
    expect(items[1]?.textContent).toContain('2026/10/28')
    expect(screen.getAllByText(/某某集团办公网改造/).length).toBeGreaterThan(0)
  })

  it('marks a round with no evidence and no feedback explicitly', async () => {
    await renderPage(makeApi())
    const header = document.querySelector('.header-actions') as HTMLElement
    fireEvent.click(within(header).getByText('时间线'))
    await waitFor(() => expect(document.querySelectorAll('.tl-entry').length).toBe(2))
    expect(screen.getAllByText('无证据').length).toBeGreaterThan(0)
    expect(screen.getAllByText('无客户反馈').length).toBeGreaterThan(0)
  })
})

describe('bilingual copy', () => {
  it('renders the English dictionary when the locale is en', async () => {
    await renderPage(makeApi(), makeLocale('en'))
    // The shell identity sits in the eyebrow; the page title is the module name.
    expect(screen.getByText('Work Dashboard · read-only')).toBeTruthy()
    expect(screen.getAllByText('POC Operations').length).toBeGreaterThan(0)
    expect(screen.getAllByText('Portfolio view').length).toBeGreaterThan(0)
    // The detail page's own blocks translate too: the fixed block set is the same
    // in both locales, only the words change.
    // The API double only serves POC-2026-003's detail record.
    fireEvent.click([...document.querySelectorAll('.pcard')].find((card) => card.textContent?.includes('某某制造产线安全接入'))!)
    await waitFor(() => expect(document.querySelectorAll('.g0-card').length).toBe(6))
    const labels = [...document.querySelectorAll('.g0-card-label')].map((node) => node.textContent)
    // The G0 questions are the design's six cells; in English they must not fall
    // back to the Chinese dictionary or to raw field names.
    expect(labels).toContain('Why the customer tests')
    expect(labels).toContain('Process / decision chain')
    expect(screen.getAllByText('Success criteria').length).toBeGreaterThan(0)
  })
})

/** The `PocRecord` type is re-exported by the view module for renderer users. */
describe('module surface', () => {
  it('exports the page and the sidebar glyph', async () => {
    const shell = await import('../src/client/shell.jsx')
    expect(shell.WorkDashboardPage).toBeTypeOf('function')
    expect(shell.SidebarGlyph).toBeTypeOf('function')
    const record: PocRecord = { poc_id: 'x' }
    expect(record.poc_id).toBe('x')
  })
})
