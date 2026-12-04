/**
 * Host entry of the work dashboard.
 *
 * Ownership split: this half owns the disposable git cache, the YAML parse and
 * the gap scan, and exposes them through one Connection route; the Client half
 * owns only view state (which page, which project, the refresh cadence).
 *
 * Everything registered here belongs to this plugin's Fiber, so stopping or
 * updating the row releases the route and the cache lifetime with no residue.
 *
 * The cache is wiped at mount, per the specification: the repository on GitHub
 * is the only truth, and a stale local copy must never be mistaken for it.
 */

import type { Context } from '@deepseek-ai/cordis'
import { homedir } from 'node:os'
import YAML from 'yaml'
import { resolveConfig, expandHome, remoteUrlFor } from './config.js'
import type { WorkDashboardConfig } from './config.js'
import { PocStore } from './store.js'
import { RepoCache, RepoError, assertSafeCacheRoot } from './repo.js'
import { buildRiskBoard } from './risks.js'
import { buildGlobalTimeline } from './timeline.js'
import { text } from './gap.js'
import { canReportProgress } from './progress.js'
import { buildDossier } from './report-contract.js'
import type { DossierProject } from './report-contract.js'
import { buildReportHtml, reportArchiveName, reportFileName, reportFileNames } from './report-form.js'
import { registerBundledSkills } from './skill.js'
import { createExecuteRoute } from './transport.js'
import type { ConsoleActions, HostConnection } from './transport.js'
import type { ExportFormResult, GlobalTimeline, PocRecord, RiskBoard } from './types.js'

export { resolveConfig }
export { Config } from './config.js'
export const name = 'skillre-work-dashboard'

/**
 * Required services. `connection` provides the authenticated Client route; it
 * is a hard dependency so a profile without it fails loudly instead of mounting
 * a board that can never be reached.
 */
export const inject = ['connection']

/** Read an optional Cordis service without declaring it required. */
function service<T>(ctx: Context, key: string): T | undefined {
  return ctx.get(key) as T | undefined
}

/** The console facade the route dispatches onto. */
export interface DashboardRuntime extends ConsoleActions {
  /** Wipe the cache (mount) and resolve the store. */
  prepare(): Promise<void>
}

/** Build the runtime around one resolved configuration. */
export function createRuntime(config: WorkDashboardConfig, options: { home?: string; now?: () => Date } = {}): DashboardRuntime {
  const home = options.home ?? homedir()
  const cacheRoot = assertSafeCacheRoot(expandHome(config.cacheRoot, home), home)
  const now = options.now ?? (() => new Date())
  const remoteUrl = remoteUrlFor(config)
  const cache = new RepoCache({
    cacheRoot,
    repository: config.repository,
    branch: config.defaultBranch,
    remoteUrl,
    cloneTimeoutMs: config.cloneTimeoutMs,
    fetchTimeoutMs: config.fetchTimeoutMs,
  })
  const store = new PocStore(cache, { now, stallDays: config.stallDays })

  let prepared: Promise<void> | null = null

  /**
   * Load the records, treating a cold cache as an EMPTY ledger.
   *
   * The board, the risk board and the timeline are all reachable before the
   * first Refresh; "no data yet" is the honest answer there, so a missing clone
   * (or a repository without `projects/`) yields no records rather than an error.
   */
  const loadOrEmpty = async (): Promise<PocRecord[]> => {
    try {
      return (await store.load()).records
    } catch (error) {
      if (error instanceof RepoError && (error.code === 'no-projects' || error.code === 'not-found')) return []
      throw error
    }
  }


  /**
   * The read-only dossier for one project, for the form's second page.
   *
   * `detail()` already computes the summary, the derived scenario/criteria
   * statuses and the gap scan the dossier shows, so this reads it rather than
   * re-deriving them: a second derivation would be a second answer to the same
   * question, and the two would drift.
   *
   * A project whose detail cannot be built still gets a form — the dossier is
   * context, and missing context must not block recording progress. `null` makes
   * the page render its "档案暂不可用" state instead of failing the export.
   */
  const dossierFor = async (record: PocRecord): Promise<DossierProject | null> => {
    try {
      const detail = await store.detail(text(record.poc_id))
      if (!detail) return null
      const achieved = detail.plan.criteria.filter((criterion) => criterion.status === '已达成').length
      return buildDossier(record, {
        daysInStage: detail.summary.daysInStage,
        stageSince: detail.summary.stageSince ?? '',
        g0Conclusion: detail.summary.g0Conclusion,
        g0Complete: detail.summary.g0Complete,
        unverifiedCriteria: detail.plan.criteria.length - achieved,
      })
    } catch {
      return null
    }
  }

  return {
    async prepare() {
      prepared ??= cache.prepare()
      return prepared
    },
    async snapshot() {
      await this.prepare()
      return store.snapshot()
    },
    async refresh() {
      await this.prepare()
      const outcome = await cache.refresh()
      return { snapshot: await store.snapshot(), outcome }
    },
    async detail(pocId) {
      await this.prepare()
      return store.detail(pocId)
    },
    async risks(): Promise<RiskBoard> {
      await this.prepare()
      return buildRiskBoard(await loadOrEmpty(), { now: now(), stallDays: config.stallDays })
    },
    async timeline(): Promise<GlobalTimeline> {
      await this.prepare()
      return buildGlobalTimeline(await loadOrEmpty(), { stallDays: config.stallDays })
    },
    /**
     * Build one collection form per project.
     *
     * `blank` is the new-project form and ignores the ids. `fill` selects the
     * named projects; an id that matches nothing is simply absent from the form
     * rather than an error, because a stale browser tab holding an id that was
     * renamed in the ledger should still produce the projects it can.
     *
     * Each project gets its own document: the export is handed to different
     * owners, so a merged file would have to be split again before anyone could
     * fill it in. Two projects that happen to share a name and an owner get a
     * numeric suffix instead of overwriting each other in the download folder.
     */
    async exportForm(mode, pocIds): Promise<ExportFormResult> {
      await this.prepare()
      const stamp = now()
      if (mode === 'blank') {
        return {
          files: [{ html: buildReportHtml('new', [], stamp), fileName: reportFileName('new', null, stamp), projectCount: 0, pocId: null }],
          fileCount: 1,
          projectCount: 0,
          archiveName: null,
        }
      }
      const wanted = new Set(pocIds)
      const records = (await loadOrEmpty()).filter((record) => wanted.has(text(record.poc_id)))
      if (records.length === 0) throw new RepoError('unknown-project', '没有匹配的项目，请刷新列表后重试。', {})
      const ended = records.find((record) => !canReportProgress(record.stage, record.status))
      if (ended) throw new RepoError('unknown-project', `${text(ended.poc_id)} 已结束，不能导出记录进展表单。`, { pocId: text(ended.poc_id) })
      const names = reportFileNames('progress', records.map((record) => ({
        name: text(record.name), owner: text(record.owner), pocId: text(record.poc_id),
      })), stamp)
      // Build the dossier before mapping: `map` cannot await, and a project's
      // dossier must be ready when its document is assembled.
      const dossiers = await Promise.all(records.map((record) => dossierFor(record)))
      const files = records.map((record, index) => ({
        html: buildReportHtml('progress', [record], stamp, dossiers[index] ?? null),
        fileName: names[index] ?? '记录进展.html',
        projectCount: 1,
        pocId: text(record.poc_id),
      }))
      return {
        files,
        fileCount: files.length,
        projectCount: records.length,
        archiveName: files.length > 1 ? reportArchiveName(stamp) : null,
      }
    },
  }
}

export function apply(ctx: Context, rawConfig: Partial<WorkDashboardConfig> = {}): void {
  const config = resolveConfig(rawConfig)
  const connection = service<HostConnection>(ctx, 'connection')
  if (!connection?.fetch?.register) throw new Error('work dashboard requires the current DSH Connection exact Fetch-route registry.')

  const runtime = createRuntime(config)

  // The three POC skills ship inside this package, so installing the dashboard
  // is what publishes them and uninstalling is what removes them. Registration
  // is optional-service and best-effort: a profile without a skill registry
  // still gets the board (see src/skill.ts).
  registerBundledSkills(ctx)

  // The wipe runs once, on mount. It is not awaited here — a filesystem failure
  // must not abort the Fiber — but it is logged once and then surfaces on the
  // first request through the shared `prepared` promise.
  runtime.prepare().catch((error: unknown) => {
    ctx.logger?.error?.(`work-dashboard: cache preparation failed: ${error instanceof Error ? error.message : String(error)}`)
  })

  ctx.effect(
    () => () => {
      // The cache is a plain directory that the next mount wipes anyway; the
      // effect exists so the Fiber owns the runtime's lifetime explicitly.
      void runtime
    },
    'skillre-work-dashboard cache lifetime',
  )

  ctx.effect(
    () =>
      connection.fetch.register(
        createExecuteRoute(async () => runtime, {
          onInternalError(error: unknown) {
            const detail = error instanceof Error ? `${error.name}: ${error.message}\n${error.stack ?? ''}` : String(error)
            ctx.logger?.error?.(`work-dashboard: request failed internally: ${detail}`)
            // Also surface it on the Host stderr: a DSH deployment may not route
            // `ctx.logger` to a place the operator looks at.
            process.stderr.write(`[work-dashboard] internal error: ${detail}\n`)
          },
        }),
      ),
    'skillre-work-dashboard client route',
  )
}

/** Re-export the error type so tests and the transport share one identity. */
export { RepoError }
