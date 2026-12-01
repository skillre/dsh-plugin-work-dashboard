/**
 * POC 3.2 report page: the offline form a colleague edits, plus the read-only
 * return receipt it produces.
 *
 * ## Contract
 *
 * The Host writes the shell and the data block; this module only supplies two
 * strings:
 *
 * - `REPORT_STYLE`  — embedded in a `<style>` element.
 * - `REPORT_PAGE_SCRIPT` — embedded in a `<script>` element **after** the DOM
 *   nodes `<main id="app"></main>` and
 *   a `<script type="application/json" id="poc-report-input">` data block (with its
 *   matching closing tag) that carries the page payload.
 *
 * Everything else is built here. The page has to work from `file://` with no
 * network, so there are no imports, no fonts, no images and no requests.
 *
 * ## Why the script is a function rendered through `toString()`
 *
 * The script is write-once plain JavaScript that runs inside the generated HTML
 * page. If it were a template literal it would get no TypeScript checking at
 * all — the first symptom of a typo would be a blank page on a colleague's
 * laptop. So the browser code lives in `reportPage()`, a normal typed function,
 * and is serialised with `Function.prototype.toString()`. Everything it needs is
 * declared inside it: no module scope, no Host constants, no `Node` APIs.
 *
 * The generated return receipt is a self-contained HTML file. It repeats the
 * payload in `<script type="application/json" id="poc-return-data">` (escaped,
 * never executed) and lists the same facts as readable cards for a recipient
 * who just double-clicks the file. The receipt carries no scripts beyond that
 * inert JSON block.
 *
 * ## The payload (poc-report/1, ledger_version 3.2)
 *
 * `changes[]` is one entry per project the colleague actually filled in:
 *
 * - `new`:      `{ poc_id, identity, gate0, stage_notes?, round? }`
 * - `progress`: `{ poc_id, base, stage_notes?, round }`
 *
 * `round` is `{ submission_id, date, type, change, lines[], next_plans[] }`.
 * Facts only: no `seq`, no Gate verdicts, no `review`. Execution state lives on
 * each line and is not a result. Empty optional fields are omitted rather than
 * sent as `null`, so "not answered" stays distinguishable from "answered empty".
 *
 * ## Host integration
 *
 * Drafts are stored under `poc-report-draft:<form_id>` and are discarded when
 * the form's per-project `base` digests change, so a draft can never be applied
 * on top of a different baseline.
 */
/**
 * The page script, ready to embed inside a script element.
 *
 * `reportPage` is serialised rather than hand-written as a string so that
 * TypeScript checks the browser code and a typo cannot silently ship as a blank
 * page. The wrapper is an IIFE: the embedded script gets no globals, and the
 * function's own `'use strict'` keeps accidental globals out.
 */
export declare const REPORT_PAGE_SCRIPT: string;
