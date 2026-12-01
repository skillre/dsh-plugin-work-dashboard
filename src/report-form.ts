import { randomUUID } from 'node:crypto'
import { lastRound, MAX_REPORT_PROJECTS, previousPlans, projectBase, projectId, REPORT_ENUMS } from './report-contract.js'
import { canReportProgress } from './progress.js'
import { REPORT_PAGE_SCRIPT } from './report-page.js'
import { REPORT_STYLE } from './report-style.js'
import type { PocRecord } from './types.js'

const scriptJSON = (value: unknown): string => JSON.stringify(value)
  .replace(/</g, '\\u003c').replace(/>/g, '\\u003e').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029')

function calendarDate(now: Date): string {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(now)
  return ['year', 'month', 'day'].map((kind) => parts.find((part) => part.type === kind)?.value).join('-')
}

export function buildReportHtml(intent: 'new' | 'progress', records: readonly PocRecord[], now = new Date()): string {
  if (records.length > MAX_REPORT_PROJECTS) throw new Error(`最多可导出 ${MAX_REPORT_PROJECTS} 个项目`)
  if (intent === 'progress') {
    const closed = records.find((project) => !canReportProgress(project.stage, project.status))
    if (closed) throw new Error(`${closed.poc_id ?? ''} 已结束，不能导出记录进展表单`)
  }
  const title = intent === 'new' ? '新建项目 · POC 工作表' : '记录进展 · POC 工作表'
  const projects = intent === 'new' ? [] : records.map((project) => ({
    poc_id: projectId.parse(project.poc_id), name: project.name ?? '', stage: project.stage ?? '', status: project.status ?? '',
    owner: project.owner ?? '', company: project.org?.company ?? '', base: projectBase(project),
    previous_date: lastRound(project)?.date ?? '', round_count: project.progress?.length ?? 0,
    previous_plans: previousPlans(project),
    scenarios: (project.plan?.scenarios ?? []).flatMap((item) => item.id && /^scn-\d{2,3}$/.test(item.id) ? [{ id: item.id, name: item.name ?? item.id }] : []),
    criteria: (project.plan?.criteria ?? []).flatMap((item) => item.id && /^cri-\d{2,3}$/.test(item.id) ? [{ id: item.id, name: item.name ?? item.id }] : []),
  }))
  return `<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; form-action 'none'; base-uri 'none'">
<title>${title}</title><style>${REPORT_STYLE}</style></head><body>
<main id="app" class="rp-app"></main><noscript>请下载文件，用启用了 JavaScript 的浏览器打开。无需联网。</noscript>
<script type="application/json" id="poc-report-input">${scriptJSON({ intent, today: calendarDate(now), form_id: randomUUID(), projects, enums: REPORT_ENUMS })}</script>
<script>${REPORT_PAGE_SCRIPT.replace(/<\/script/gi, '<\\/script')}</script>
</body></html>`
}

export function reportFileName(intent: 'new' | 'progress', ids: readonly string[], now = new Date()): string {
  const subject = intent === 'new' ? '新建项目' : ids.length === 1 && projectId.safeParse(ids[0]).success ? ids[0] : `${ids.length}个项目`
  return `poc-${intent}-${subject}-${calendarDate(now)}.html`
}
