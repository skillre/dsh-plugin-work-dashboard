import { createHash } from 'node:crypto'
import { z } from 'zod'
import type { PocRecord, ProgressRecord } from './types.js'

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
    if (blocks.length !== 1) throw new Error('未找到唯一的回传数据。请发送填写后「生成回传文件」下载的新版 HTML，不能发原始空白表单。')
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
