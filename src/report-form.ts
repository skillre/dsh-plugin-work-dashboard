import { randomUUID } from 'node:crypto'
import { lastRound, MAX_REPORT_PROJECTS, previousPlans, projectBase, projectId, REPORT_ENUMS } from './report-contract.js'
import type { DossierProject } from './report-contract.js'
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

/**
 * Build one collection form.
 *
 * `dossier` is the project's read-only second page. It is optional because the
 * two callers differ: the Host always has the ledger and passes it, while a
 * blank new-project form has no project to describe. A `null` dossier is also
 * legal — the page then shows "档案暂不可用" rather than a half-rendered one.
 */
export function buildReportHtml(
  intent: 'new' | 'progress',
  records: readonly PocRecord[],
  now = new Date(),
  dossier: DossierProject | null = null,
): string {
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
  const today = calendarDate(now)
  return `<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; form-action 'none'; base-uri 'none'">
<title>${title}</title><style>${REPORT_STYLE}</style></head><body>
<main id="app" class="rp-app"></main><noscript>请下载文件，用启用了 JavaScript 的浏览器打开。无需联网。</noscript>
<script type="application/json" id="poc-report-input">${scriptJSON({ intent, today, form_id: randomUUID(), exported_at: exportedAt(now), projects, dossier, enums: REPORT_ENUMS })}</script>
<script id="poc-form-script">${REPORT_PAGE_SCRIPT.replace(/<\/script/gi, '<\\/script')}</script>
</body></html>`
}

/**
 * The moment the snapshot was taken, printed on both pages.
 *
 * The dossier is a snapshot, so it has to say when it was taken — otherwise a
 * form re-opened a month later presents stale facts as current. Rendered in
 * Asia/Shanghai because every project in this ledger is reported from there.
 */
function exportedAt(now: Date): string {
  const parts = new Intl.DateTimeFormat('zh-CN', {
    timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hour12: false,
  }).formatToParts(now)
  const get = (kind: string): string => parts.find((part) => part.type === kind)?.value ?? ''
  return `${get('year')}-${get('month')}-${get('day')} ${get('hour')}:${get('minute')}`
}

/**
 * One part of a download name: readable, but never path-like.
 *
 * The file is forwarded over 企业微信 and re-opened on machines this code has
 * never seen, so a `/`, a `:` or a leading `.` would make it unsaveable or
 * hidden. Chinese characters are kept: the colleague recognises the project by
 * name, not by `POC-001`.
 */
function fileNamePart(value: string, fallback: string): string {
  const cleaned = value
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/[\\/:*?"<>|]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^\.+/, '')
    .trim()
    .slice(0, 32)
  return cleaned === '' ? fallback : cleaned
}

/**
 * The suggested download name for one form file.
 *
 * `项目名称_负责人` is the part the recipient reads in a chat list of files, so
 * it comes first; the intent and the date make two exports of the same project
 * distinguishable without opening either.
 */
export function reportFileName(
  intent: 'new' | 'progress',
  project: { name?: string; owner?: string; pocId?: string } | null,
  now = new Date(),
): string {
  const date = calendarDate(now)
  if (intent === 'new' || project === null) return `新建项目_${date}.html`
  const name = fileNamePart(project.name ?? '', project.pocId ?? '未命名项目')
  const owner = fileNamePart(project.owner ?? '', '未填负责人')
  return `${name}_${owner}_记录进展_${date}.html`
}

/**
 * One download name per project, made unique inside this batch.
 *
 * Two projects may legitimately share a name and an owner; without a suffix the
 * second download would silently replace the first in the recipient's folder.
 */
export function reportFileNames(
  intent: 'new' | 'progress',
  projects: readonly { name?: string; owner?: string; pocId?: string }[],
  now = new Date(),
): string[] {
  if (intent === 'new') return [reportFileName('new', null, now)]
  const used = new Set<string>()
  return projects.map((project) => {
    const base = reportFileName('progress', project, now)
    let name = base
    for (let copy = 2; used.has(name); copy += 1) name = base.replace(/\.html$/, `_${copy}.html`)
    used.add(name)
    return name
  })
}

/**
 * The download name of a multi-project batch.
 *
 * A batch travels as ONE archive because browsers allow a single automatic
 * download per click: the second `<a download>` in the same gesture is blocked
 * (or silently dropped) unless the user grants "multiple downloads" for the
 * origin, which is a permission prompt most people never notice. One archive is
 * one download, so every selected project actually arrives. Inside it the files
 * are still one form per project.
 */
export function reportArchiveName(now = new Date()): string {
  return `记录进展_${calendarDate(now)}.zip`
}
