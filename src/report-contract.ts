import { createHash } from 'node:crypto'
import { z } from 'zod'
import { roundEvidence } from './progress.js'
import type { PocRecord, ProgressLineRecord, ProgressRecord } from './types.js'

export const LEDGER_VERSION = '3.2'
export const REPORT_FORMAT = 'poc-report/1'
export const REPORT_DATA_ID = 'poc-return-data'
export const MAX_REPORT_BYTES = 4 * 1024 * 1024
export const MAX_REPORT_PROJECTS = 200
export const REPORT_ENUMS = {
  type: ['内部Review', '客户阶段同步', 'Checkpoint'],
  change: ['阶段推进', '场景新增', '目标调整', '证据补充', '风险出现', '风险解除', '无实质进展'],
  status: ['已完成', '进行中', '未开始', '延期', '取消'],
  evidence: ['文档', '截图', '数据', '邮件', '链接'],
  completion: ['0%', '25%', '50%', '75%', '100%'],
  system: ['人保体系', '国寿体系'],
  poc_type: ['AI安全', '保护AI', 'ACG', 'SDL', '虚拟化', '大体量项目'],
  risk: ['high', 'medium', 'low'],
} as const

const short = z.string().trim().min(1).max(500)
const narrative = z.string().trim().min(1).max(12_000)
const deadline = z.iso.date()
const uuid = z.uuid()
const newPlanId = z.templateLiteral(['plan-', uuid])
const previousPlanId = newPlanId.or(z.string().regex(/^legacy-[1-9]\d*$/))
export const projectId = z.string().trim().max(64).regex(/^POC-[A-Z0-9]+(?:-[A-Z0-9]+)*$/, '项目编号须形如 POC-001 或 POC-2026-001')
const sha = z.string().regex(/^[a-f0-9]{64}$/)
const stageNotes = z.array(z.strictObject({ stage: z.enum(['G0', 'G1', 'G2', 'G4']), text: narrative })).max(4)
const identity = z.strictObject({
  name: short, owner: short, company: short, tech_owner: short,
  system: z.enum(REPORT_ENUMS.system).optional(), department: short.optional(), sales: short.optional(),
  amount_wan: z.number().finite().nonnegative().optional(), poc_type: z.enum(REPORT_ENUMS.poc_type).optional(),
  exec_sponsor: short.optional(),
})
const gate0 = z.strictObject({
  why_customer: narrative, why_us: narrative, decision_chain: narrative, post_poc_decision: narrative,
  competitor: short.optional(),
})
const line = z.strictObject({
  plan_id: previousPlanId.optional(), title: short, status: z.enum(REPORT_ENUMS.status), actual: narrative,
  evidence: z.array(z.strictObject({ title: short, link: z.string().trim().min(1).max(2_000).optional(), type: z.enum(REPORT_ENUMS.evidence).optional() })).max(30).optional(),
  customer: z.strictObject({ synced_with: short.optional(), feedback: narrative.optional() }).optional(),
  scenario_ids: z.array(z.string().regex(/^scn-\d{2,3}$/)).max(100).optional(),
  criteria_ids: z.array(z.string().regex(/^cri-\d{2,3}$/)).max(100).optional(),
  completion: z.enum(REPORT_ENUMS.completion).optional(),
})
const round = z.strictObject({
  submission_id: uuid, date: deadline, type: z.enum(REPORT_ENUMS.type), change: z.enum(REPORT_ENUMS.change),
  lines: z.array(line).max(100),
  next_plans: z.array(z.strictObject({ id: newPlanId, goal: short, owner: short, deadline })).max(100),
})
const common = { format: z.literal(REPORT_FORMAT), ledger_version: z.literal(LEDGER_VERSION) }
export const reportSchema = z.discriminatedUnion('intent', [
  z.strictObject({ ...common, intent: z.literal('new'), changes: z.tuple([z.strictObject({
    poc_id: projectId, identity, gate0, round: round.optional(), stage_notes: stageNotes.optional(),
  })]) }),
  z.strictObject({ ...common, intent: z.literal('progress'), changes: z.array(z.strictObject({
    poc_id: projectId, base: sha, round, stage_notes: stageNotes.optional(),
  })).min(1).max(MAX_REPORT_PROJECTS) }),
])
export type Report = z.infer<typeof reportSchema>
export type ReportRound = z.infer<typeof round>
export type ReportLine = z.infer<typeof line>

export function readReport(input: string): Report {
  if (Buffer.byteLength(input, 'utf8') > MAX_REPORT_BYTES) throw new Error('回执文件过大（上限 4 MiB）')
  const source = input.trim()
  let json = source
  if (!source.startsWith('{')) {
    // Read only the exact inert data block emitted by the standalone generator.
    // No DOM, no evaluation, no file paths or operations from the attachment.
    const blocks = [...source.matchAll(/<script\s+type="application\/json"\s+id="poc-return-data"\s*>([^<]*)<\/script\s*>/gi)]
    if (blocks.length !== 1) throw new Error('未找到唯一的回传数据。请发送组员点「保存」后得到的表单文件，不能发原始空白表单。')
    json = blocks[0]![1]!
  }
  let data: unknown
  try { data = JSON.parse(json) } catch { throw new Error('回执数据不是有效 JSON') }
  const result = reportSchema.safeParse(data)
  if (!result.success) {
    const format = data && typeof data === 'object' && 'format' in data ? data.format : undefined
    if (format !== REPORT_FORMAT) throw new Error('此回执不是 3.2 新回传格式；请重新导出，按上轮计划填写。')
    throw new Error(result.error.issues.slice(0, 8).map((issue) => `${issue.path.join('.')}: ${issue.message}`).join('\n'))
  }
  return result.data
}

/** Stable by value rather than YAML formatting or key order; the real record is separate from the rendered subset. */
export function projectBase(project: PocRecord): string {
  return createHash('sha256').update(canonical(project)).digest('hex')
}

export function canonical(value: unknown): string {
  return JSON.stringify(value, (_key, item: unknown) => {
    if (!item || typeof item !== 'object' || Array.isArray(item)) return item
    return Object.fromEntries(Object.entries(item).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)))
  })
}

export function lastRound(project: PocRecord): ProgressRecord | undefined {
  return Array.isArray(project.progress) ? project.progress.at(-1) ?? undefined : undefined
}

export interface ReportPlan { id: string; goal: string; owner: string; deadline: string }
export function previousPlans(project: PocRecord): ReportPlan[] {
  const last = lastRound(project)
  if (!last) return []
  if (Array.isArray(last.next_plans)) return last.next_plans.flatMap((plan) => plan?.id && plan.goal
    ? [{ id: plan.id, goal: plan.goal, owner: plan.owner ?? '', deadline: plan.deadline ?? '' }] : [])
  const goal = last.next?.goal?.trim()
  if (!goal) return []
  const position = project.progress?.length ?? 1
  const seq = Number.isSafeInteger(last.seq) && (last.seq ?? 0) > 0 ? last.seq : position
  return [{ id: `legacy-${seq}`, goal, owner: last.next?.owner ?? '', deadline: last.next?.deadline ?? '' }]
}

/** Stable report-derived read data. Never treat colleague-reported status as a review verdict. */
export function structuredSummary(roundRecord: ProgressRecord): string {
  return (roundRecord.lines ?? []).map((item) => `${item.title}（${item.status}）：${item.actual}`).join('\n')
}

// ---------------------------------------------------------------------------
// The project dossier the export embeds
// ---------------------------------------------------------------------------

/**
 * What the colleague needs to read before answering this round.
 *
 * The export used to carry only the previous plan, so a form opened as a blank
 * grid attached to nothing: the person filling it in had no way to know what the
 * project was for, what had already been tried, or what was still missing. This
 * projection is the whole project, flattened for a page that has no ledger and
 * no network.
 *
 * It is a **snapshot**, taken at export time, and strictly read-only. Every
 * field is already resolved to a string or a plain object — the page must never
 * reach back into `PocRecord`, because the record is not in the file.
 *
 * Deliberate shape choices:
 *
 * - `text` fields keep `''` for "not filled" instead of being omitted. The page
 *   renders "台账未填写" from the empty string; a missing key would force the
 *   page to invent a reason it cannot know.
 * - `rounds` is capped by the caller, not here. The projection reports every
 *   round it was given plus `roundTotal`, so the page can say "还有 N 轮未展开".
 */
export interface DossierRound {
  seq: string
  date: string
  type: string
  change: string
  /** `实测 91.2% …` — the round's own words, already joined. */
  actual: string
  /**
   * Structured lines when the round has them, else `[]`. Customer feedback is
   * carried per line because that is where the report payload puts it: a 3.2
   * round may have a different conversation on every work item, and the ledger
   * forbids round-level mirrors of line facts.
   */
  lines: Array<{ title: string; status: string; actual: string; customer: string }>
  completion: string
  evidenceCount: number
  /** `scn-01 · cri-02`, or `''`. */
  ids: string
  customer: string
}

export interface DossierProject {
  pocId: string
  name: string
  stage: string
  status: string
  owner: string
  company: string
  department: string
  system: string
  sales: string
  techOwner: string
  execSponsor: string
  amountWan: string
  pocType: string
  /** Whole days in the current stage; `null` when the ledger has no `stage_since`. */
  daysInStage: number | null
  /** `已导出的那一刻`, `''` when never fetched. */
  stageSince: string
  g0Conclusion: string
  g0Complete: boolean
  gate0: {
    whyCustomer: string
    whyUs: string
    decisionChain: string
    postPocDecision: string
    competitor: string
    /** Field keys still empty, in schema order: `['decision_chain', …]`. */
    missing: string[]
  }
  plan: {
    customerPain: string
    expectedRecognition: string
    ourEdge: string
    timelineStart: string
    timelineEnd: string
    criteria: Array<{ id: string; name: string; metric: string; status: string }>
    scenarios: Array<{ id: string; name: string; goal: string; status: string; evidenceCount: number }>
    risks: Array<{ name: string; level: string; mitigation: string }>
  }
  /** Newest first, already capped. */
  rounds: DossierRound[]
  /** How many rounds the ledger holds, for the "还有 N 轮" line. */
  roundTotal: number
  outcome: {
    achievement: string
    proved: string
    recognized: string
    nextBusiness: string
    overall: string
  }
  /** Derived counters the "现在卡在哪" row shows. */
  gaps: {
    stalled: boolean
    stalledDays: number | null
    unverifiedCriteria: number
    g0Missing: number
    pendingPlans: number
  }
}

const one = (value: unknown): string => (typeof value === 'string' ? value.trim() : '')

/** Join the parts of a round that a reader can use, skipping the empties. */
function roundCustomer(entry: ProgressRecord): string {
  const synced = one(entry.customer?.synced_with)
  const feedback = one(entry.customer?.feedback)
  const recognition = one(entry.customer?.recognition)
  if (!synced && !feedback && !recognition) return ''
  const who = synced ? `已同步 ${synced}` : '已同步'
  const said = feedback || recognition
  return said ? `${who} · ${said}` : who
}

function roundIds(entry: ProgressRecord): string {
  const list = [...(entry.scenario_ids ?? []), ...(entry.criteria_ids ?? [])].map(one).filter((id) => id !== '')
  return list.join(' · ')
}

/** One line's customer conversation as one sentence, or `''`. */
function lineCustomer(line: ProgressLineRecord): string {
  const synced = one(line.customer?.synced_with)
  const feedback = one(line.customer?.feedback)
  const recognition = one(line.review?.recognition)
  if (!synced && !feedback && !recognition) return ''
  const who = synced ? `已同步 ${synced}` : '已同步'
  const said = feedback || recognition
  return said ? `${who} · ${said}` : who
}

/** Every scenario/criterion the round's lines touched, once each. */
function lineIds(lines: ProgressLineRecord[]): string {
  const ids: string[] = []
  for (const line of lines) {
    for (const id of [...(line.scenario_ids ?? []), ...(line.criteria_ids ?? [])]) {
      const value = one(id)
      if (value !== '' && !ids.includes(value)) ids.push(value)
    }
  }
  return ids.join(' · ')
}

/** Flatten one round for the dossier list. */
export function dossierRound(entry: ProgressRecord): DossierRound {
  const seq = Number.isSafeInteger(entry.seq) && (entry.seq ?? 0) > 0 ? String(entry.seq) : ''
  const records = Array.isArray(entry.lines) ? entry.lines : []
  const lines = records.map((line) => ({
    title: one(line.title),
    status: one(line.status),
    actual: one(line.actual),
    customer: lineCustomer(line),
  }))
  return {
    seq,
    date: one(entry.date),
    type: one(entry.type),
    change: one(entry.change),
    actual: structuredSummary(entry) || one(entry.actual),
    lines,
    completion: one(entry.completion),
    // 3.2 rounds keep evidence and links on their lines; the round-level mirrors
    // are forbidden by the ledger contract, so reading them showed 0 forever.
    evidenceCount: roundEvidence(entry).length,
    ids: records.length ? lineIds(records) : roundIds(entry),
    // Round-level customer only exists on legacy (3.1) rounds. On 3.2 rounds the
    // conversation belongs to each line and the page prints it there.
    customer: records.length ? '' : roundCustomer(entry),
  }
}

/**
 * Build the read-only dossier embedded in every progress form.
 *
 * `recentRounds` is the caller's cap. Two is the default the user chose: enough
 * to see what was promised and what happened, few enough that a project with
 * forty rounds still opens instantly.
 */
export function buildDossier(
  project: PocRecord,
  summary: { daysInStage: number | null; stageSince: string; g0Conclusion: string; g0Complete: boolean; unverifiedCriteria: number },
  recentRounds = 2,
): DossierProject {
  const org = project.org ?? {}
  const gate0 = project.gate0 ?? {}
  const plan = project.plan ?? {}
  const outcome = project.outcome ?? {}
  const progress = Array.isArray(project.progress) ? project.progress : []
  const criteria = (plan.criteria ?? []).map((item) => ({
    id: one(item?.id),
    name: one(item?.name),
    metric: [one(item?.metric), one(item?.target) ? `目标 ${one(item?.target)}` : ''].filter((part) => part !== '').join(' · '),
    status: one(item?.status),
  }))
  const scenarios = (plan.scenarios ?? []).map((item) => ({
    id: one(item?.id),
    name: one(item?.name),
    goal: one(item?.goal),
    status: one(item?.status),
    evidenceCount: typeof item?.evidence_count === 'number' ? item.evidence_count : 0,
  }))
  const missing = (Array.isArray(gate0.missing) ? gate0.missing : [])
    .map(one)
    .filter((field) => field !== '')
  const nextPlans = previousPlans(project)
  const rounds = progress.slice(-recentRounds).reverse().map(dossierRound)
  return {
    pocId: one(project.poc_id),
    name: one(project.name),
    stage: one(project.stage),
    status: one(project.status),
    owner: one(project.owner),
    company: one(org.company),
    department: one(org.department),
    system: one(org.system),
    sales: one(project.sales),
    techOwner: one(project.tech_owner),
    execSponsor: one(project.exec_sponsor),
    amountWan: typeof project.amount_wan === 'number' && Number.isFinite(project.amount_wan) ? String(project.amount_wan) : '',
    pocType: one(project.poc_type),
    daysInStage: summary.daysInStage,
    stageSince: summary.stageSince,
    g0Conclusion: summary.g0Conclusion,
    g0Complete: summary.g0Complete,
    gate0: {
      whyCustomer: one(gate0.why_customer),
      whyUs: one(gate0.why_us),
      decisionChain: one(gate0.decision_chain),
      postPocDecision: one(gate0.post_poc_decision),
      competitor: one(gate0.competitor),
      missing,
    },
    plan: {
      customerPain: one(plan.customer_pain),
      expectedRecognition: one(plan.expected_recognition),
      ourEdge: one(plan.our_edge),
      timelineStart: one(plan.timeline?.start),
      timelineEnd: one(plan.timeline?.end),
      criteria,
      scenarios,
      risks: (plan.risks ?? []).map((item) => ({
        name: one(item?.name),
        level: one(item?.level),
        mitigation: one(item?.mitigation),
      })),
    },
    rounds,
    roundTotal: progress.length,
    outcome: {
      achievement: one(outcome.achievement),
      proved: one(outcome.conclusion?.proved),
      recognized: one(outcome.conclusion?.recognized),
      nextBusiness: one(outcome.conclusion?.next_business),
      overall: one(outcome.overall),
    },
    gaps: {
      stalled: summary.daysInStage !== null && summary.daysInStage > 14,
      stalledDays: summary.daysInStage,
      unverifiedCriteria: summary.unverifiedCriteria,
      g0Missing: missing.length,
      pendingPlans: nextPlans.length,
    },
  }
}
