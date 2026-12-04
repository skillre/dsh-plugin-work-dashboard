/**
 * The export-form dialog.
 *
 * ## Why a dialog and not a page
 *
 * Exporting is a short, reversible action with three inputs (which projects, fill
 * or blank, download). Making it a fourth surface would cost a page of state for
 * something a reader does once per colleague, so it is a modal over the list —
 * and the list is exactly what it needs, because the selection defaults to
 * whatever the current filters show.
 *
 * ## What it does
 *
 * Asks the Host for the generated document, then hands the browser a Blob. The
 * generation itself lives on the Host (`src/report-form.ts`) because it needs
 * the ledger's display projection; this module owns only the selection and the
 * download.
 *
 * Saving uses an object URL with a real `download` name, and revokes it on the
 * next tick: a leaked object URL keeps the whole document in memory for the
 * lifetime of the page, which on a batch of 30 projects is not free.
 */

import { useMemo, useState } from 'react'
import { canReportProgress } from '../progress.js'
import type { ClientApi } from './api.js'
import type { ProjectSummary } from '../types.js'
import { format, type Translate } from './text.js'
import { buildZip } from './zip.js'

/** One row in the selection list. */
interface SelectableProject {
  pocId: string
  name: string
  company: string
  /** The raw `stage` string, used by the stage filter and the row's badge. */
  stage: string
  /** Normalised stage id (`G0`…`G4`, `closed`, `unknown`), for grouping. */
  stageKey: string
}

/** What the colleague is doing; decides how much of the form is editable. */
type ExportIntent = 'new' | 'progress'

/** The stage buckets the filter offers, in reading order. */
const STAGE_FILTERS: ReadonlyArray<{ key: string; label: string }> = [
  { key: 'G0', label: 'G0' },
  { key: 'G1', label: 'G1' },
  { key: 'G2', label: 'G2' },
  { key: 'G3', label: 'G3' },
  { key: 'G4', label: 'G4' },
]

/**
 * The dialog.
 *
 * @param api the Host client, used for `exportForm`
 * @param projects the CURRENTLY VISIBLE projects, so "select all" means "what I
 *        am looking at" rather than "the whole ledger"
 * @param t the dictionary
 * @param onClose dismiss the dialog
 * @param onError surface a failure through the page's own banner
 */
export function ExportFormDialog({ api, projects, t, onClose, onError }: {
  api: ClientApi
  projects: ProjectSummary[]
  t: Translate
  onClose(): void
  onError(message: string): void
}): JSX.Element {
  const rows = useMemo<SelectableProject[]>(
    () => projects.filter((project) => !project.closed && canReportProgress(project.stageLabel, project.status)).map((project) => ({
      pocId: project.pocId,
      name: project.name,
      company: project.company,
      stage: project.stageLabel,
      stageKey: project.stage ?? 'unknown',
    })),
    [projects],
  )
  /**
   * The intent, and the stage filter that goes with it.
   *
   * `new` takes no projects at all, so a selection is meaningless there; the
   * progress action can cover multiple projects for the same recipient.
   */
  const [intent, setIntent] = useState<ExportIntent>('progress')
  const [stageFilter, setStageFilter] = useState<string | null>(null)
  const visibleRows = useMemo(
    () => (stageFilter === null ? rows : rows.filter((row) => row.stageKey === stageFilter)),
    [rows, stageFilter],
  )
  // The offline file can be forwarded. A batch must be an explicit selection,
  // not a default that accidentally includes another recipient's project.
  const [selected, setSelected] = useState<Set<string>>(() => new Set(rows.length === 1 ? [rows[0]!.pocId] : []))
  const selectedIds = visibleRows.filter((row) => selected.has(row.pocId)).map((row) => row.pocId)
  const [busy, setBusy] = useState(false)

  const toggle = (pocId: string): void => {
    setSelected((current) => {
      const next = new Set(current)
      if (next.has(pocId)) next.delete(pocId)
      else next.add(pocId)
      return next
    })
  }

  // Selection is scoped to what the filter shows: "全选" must mean "all the
  // ones I can see", never "silently also the hidden ones".
  const selectAll = (): void => setSelected(new Set(visibleRows.map((row) => row.pocId)))
  const selectNone = (): void => setSelected(new Set())

  /**
   * Generate and download.
   *
   * The stage filter limits exports as well as the visible rows. Selections from
   * other stages can be restored by changing the filter, but never sent unseen.
   */
  /**
   * Download the batch.
   *
   * A batch of one is a plain `.html`. A batch of several is ONE `.zip`: a single
   * click may only start one automatic download, and the rest of a multi-click
   * loop is blocked by the browser's "automatic downloads" permission — which
   * looks exactly like "only one file exported". Inside the archive the files are
   * still one form per project, so nothing about the hand-off changes.
   */
  const save = (fileName: string, payload: Blob): void => {
    const url = URL.createObjectURL(payload)
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = fileName
    document.body.appendChild(anchor)
    anchor.click()
    anchor.remove()
    // Revoke on the next tick: the browser needs the URL alive until the
    // download starts, and a leaked one pins the document in memory.
    setTimeout(() => URL.revokeObjectURL(url), 4_000)
  }

  const generate = async (): Promise<void> => {
    if (intent === 'progress' && selectedIds.length === 0) return
    setBusy(true)
    try {
      const mode = intent === 'new' ? 'blank' : 'fill'
      const result = await api.exportForm(mode, mode === 'blank' ? [] : selectedIds)
      const files = Array.isArray(result.files) ? result.files : []
      if (files.length === 0) throw new Error(t('exportFailed'))
      if (files.length === 1) {
        const only = files[0]!
        save(only.fileName, new Blob([only.html], { type: 'text/html;charset=utf-8' }))
      } else {
        const archive = buildZip(files.map((file) => ({ name: file.fileName, content: file.html })))
        save(result.archiveName ?? '记录进展.zip', archive)
      }
      onClose()
    } catch (error) {
      onError(error instanceof Error ? error.message : t('exportFailed'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div
      className="modal-overlay"
      role="presentation"
      onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) onClose() }}
    >
      <div
        className="modal modal-wide"
        role="dialog"
        aria-modal="true"
        aria-label={t('exportTitle')}
        onKeyDown={(event) => { if (event.key === 'Escape' && !busy) onClose() }}
      >
        <div className="modal-header">
          <h2 className="modal-title">{t('exportTitle')}</h2>
        </div>
        <div className="modal-content">
          <p className="modal-lead">{t('exportSubtitle')}</p>

          <div className="export-intent" role="group" aria-label={t('exportIntentLabel')}>
            {([
              { key: 'new' as const, label: t('exportIntentNew'), hint: t('exportIntentNewHint') },
              { key: 'progress' as const, label: t('exportIntentProgress'), hint: t('exportIntentProgressHint') },
            ]).map((option) => (
              <button
                key={option.key}
                type="button"
                className="export-intent-btn"
                data-active={intent === option.key}
                title={option.hint}
                disabled={busy}
                onClick={() => setIntent(option.key)}
              >
                <span className="export-intent-label">{option.label}</span>
                <span className="export-intent-hint">{option.hint}</span>
              </button>
            ))}
          </div>

          {intent === 'new' ? (
            <div className="helper-box">{t('exportNewHint')}</div>
          ) : (
            <>
              <div className="export-stage-filter" role="group" aria-label={t('exportStageFilterLabel')}>
                <button
                  type="button"
                  className="btn btn-small"
                  data-active={stageFilter === null}
                  onClick={() => setStageFilter(null)}
                  disabled={busy}
                >
                  {t('exportStageAll')}
                </button>
                {STAGE_FILTERS.map((bucket) => {
                  const count = rows.filter((row) => row.stageKey === bucket.key).length
                  return (
                    <button
                      key={bucket.key}
                      type="button"
                      className="btn btn-small"
                      data-active={stageFilter === bucket.key}
                      data-zero={count === 0}
                      disabled={busy || (count === 0 && stageFilter !== bucket.key)}
                      onClick={() => setStageFilter(stageFilter === bucket.key ? null : bucket.key)}
                    >
                      {bucket.label}
                      <span className="export-stage-count">{count}</span>
                    </button>
                  )
                })}
              </div>

              <div className="export-toolbar">
                <button type="button" className="btn btn-small" onClick={selectAll} disabled={busy}>{t('exportSelectAll')}</button>
                <button type="button" className="btn btn-small" onClick={selectNone} disabled={busy}>{t('exportSelectNone')}</button>
                <span className="export-count">{format(t('exportSelected'), { count: selectedIds.length })}</span>
              </div>
            </>
          )}

          {intent !== 'new' && (rows.length === 0 ? (
            <p className="modal-lead">{t('exportNoProjects')}</p>
          ) : visibleRows.length === 0 ? (
            <p className="modal-lead">{t('exportStageEmpty')}</p>
          ) : (
            <ul className="export-list">
              {visibleRows.map((row) => (
                <li key={row.pocId}>
                  <label className="export-row" data-selected={selected.has(row.pocId)}>
                    <input
                      type="checkbox"
                      checked={selected.has(row.pocId)}
                      disabled={busy}
                      onChange={() => toggle(row.pocId)}
                    />
                    <span className="export-row-text">
                      <span className="export-row-name">{row.name === '' ? row.pocId : row.name}</span>
                      <span className="export-row-meta">
                        {row.pocId}
                        {row.company === '' ? '' : ` · ${row.company}`}
                        {row.stage === '' ? '' : ` · ${row.stage}`}
                      </span>
                    </span>
                  </label>
                </li>
              ))}
            </ul>
          ))}

          {intent === 'new' ? null : (
            <div className="helper-box">
              {selectedIds.length === 0
                ? t('exportBlankHint')
                : selectedIds.length === 1
                  ? t('exportHint')
                  : format(t('exportArchiveHint'), { count: selectedIds.length })}
            </div>
          )}
        </div>
        <div className="modal-footer">
          <span className="spacer" />
          <button type="button" className="btn" onClick={onClose} disabled={busy}>{t('cancel')}</button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => { void generate() }}
            disabled={busy || (intent !== 'new' && selectedIds.length === 0)}
          >
            {busy ? <><span className="spinner" /> {t('exportGenerating')}</> : t('exportGenerate')}
          </button>
        </div>
      </div>
    </div>
  )
}
