/**
 * Overview styles: the portfolio band and the three project readings.
 *
 * Three decisions drive this sheet:
 *
 * 1. **The band is one instrument, not six cards.** It gets one container with
 *    internal dividers, so the eye reads it as a single dashboard rather than
 *    six unrelated widgets. A card grid with gaps between every figure was the
 *    failure mode of the previous stat strip.
 * 2. **Cards carry the reading order.** Name → stage → money → latest progress →
 *    four dimensions → gaps. The gap badge sits top-right because it is the
 *    reason to open the card at all; everything else is context for it.
 * 3. **Selection is visible from the keyboard.** The shell moves a cursor with
 *    the arrow keys, so a selected card and a selected row both have to be
 *    unmistakable — a ring, not a background tint, because the background is
 *    already doing hover duty.
 *
 * Class prefixes owned here: `.pf-` (band), `.pcard-`, `.pboard-`, `.ptable-`,
 * plus the shared `.panel` / `.workspace-grid` / `.project-row` atoms this
 * surface defines because nothing else uses them. The blocker rail that used to
 * live here moved to `css/blockers.ts` when it grew its own source filters.
 */

export const OVERVIEW_CSS = `
/* ---------- layout ---------- */
.wd-shell .workspace-grid { display: grid; grid-template-columns: minmax(0, 1fr) 340px; gap: 16px; align-items: start; }
@media (max-width: 1020px) { .wd-shell .workspace-grid { grid-template-columns: minmax(0, 1fr); } }
.wd-shell .primary-column, .wd-shell .secondary-column { min-width: 0; display: flex; flex-direction: column; gap: 16px; }
.wd-shell .panel {
  border: 1px solid var(--wd-hairline); border-radius: 14px;
  background: var(--wd-surface); overflow: hidden;
  box-shadow: var(--wd-shadow-1);
}
.wd-shell .panel-header {
  display: flex; align-items: baseline; gap: 9px;
  padding: 13px 16px 10px;
  border-bottom: 1px solid var(--wd-hairline);
  background: transparent;
}
.wd-shell .panel-title {
  margin: 0; font-family: var(--wd-serif); font-size: 15px; line-height: 21px;
  font-weight: 600; letter-spacing: -.005em; color: var(--wd-text);
}
.wd-shell .panel-kicker {
  margin-left: auto; font-size: 11px; color: var(--dsw-alias-label-tertiary);
  font-variant-numeric: tabular-nums;
  padding: 1px 8px; border-radius: 999px;
  background: rgba(255, 255, 255, .06); border: 1px solid transparent;
  font-size: 10px; letter-spacing: .02em;
}
.wd-shell .panel-body { padding: 0; }
.wd-shell .panel-body.padded { padding: 13px 18px; }
/* A one-line caption between the panel header and its body: used by the blocker
   panel to state "12 of 30 projects blocked" before the list itself. */
.wd-shell .panel-note {
  padding: 8px 18px 0;
  font-size: 11px; line-height: 16px;
  color: var(--dsw-alias-label-tertiary);
}

/* ---------- portfolio band ---------- */
.wd-shell .pf-band {
  margin-bottom: 14px;
  border: 1px solid var(--wd-hairline); border-radius: 14px;
  background: var(--wd-surface);
  box-shadow: var(--wd-shadow-1);
  overflow: hidden;
}
.wd-shell .pf-band-head {
  display: flex; align-items: baseline; gap: 10px;
  padding: 12px 16px 9px;
  border-bottom: 1px solid var(--wd-hairline);
  background: transparent;
}
.wd-shell .pf-band-title {
  margin: 0; font-family: var(--wd-serif); font-size: 15px; line-height: 21px;
  font-weight: 600; letter-spacing: -.005em; color: var(--wd-text);
}
.wd-shell .pf-band-note { margin-left: auto; font-size: 11px; color: var(--dsw-alias-label-tertiary); font-variant-numeric: tabular-nums; }
.wd-shell .pf-grid {
  display: grid;
  grid-template-columns: repeat(8, minmax(0, 1fr));
  gap: 1px;
  background: var(--wd-hairline);
}
@media (max-width: 1000px) { .wd-shell .pf-grid { grid-template-columns: repeat(4, minmax(0, 1fr)); } }
@media (max-width: 860px) { .wd-shell .pf-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
@media (max-width: 560px) { .wd-shell .pf-grid { grid-template-columns: minmax(0, 1fr); } }
/* Two strips, four blocks each. The band is context: it answers "where does the
   money sit" in about a third of the screen, then gets out of the way. An eight-column
   grid lets two wide figures and four list figures share exactly two rows. */
.wd-shell .pf-block {
  padding: 10px 12px 11px;
  background: var(--wd-surface);
  min-height: 0;
  justify-content: flex-start;
}
.wd-shell .pf-block[data-span="4"] { grid-column: span 4; }
.wd-shell .pf-block[data-span="2"] { grid-column: span 2; }
@media (max-width: 1000px) {
  .wd-shell .pf-block[data-span="4"] { grid-column: span 4; }
  .wd-shell .pf-block[data-span="2"] { grid-column: span 2; }
}
@media (max-width: 860px) {
  .wd-shell .pf-block[data-span="4"], .wd-shell .pf-block[data-span="2"] { grid-column: span 2; }
}
@media (max-width: 560px) {
  .wd-shell .pf-block[data-span="4"], .wd-shell .pf-block[data-span="2"] { grid-column: span 1; }
}
@media (max-width: 720px) { .wd-shell .pf-block-wide { grid-column: span 1; } }
.wd-shell .pf-radials {
  flex: 1 1 auto; display: flex; gap: 12px; justify-content: space-between;
  align-items: center; padding: 2px 6px 0;
}
.wd-shell .pf-radials .radial-figure, .wd-shell .pf-radials .radial-figure svg { width: 72px; height: 72px; }
.wd-shell .pf-radials .radial-value { font-size: 15px; }
/* The stage-completion subfigure reads as a five/six-cell strip rather than a
   list: in the band it is context under the funnel, and six stacked rows made
   the whole band 80px taller than the figures beside it. */
.wd-shell .pf-block .stage-progress { display: grid; grid-template-columns: repeat(6, minmax(0, 1fr)); gap: 8px 10px; }
.wd-shell .pf-block .stage-progress-row { display: flex; flex-direction: column; align-items: stretch; gap: 3px; min-width: 0; }
.wd-shell .pf-block .stage-progress-label { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.wd-shell .pf-block .stage-progress-empty { font-size: 9.5px; line-height: 13px; color: var(--dsw-alias-label-tertiary); }
/* Four rows fit exactly; the cap only protects against a deployment with many
   more orgs than this one, where the strip must not grow the band. */
.wd-shell .pf-block[data-span="2"] .barlist { max-height: 168px; overflow: auto; scrollbar-width: thin; }
.wd-shell .pf-collapse {
  display: inline-flex; align-items: center; gap: 4px;
  padding: 1px 7px; border-radius: 6px;
  border: 1px solid var(--wd-hairline); background: rgba(255, 255, 255, .06);
  font-size: 10px; line-height: 15px; color: var(--dsw-alias-label-tertiary);
  cursor: pointer; font-family: inherit; white-space: nowrap;
}
.wd-shell .pf-collapse:hover { color: var(--wd-text); background: var(--wd-surface); }
.wd-shell .pf-band[data-collapsed="true"] .pf-grid { display: none; }
/* The note under a band block carries the analysis *conclusion*, not a caption:
   the long form ends with the recommended action. Clamping it at two lines cut
   exactly that sentence off, so it flows at its natural height instead. Measured
   at 307px, the long note runs to three lines — 15px taller than the clamp. */
.wd-shell .pf-note {
  margin: 5px 0 0; font-size: 10px; line-height: 15px;
  color: var(--dsw-alias-label-tertiary);
  overflow-wrap: anywhere;
}
.wd-shell .pf-note[data-tone="amber"] { color: var(--wd-amber); }

/* A secondary figure nested inside a band block: same box, quieter rules, so it
   reads as a detail of the chart above it rather than a seventh figure. */
.wd-shell .pf-subfigure {
  margin-top: 9px; padding-top: 9px;
  border-top: 1px dashed var(--wd-hairline);
  display: flex; flex-direction: column; gap: 6px;
}
.wd-shell .pf-subfigure-label {
  font-size: 10px; line-height: 14px; letter-spacing: .05em;
  text-transform: uppercase; color: var(--dsw-alias-label-tertiary); font-weight: 600;
}

/* ---------- project cards ---------- */
.wd-shell .pcard-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(268px, 1fr));
  gap: 12px; padding: 14px;
}
.wd-shell .pcard {
  display: flex; flex-direction: column; gap: 9px;
  padding: 13px 14px 11px;
  border: 1px solid var(--wd-hairline); border-radius: 10px;
  background: rgba(255, 255, 255, .045);
  cursor: pointer; min-width: 0;
  transition: background-color 200ms ease-out, border-color 200ms ease-out;
}
.wd-shell .pcard:hover { background: rgba(255, 255, 255, .07); border-color: var(--wd-hairline-strong); }
.wd-shell .pcard:focus-visible { outline: 2px solid var(--wd-primary); outline-offset: 1px; }
.wd-shell .pcard[data-selected="true"] {
  background: var(--wd-primary-soft); border-color: rgba(10, 132, 255, .55);
  box-shadow: none;
}
.wd-shell .pcard[data-closed="true"] { opacity: .82; }
.wd-shell .pcard-head { display: flex; align-items: flex-start; gap: 8px; }
.wd-shell .pcard-title-block { min-width: 0; flex: 1 1 auto; display: flex; flex-direction: column; gap: 1px; }
.wd-shell .pcard-name {
  font-size: 13px; line-height: 19px; font-weight: 600;
  letter-spacing: -.005em; overflow-wrap: anywhere; color: var(--wd-text);
  display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden;
}
.wd-shell .pcard-id {
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 10px; line-height: 15px; color: var(--dsw-alias-label-tertiary);
}
.wd-shell .pcard-badge {
  flex: none; padding: 1px 7px; border-radius: 999px;
  font-size: 10px; line-height: 15px; font-weight: 600; white-space: nowrap;
}
.wd-shell .pcard-badge[data-tone="red"] { background: var(--wd-red-soft); color: var(--wd-red); }
.wd-shell .pcard-badge[data-tone="amber"] { background: var(--wd-amber-soft); color: var(--wd-amber); }
.wd-shell .pcard-stage { display: flex; align-items: center; gap: 8px; min-width: 0; }
.wd-shell .pcard-stage-pill { flex: none; }
.wd-shell .pcard-stage .rail-mini { flex: 1 1 auto; }
.wd-shell .pcard-meta { display: flex; align-items: baseline; gap: 8px; }
.wd-shell .pcard-org {
  flex: 1 1 auto; min-width: 0;
  font-size: 11px; line-height: 16px; color: var(--dsw-alias-label-secondary);
  overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
}
.wd-shell .pcard-amount {
  flex: none; font-size: 12.5px; font-weight: 650;
  font-variant-numeric: tabular-nums; color: var(--wd-amber);
}
.wd-shell .pcard-unit { margin-left: 2px; font-size: 9.5px; font-weight: 500; color: var(--dsw-alias-label-tertiary); }
.wd-shell .pcard-progress {
  display: flex; flex-direction: column; gap: 1px;
  padding: 7px 9px; border-radius: 8px;
  background: rgba(0, 0, 0, .16); border: 1px solid var(--wd-hairline);
}
.wd-shell .pcard-progress-label {
  font-size: 9.5px; line-height: 14px; letter-spacing: .05em;
  text-transform: uppercase; color: var(--dsw-alias-label-tertiary); font-weight: 600;
}
.wd-shell .pcard-progress-copy {
  font-size: 11.5px; line-height: 16px; color: var(--dsw-alias-label-secondary);
  overflow: hidden; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical;
}
.wd-shell .pcard-progress-meta {
  margin-top: 1px; font-size: 9.5px; line-height: 14px;
  color: var(--dsw-alias-label-tertiary); font-variant-numeric: tabular-nums;
}
.wd-shell .pcard-dims { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 4px; }
.wd-shell .pcard-dim {
  display: flex; flex-direction: column; align-items: center; gap: 1px;
  padding: 3px 2px; border-radius: 6px; min-width: 0;
  background: rgba(255, 69, 58, .10);
}
.wd-shell .pcard-dim[data-present="true"] { background: rgba(48, 209, 88, .10); }
.wd-shell .pcard-dim-mark { font-size: 10.5px; line-height: 14px; font-weight: 650; color: var(--wd-red); }
.wd-shell .pcard-dim[data-present="true"] .pcard-dim-mark { color: var(--wd-green); }
.wd-shell .pcard-dim-label {
  font-size: 8.5px; line-height: 12px; color: var(--dsw-alias-label-tertiary);
  white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 100%;
}
.wd-shell .pcard-foot { display: flex; align-items: center; gap: 8px; }
.wd-shell .pcard-since { font-size: 10px; line-height: 14px; color: var(--dsw-alias-label-tertiary); font-variant-numeric: tabular-nums; }
.wd-shell .pcard-open { margin-left: auto; font-size: 10.5px; color: var(--wd-primary); font-weight: 600; }

/* ---------- board ---------- */
.wd-shell .pboard {
  display: flex; gap: 10px; padding: 14px;
  overflow-x: auto; overscroll-behavior-x: contain;
  align-items: stretch;
}
.wd-shell .pboard-column {
  flex: 1 1 0; min-width: 176px; max-width: 300px;
  display: flex; flex-direction: column; gap: 8px;
  padding: 10px 9px 12px; border-radius: 10px;
  background: rgba(0, 0, 0, .18); border: 1px solid var(--wd-hairline);
}
.wd-shell .pboard-column[data-empty="true"] { background: transparent; border-style: dashed; }
.wd-shell .pboard-column-head { display: flex; flex-direction: column; gap: 3px; }
.wd-shell .pboard-column-label { font-size: 11.5px; line-height: 16px; font-weight: 650; color: var(--dsw-alias-label-secondary); }
.wd-shell .pboard-column-count {
  font-size: 9.5px; line-height: 14px;
  color: var(--dsw-alias-label-tertiary); font-variant-numeric: tabular-nums;
}
.wd-shell .pboard-column-body { display: flex; flex-direction: column; gap: 7px; flex: 1 1 auto; }
.wd-shell .pboard-card {
  display: flex; flex-direction: column; gap: 3px;
  padding: 9px 10px; border-radius: 8px; width: 100%; text-align: left;
  border: 1px solid var(--wd-hairline); background: var(--wd-raised);
  cursor: pointer; font-family: inherit;
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, .05);
  transition: background-color 200ms ease-out, border-color 200ms ease-out;
}
.wd-shell .pboard-card:hover { background: #444447; border-color: var(--wd-hairline-strong); }
.wd-shell .pboard-card[data-high="true"] { border-left: 3px solid var(--wd-red); }
.wd-shell .pboard-card-name {
  font-size: 11.5px; line-height: 16px; font-weight: 600; color: var(--dsw-alias-label-primary);
  overflow: hidden; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical;
}
.wd-shell .pboard-card-meta { font-size: 9.5px; line-height: 14px; color: var(--dsw-alias-label-tertiary); font-variant-numeric: tabular-nums; }
.wd-shell .pboard-card-owner { font-variant-numeric: normal; }
/* Three lines, not one.
 *
 * A board column is 258px wide, so 'nowrap' fit roughly 25 of the summary's 68
 * characters and sent the remaining 43 into an ellipsis — not enough left to tell
 * what kind of progress it even was. Three wrapped lines hold all of it and cost
 * the card 14px, which the column has: it is the one surface on this page whose
 * job is to say what just happened, not just that something happened. */
.wd-shell .pboard-card-progress {
  font-size: 10px; line-height: 14px; color: var(--dsw-alias-label-secondary);
  overflow: hidden; display: -webkit-box;
  -webkit-line-clamp: 3; -webkit-box-orient: vertical;
}
.wd-shell .pboard-card-gap { font-size: 9.5px; line-height: 14px; font-weight: 650; color: var(--wd-red); }
.wd-shell .pboard-empty {
  padding: 16px 8px; text-align: center;
  font-size: 10.5px; line-height: 16px; color: var(--dsw-alias-label-tertiary);
  border: 1px dashed var(--wd-hairline); border-radius: 8px;
}

/* ---------- table ---------- */
.wd-shell .project-table { width: 100%; border-collapse: collapse; table-layout: fixed; }
.wd-shell .table-head th {
  position: sticky; top: 0; z-index: 1;
  padding: 8px 12px; text-align: left; white-space: nowrap;
  font-size: 10.5px; font-weight: 600; letter-spacing: .06em; text-transform: uppercase;
  color: var(--dsw-alias-label-tertiary);
  border-bottom: 1px solid var(--wd-hairline);
  background: rgba(0, 0, 0, .20);
}
.wd-shell .table-head th:first-child { padding-left: 16px; }
.wd-shell .table-head th:last-child { padding-right: 16px; }
.wd-shell .ptable-sort {
  display: inline-flex; align-items: center; gap: 3px;
  padding: 0; border: 0; background: transparent; cursor: pointer;
  font: inherit; font-size: 10.5px; font-weight: 600; letter-spacing: .06em;
  text-transform: uppercase; color: inherit; white-space: nowrap;
}
.wd-shell .ptable-sort:hover { color: var(--wd-text); }
.wd-shell .ptable-sort[data-active="true"] { color: var(--wd-primary); }
.wd-shell .ptable-sort-arrow { font-size: 9.5px; }
.wd-shell .project-row { border-bottom: 1px solid var(--wd-hairline); cursor: pointer; transition: background-color 200ms ease-out; }
.wd-shell .project-row:last-child { border-bottom: 0; }
.wd-shell .project-row:hover { background: rgba(255, 255, 255, .04); }
.wd-shell .project-row[data-selected="true"] { background: var(--wd-primary-soft); }
.wd-shell .project-row:focus-visible { outline: 2px solid var(--wd-primary); outline-offset: -2px; }
.wd-shell .project-row td { padding: 10px 12px; vertical-align: middle; }
.wd-shell .project-row td:first-child { padding-left: 16px; }
.wd-shell .project-row td:last-child { padding-right: 16px; text-align: right; }
.wd-shell .project-name {
  font-size: 12.5px; line-height: 18px; font-weight: 600;
  display: block; overflow-wrap: anywhere; letter-spacing: -.005em;
}
.wd-shell .project-id {
  font-size: 10px; line-height: 15px; color: var(--dsw-alias-label-tertiary);
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
}
.wd-shell .project-org { display: block; font-size: 11.5px; line-height: 17px; font-weight: 550; overflow-wrap: anywhere; }
.wd-shell .project-org-sub {
  display: block; font-size: 10.5px; line-height: 16px; font-weight: 500;
  color: var(--dsw-alias-label-secondary); overflow-wrap: anywhere;
}
.wd-shell .project-meta { font-size: 10.5px; line-height: 16px; color: var(--dsw-alias-label-secondary); }
.wd-shell .progress-summary {
  font-size: 11px; line-height: 16px; color: var(--dsw-alias-label-secondary);
  overflow: hidden; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical;
}
.wd-shell .ptable-stage { display: flex; flex-direction: column; gap: 4px; align-items: flex-start; }
.wd-shell .ptable-amount { display: flex; flex-direction: column; gap: 4px; align-items: stretch; }
.wd-shell .amount-cell { display: block; text-align: right; font-variant-numeric: tabular-nums; font-weight: 650; font-size: 12px; }
.wd-shell .gap-cell { display: flex; align-items: baseline; gap: 3px; white-space: nowrap; }
.wd-shell .gap-count { font-variant-numeric: tabular-nums; font-weight: 650; font-size: 12.5px; }
.wd-shell .gap-count[data-level="high"] { color: var(--wd-red); }
.wd-shell .gap-count[data-level="medium"] { color: var(--wd-amber); }
.wd-shell .gap-count[data-level="none"] { color: var(--wd-green); }
.wd-shell .row-actions { display: flex; gap: 5px; justify-content: flex-end; }
.wd-shell .gap-copy { font-size: 11px; line-height: 16px; color: var(--dsw-alias-label-secondary); overflow-wrap: anywhere; }

@media (prefers-reduced-motion: reduce) {
  .wd-shell .pcard, .wd-shell .pboard-card, .wd-shell .project-row { transition: none; }
}
`
