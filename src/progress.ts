import type { ProgressLineRecord, ProgressRecord, ProgressView } from './types.js'

const clean = (value: unknown): string => typeof value === 'string' ? value.trim() : ''
/** Both export and import must agree which projects accept new progress. */
export function canReportProgress(stage: unknown, status: unknown): boolean {
  return clean(stage).toLowerCase() !== 'closed' && !['已关闭', '已取消'].includes(clean(status))
}

export const structuredLines = (round: ProgressRecord | null | undefined): ProgressLineRecord[] | undefined =>
  Array.isArray(round?.lines) ? round.lines.filter((item) => item && typeof item === 'object') : undefined

export const roundActual = (round: ProgressRecord): string =>
  structuredLines(round)?.map((item) => `${clean(item.title)}（${clean(item.status)}）：${clean(item.actual)}`).join('\n') ?? clean(round.actual)

export const roundEvidence = (round: ProgressRecord | null | undefined) =>
  structuredLines(round)?.flatMap((line) => Array.isArray(line.evidence) ? line.evidence : []) ?? (Array.isArray(round?.evidence) ? round.evidence : [])

/** Project one linked item at a time to retain evidence/review attribution in the scenario pane. */
export function scenarioRoundViews(view: ProgressView, scenarioId: string): ProgressView[] {
  if (!view.lines) return view.scenarioIds.includes(scenarioId) ? [view] : []
  return view.lines.filter((line) => line.scenario_ids?.includes(scenarioId)).map((line) => ({
    ...view, goal: clean(line.title), actual: clean(line.actual), completion: clean(line.completion),
    scenarioIds: line.scenario_ids ?? [], criteriaIds: line.criteria_ids ?? [],
    evidence: (line.evidence ?? []).map((item) => ({ title: clean(item.title), link: clean(item.link), type: clean(item.type) })),
    customer: { syncedWith: clean(line.customer?.synced_with), feedback: clean(line.customer?.feedback), recognition: clean(line.review?.recognition) },
    gate3_1: clean(line.review?.gate3_1), gate3_2: clean(line.review?.gate3_2),
  }))
}
