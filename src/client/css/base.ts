/**
 * Shell styles: the frame, the page chrome, the toolbar, and shared atoms.
 *
 * The visual system is the macOS "vibrancy" material, adapted to a data-dense
 * console rather than copied as decoration:
 *
 * 1. **Three greys, one hierarchy.** `#1C1C1E` is the window, `#2C2C2E` is the
 *    content plane, `#3A3A3C` is reserved for toolbar and raised controls.
 *    Depth comes from the lightness step and a single 1px white 10% hairline,
 *    never from borders thicker than a pixel or from glow.
 * 2. **Serif titles, system sans body.** The page, panel and dialog titles use
 *    a serif face (New York / Songti SC), every label and paragraph the system
 *    sans. That dialogue is the one thing that separates this from a generic
 *    dark dashboard.
 * 3. **Vibrancy only where the system uses it.** The filter toolbar, the dialog
 *    overlay and the dialog body are translucent + backdrop-blurred; content
 *    panels are opaque. Blur on every card is glassmorphism, which this style
 *    explicitly is not.
 * 4. **Colour-only motion, 200ms ease-out.** No translate, no scale, no hover
 *    lift. A button changes its fill; a card changes its tint; nothing moves.
 * 5. **Desktop density.** 13px body, 11px labels, 44px rows, compact paddings.
 *    The ledger is data-heavy; web-scale headlines would cost rows.
 *
 * This sheet owns ONLY the frame: `.page-*`, `.module-*`, `.toolbar-*`,
 * `.filter-*`, `.view-*`, `.sort-*`, `.search-*`, `.btn`, `.empty-*`,
 * `.failure`, `.modal-*`, and the shared `.chip` / `.status-pill` atoms.
 * Charts, overview, detail and insights each ship their own sheet beside their
 * component, and `styles.ts` concatenates all of them.
 *
 * Everything is scoped under `.wd-shell`, and the sheet lives in a `<style>`
 * element React removes on unmount, so nothing leaks into product DOM.
 */

export const BASE_CSS = `
.wd-shell {
  /* System palette, straight from the macOS material. Blue is the only accent;
     green/amber/red are judgement colours and never chrome. */
  --wd-primary: #0A84FF;
  --wd-primary-deep: #409CFF;
  --wd-primary-soft: rgba(10, 132, 255, .18);
  --wd-primary-ring: rgba(10, 132, 255, .30);
  --wd-text: rgba(255, 255, 255, .94);
  --wd-bg: #1C1C1E;
  --wd-border: rgba(255, 255, 255, .10);
  --wd-green: #30D158;
  --wd-amber: #FF9F0A;
  --wd-red: #FF453A;
  --wd-slate: #8E8E93;
  --wd-green-soft: rgba(48, 209, 88, .16);
  --wd-amber-soft: rgba(255, 159, 10, .16);
  --wd-red-soft: rgba(255, 69, 58, .16);
  --wd-slate-soft: rgba(142, 142, 147, .18);

  /* Surface ramp: window → content plane → raised control. */
  --wd-canvas: #1C1C1E;
  --wd-surface: #2C2C2E;
  --wd-raised: #3A3A3C;
  --wd-inset: rgba(255, 255, 255, .055);
  --wd-hairline: rgba(255, 255, 255, .10);
  --wd-hairline-strong: rgba(255, 255, 255, .14);

  /* One elevation ramp; the inset top highlight is the macOS material edge. */
  --wd-shadow-1: inset 0 1px 0 rgba(255, 255, 255, .06), 0 1px 2px rgba(0, 0, 0, .20);
  --wd-shadow-2: inset 0 1px 0 rgba(255, 255, 255, .08), 0 8px 24px rgba(0, 0, 0, .34);
  --wd-shadow-3: inset 0 1px 0 rgba(255, 255, 255, .08), 0 24px 64px rgba(0, 0, 0, .58);

  --wd-serif: 'New York', 'Songti SC', 'Noto Serif SC', Georgia, 'Times New Roman', serif;
  --wd-sans: -apple-system, BlinkMacSystemFont, 'SF Pro Text', 'PingFang SC', 'Helvetica Neue', system-ui, sans-serif;
  --wd-mono: 'SF Mono', ui-monospace, SFMono-Regular, Menlo, monospace;

  /* Host tokens are overridden inside the console so the page is readable in a
     light GUI too: this surface is a self-contained dark app window. */
  --dsw-alias-label-primary: rgba(255, 255, 255, .94);
  --dsw-alias-label-secondary: rgba(255, 255, 255, .70);
  --dsw-alias-label-tertiary: rgba(255, 255, 255, .52);
  --dsw-alias-border-l2: rgba(255, 255, 255, .16);

  height: 100%;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  background: var(--wd-canvas);
  color: var(--wd-text);
  font-family: var(--wd-sans);
  font-size: 13px;
  line-height: 20px;
  -webkit-font-smoothing: antialiased;
  -moz-osx-font-smoothing: grayscale;
}
.wd-shell *, .wd-shell *::before, .wd-shell *::after { box-sizing: border-box; }
.wd-shell button, .wd-shell input, .wd-shell select { font: inherit; color: inherit; }
.wd-shell:focus { outline: none; }
.wd-shell ::selection { background: rgba(10, 132, 255, .35); color: #fff; }
.wd-shell * { scrollbar-width: thin; scrollbar-color: rgba(255, 255, 255, .22) transparent; }
.wd-shell ::-webkit-scrollbar { width: 10px; height: 10px; }
.wd-shell ::-webkit-scrollbar-thumb {
  background: rgba(255, 255, 255, .18); border-radius: 999px;
  border: 3px solid transparent; background-clip: content-box;
}
.wd-shell ::-webkit-scrollbar-thumb:hover { background: rgba(255, 255, 255, .28); background-clip: content-box; }
.wd-shell ::-webkit-scrollbar-track { background: transparent; }

/* ---------- shell: rail + canvas ---------- */
.wd-shell .page { flex: 1 1 auto; display: flex; flex-direction: column; min-height: 0; overflow: hidden; }

/* The module rail reads as the window's tab strip: same #3A3A3C as the toolbar,
   one hairline, no shadow. */
.wd-shell .module-rail {
  flex: 0 0 auto;
  display: flex; align-items: center; gap: 6px;
  height: 48px; padding: 0 24px;
  background: var(--wd-raised);
  border-bottom: 1px solid var(--wd-hairline);
}
.wd-shell .module-tab {
  display: inline-flex; align-items: center; gap: 7px;
  height: 24px; padding: 0 10px;
  border: 0; border-radius: 6px;
  background: transparent; color: rgba(255, 255, 255, .64);
  cursor: pointer; font-size: 11px; font-weight: 500; letter-spacing: .02em;
  transition: background-color 200ms ease-out, color 200ms ease-out;
}
.wd-shell .module-tab[data-active="true"] {
  background: var(--wd-primary-soft); color: rgba(255, 255, 255, .94);
  font-weight: 600;
}
.wd-shell .module-tab:not([data-active="true"]):hover { background: rgba(255, 255, 255, .08); color: var(--wd-text); }
.wd-shell .module-tab-dot { width: 6px; height: 6px; border-radius: 50%; background: var(--wd-primary); flex: none; }
.wd-shell .module-tab[data-active="false"] .module-tab-dot { background: var(--wd-slate); opacity: .7; }
.wd-shell .module-rail-hint {
  font-size: 10.5px; letter-spacing: .02em;
  color: rgba(255, 255, 255, .44);
  margin-right: 12px;
}

/* ---------- page header: the app's identity block, on the window itself ---------- */
.wd-shell .page-header {
  flex: 0 0 auto;
  display: flex; flex-direction: column; align-items: stretch;
  background: transparent;
  border: 0;
  box-shadow: none;
  position: relative; z-index: 2;
}
.wd-shell .page-header-text { flex: 1 1 auto; min-width: 0; padding: 18px 24px 8px; }
.wd-shell .page-eyebrow {
  display: flex; align-items: center; gap: 6px;
  font-size: 10px; line-height: 14px; letter-spacing: .08em;
  text-transform: uppercase; color: rgba(255, 255, 255, .48);
  margin: 0 0 4px;
}
.wd-shell .page-title {
  margin: 0; font-family: var(--wd-serif); font-size: 24px; line-height: 30px;
  font-weight: 700; letter-spacing: -.012em;
  color: rgba(255, 255, 255, .96);
  display: flex; align-items: center; gap: 10px;
}
.wd-shell .page-subtitle {
  margin: 4px 0 0; font-size: 12.5px; line-height: 19px;
  color: rgba(255, 255, 255, .68);
}
.wd-shell .page-source {
  margin: 8px 0 0; font-size: 10.5px; line-height: 15px;
  color: rgba(255, 255, 255, .48);
  display: flex; gap: 7px; flex-wrap: wrap; align-items: center;
}
.wd-shell .page-source code {
  font-family: var(--wd-mono); font-size: 10.5px;
  padding: 2px 7px; border-radius: 5px;
  background: rgba(255, 255, 255, .06); border: 1px solid rgba(255, 255, 255, .08);
  color: rgba(255, 255, 255, .62);
}
.wd-shell .header-actions {
  margin-left: auto;
  flex: none; display: flex; align-items: center; gap: 6px;
  flex-wrap: nowrap; justify-content: flex-end;
}
.wd-shell .page-body {
  flex: 1 1 auto; overflow: auto; overscroll-behavior: contain;
  padding: 10px 24px 40px;
}
.wd-shell .detail-body {
  flex: 1 1 auto; overflow: auto; overscroll-behavior: contain;
  padding: 0;
}
.wd-shell .page-footer {
  flex: 0 0 auto; display: flex; align-items: center; gap: 10px;
  padding: 6px 24px; min-height: 30px;
  border-top: 1px solid var(--wd-hairline);
  background: rgba(28, 28, 30, .82);
  font-size: 10.5px; color: rgba(255, 255, 255, .48);
}
.wd-shell .page-footer .spacer { flex: 1 1 auto; }

/* ---------- search (inside the toolbar) ---------- */
.wd-shell .search-box {
  position: relative; display: flex; align-items: center;
  width: min(280px, 100%); flex: 0 1 280px;
  height: 26px; padding: 0 9px 0 26px;
  border: 1px solid transparent; border-radius: 6px;
  background: rgba(255, 255, 255, .06);
  transition: background-color 200ms ease-out, border-color 200ms ease-out;
}
.wd-shell .search-box:focus-within {
  border-color: rgba(10, 132, 255, .55); background: rgba(255, 255, 255, .08);
  box-shadow: 0 0 0 3px var(--wd-primary-soft);
}
.wd-shell .search-glyph {
  position: absolute; left: 8px; top: 50%; transform: translateY(-50%);
  font-size: 13px; line-height: 1; color: rgba(255, 255, 255, .45);
  pointer-events: none;
}
.wd-shell .search-input {
  flex: 1 1 auto; min-width: 0; height: 100%;
  border: 0; background: transparent; outline: none;
  font-size: 12px;
}
.wd-shell .search-input::placeholder { color: rgba(255, 255, 255, .40); }
.wd-shell .search-input::-webkit-search-cancel-button { display: none; }
.wd-shell .search-clear {
  flex: none; width: 17px; height: 17px; border-radius: 50%;
  border: 0; background: rgba(255, 255, 255, .10); color: rgba(255, 255, 255, .55);
  font-size: 11px; line-height: 1; cursor: pointer;
  display: flex; align-items: center; justify-content: center;
  transition: background-color 200ms ease-out, color 200ms ease-out;
}
.wd-shell .search-clear:hover { background: var(--wd-primary-soft); color: var(--wd-primary-deep); }
.wd-shell .footer-hint { font-size: 10px; color: rgba(255, 255, 255, .38); white-space: nowrap; }

/* ---------- toolbar: one floating vibrancy bar ---------- */
.wd-shell .toolbar {
  flex: 0 0 auto;
  display: flex; flex-direction: column; gap: 6px;
  margin: 2px 24px 6px; padding: 9px 12px 8px;
  background: rgba(44, 44, 46, .74);
  -webkit-backdrop-filter: blur(40px) saturate(150%);
  backdrop-filter: blur(40px) saturate(150%);
  border: 1px solid var(--wd-hairline);
  border-radius: 12px;
  box-shadow: var(--wd-shadow-1);
  position: relative; z-index: 1;
}
.wd-shell .toolbar-row { display: flex; align-items: center; gap: 10px; flex-wrap: nowrap; min-width: 0; }
/* The filter strip wraps by group instead of clipping the last chip: the
   ledger carries five filter dimensions, and a horizontally scrolled row hid
   whatever came after the visible edge. The extra row is cheaper than a control
   the reader cannot see. */
.wd-shell .toolbar-row-filters {
  gap: 8px 12px; flex-wrap: wrap; overflow: visible;
}
.wd-shell .toolbar-row-filters .toolbar-group { flex: none; }
.wd-shell .toolbar-group { display: flex; align-items: center; gap: 7px; min-width: 0; }
.wd-shell .toolbar-group-label {
  flex: none; font-size: 10px; letter-spacing: .06em; text-transform: uppercase;
  color: rgba(255, 255, 255, .42); font-weight: 600;
}
.wd-shell .chip-scroll { display: flex; align-items: center; gap: 5px; flex-wrap: nowrap; min-width: 0; }
.wd-shell .filter-chip {
  display: inline-flex; align-items: center; gap: 5px;
  height: 22px; padding: 0 8px;
  border: 1px solid transparent; border-radius: 999px;
  background: rgba(255, 255, 255, .06); color: rgba(255, 255, 255, .68);
  font-size: 11px; cursor: pointer; white-space: nowrap;
  transition: background-color 200ms ease-out, border-color 200ms ease-out, color 200ms ease-out;
}
.wd-shell .filter-chip:hover:not([disabled]) { background: rgba(255, 255, 255, .10); color: var(--wd-text); }
.wd-shell .filter-chip[data-active="true"] {
  background: var(--wd-primary-soft); border-color: rgba(10, 132, 255, .45);
  color: var(--wd-primary-deep); font-weight: 600;
}
.wd-shell .filter-chip[disabled] { opacity: .4; cursor: default; }
.wd-shell .filter-chip-count {
  font-size: 10px; font-variant-numeric: tabular-nums;
  color: rgba(255, 255, 255, .42); font-weight: 500;
}
.wd-shell .filter-chip[data-active="true"] .filter-chip-count { color: var(--wd-primary-deep); }
.wd-shell .view-switch {
  display: inline-flex; align-items: center; padding: 2px;
  border: 0; border-radius: 8px;
  background: rgba(255, 255, 255, .06); gap: 2px;
  height: 28px;
}
.wd-shell .view-switch-btn {
  height: 24px; padding: 0 11px; border: 0; border-radius: 6px;
  background: transparent; color: rgba(255, 255, 255, .58);
  font-size: 11px; font-weight: 500; cursor: pointer; white-space: nowrap;
  transition: background-color 200ms ease-out, color 200ms ease-out;
}
.wd-shell .view-switch-btn:hover:not([data-active="true"]) { color: var(--wd-text); }
.wd-shell .view-switch-btn[data-active="true"] {
  background: var(--wd-raised); color: var(--wd-text); font-weight: 600;
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, .06);
}
.wd-shell .sort-switch { display: inline-flex; align-items: center; gap: 4px; }
.wd-shell .sort-select {
  height: 26px; padding: 0 8px; border-radius: 6px;
  border: 1px solid transparent; background: rgba(255, 255, 255, .06);
  color: rgba(255, 255, 255, .66); font-size: 11px; cursor: pointer;
  transition: background-color 200ms ease-out, color 200ms ease-out;
}
.wd-shell .sort-select:hover { background: rgba(255, 255, 255, .10); color: var(--wd-text); }
.wd-shell .sort-select:focus-visible { outline: 2px solid var(--wd-primary); outline-offset: 1px; }
.wd-shell .toolbar-result { margin-left: auto; font-size: 10.5px; color: rgba(255, 255, 255, .42); font-variant-numeric: tabular-nums; }

/* ---------- buttons: system fill, colour-only states ---------- */
.wd-shell .btn {
  height: 28px; padding: 0 11px;
  display: inline-flex; align-items: center; gap: 6px;
  border-radius: 6px; border: 1px solid var(--wd-hairline);
  background: rgba(255, 255, 255, .08); color: rgba(255, 255, 255, .82);
  cursor: pointer; white-space: nowrap; font-size: 12px; font-weight: 500;
  transition: background-color 200ms ease-out, border-color 200ms ease-out, color 200ms ease-out;
}
.wd-shell .btn:hover:not([disabled]) { background: rgba(255, 255, 255, .12); color: var(--wd-text); border-color: var(--wd-hairline-strong); }
.wd-shell .btn:active:not([disabled]) { background: rgba(255, 255, 255, .16); }
.wd-shell .btn:focus-visible { outline: 2px solid var(--wd-primary); outline-offset: 2px; }
.wd-shell .btn[disabled] {
  background: rgba(255, 255, 255, .12); color: rgba(255, 255, 255, .40);
  border-color: transparent; cursor: default;
}
.wd-shell .btn-primary {
  background: var(--wd-primary); border-color: transparent; color: #fff; font-weight: 500;
}
.wd-shell .btn-primary:hover:not([disabled]) {
  background: #2F95FF; border-color: transparent; color: #fff;
}
.wd-shell .btn-primary:active:not([disabled]) { background: #0A76E6; }
.wd-shell .btn-primary[disabled] { background: rgba(255, 255, 255, .12); color: rgba(255, 255, 255, .40); }
.wd-shell .btn-ghost { border-color: transparent; background: transparent; }
.wd-shell .btn-ghost:hover:not([disabled]) { background: rgba(255, 255, 255, .08); border-color: transparent; }
.wd-shell .btn-small { height: 24px; padding: 0 9px; font-size: 11px; }
.wd-shell .btn-icon { width: 26px; padding: 0; justify-content: center; font-size: 12px; }

/* ---------- shared atoms ---------- */
.wd-shell .chip {
  display: inline-flex; align-items: center; gap: 4px;
  padding: 2px 9px; border-radius: 999px; font-size: 11px; line-height: 18px;
  background: rgba(255, 255, 255, .06); color: rgba(255, 255, 255, .62);
  border: 1px solid transparent;
}
.wd-shell .chip-row { display: flex; flex-wrap: wrap; gap: 6px; }
.wd-shell .chip-button { border: 0; cursor: pointer; font-family: inherit; }
.wd-shell .chip-button:hover { background: var(--wd-primary-soft); color: var(--wd-primary-deep); }
.wd-shell .status-pill {
  display: inline-flex; align-items: center; gap: 5px;
  height: 21px; padding: 0 9px; border-radius: 999px;
  font-size: 10.5px; font-weight: 500; white-space: nowrap;
  background: var(--wd-slate-soft); color: rgba(255, 255, 255, .70);
}
.wd-shell .status-dot { width: 6px; height: 6px; border-radius: 50%; background: var(--wd-slate); flex: none; }
.wd-shell .tone-blue { background: var(--wd-primary-soft); color: var(--wd-primary-deep); }
.wd-shell .tone-blue .status-dot { background: var(--wd-primary); }
.wd-shell .tone-green { background: var(--wd-green-soft); color: var(--wd-green); }
.wd-shell .tone-green .status-dot { background: var(--wd-green); }
.wd-shell .tone-amber { background: var(--wd-amber-soft); color: var(--wd-amber); }
.wd-shell .tone-amber .status-dot { background: var(--wd-amber); }
.wd-shell .tone-red { background: var(--wd-red-soft); color: var(--wd-red); }
.wd-shell .tone-red .status-dot { background: var(--wd-red); }
.wd-shell .tone-slate { background: var(--wd-slate-soft); color: rgba(255, 255, 255, .68); }
.wd-shell .tone-slate .status-dot { background: var(--wd-slate); }
.wd-shell .is-muted { color: rgba(255, 255, 255, .44); font-style: italic; }
.wd-shell .mono { font-family: var(--wd-mono); font-size: 10.5px; color: rgba(255, 255, 255, .46); }
.wd-shell .prose { white-space: pre-wrap; overflow-wrap: anywhere; font-size: 12px; line-height: 19px; color: rgba(255, 255, 255, .66); }

/* ---------- empty / failure ---------- */
.wd-shell .empty-state {
  margin: 0 auto; max-width: 440px; padding: 56px 24px;
  text-align: center; display: flex; flex-direction: column; align-items: center; gap: 7px;
}
.wd-shell .empty-icon {
  width: 74px; height: 74px; border-radius: 16px;
  border: 1px solid var(--wd-hairline); background: var(--wd-surface);
  display: flex; align-items: center; justify-content: center;
  color: rgba(255, 255, 255, .44); margin-bottom: 12px;
  box-shadow: var(--wd-shadow-1);
}
.wd-shell .empty-title {
  margin: 0; font-family: var(--wd-serif); font-size: 20px; line-height: 26px;
  font-weight: 700; letter-spacing: -.01em; color: var(--wd-text);
}
.wd-shell .empty-copy { margin: 0 0 12px; font-size: 12px; line-height: 19px; color: rgba(255, 255, 255, .60); overflow-wrap: anywhere; }
.wd-shell .empty-meta { margin-top: 16px; font-size: 10.5px; line-height: 16px; color: rgba(255, 255, 255, .44); overflow-wrap: anywhere; }
.wd-shell .failure {
  border: 1px solid rgba(255, 69, 58, .22); border-radius: 10px;
  background: rgba(255, 69, 58, .10); padding: 13px 15px;
  display: flex; align-items: flex-start; gap: 11px;
  border-left: 3px solid var(--wd-red);
}
.wd-shell .failure-text { min-width: 0; flex: 1 1 auto; }
.wd-shell .failure-title { font-size: 12px; line-height: 18px; font-weight: 600; color: var(--wd-red); }
.wd-shell .failure-reason { font-size: 11.5px; line-height: 18px; color: rgba(255, 255, 255, .66); overflow-wrap: anywhere; }
.wd-shell .spinner {
  display: inline-block; width: 12px; height: 12px;
  border: 2px solid currentColor; border-top-color: transparent; border-radius: 50%;
  animation: wd-spin .9s linear infinite; opacity: .8;
}
@keyframes wd-spin { to { transform: rotate(360deg); } }

/* ---------- settings modal + export dialog: vibrancy sheets ---------- */
.wd-shell .modal-overlay {
  position: fixed; inset: 0; z-index: 40;
  display: flex; align-items: center; justify-content: center; padding: 24px;
  background: rgba(10, 10, 12, .48);
  -webkit-backdrop-filter: blur(24px) saturate(140%);
  backdrop-filter: blur(24px) saturate(140%);
}
.wd-shell .modal {
  width: min(452px, 100%); max-height: 86vh;
  display: flex; flex-direction: column;
  border-radius: 14px; border: 1px solid var(--wd-hairline-strong);
  background: rgba(44, 44, 46, .88);
  -webkit-backdrop-filter: blur(40px) saturate(160%);
  backdrop-filter: blur(40px) saturate(160%);
  box-shadow: var(--wd-shadow-3);
  overflow: hidden;
}
.wd-shell .modal-header { display: flex; align-items: center; gap: 9px; padding: 14px 18px; border-bottom: 1px solid var(--wd-hairline); }
.wd-shell .modal-title {
  margin: 0; font-family: var(--wd-serif); font-size: 17px; line-height: 22px;
  font-weight: 700; letter-spacing: -.01em;
}
.wd-shell .modal-content { padding: 14px 18px; display: flex; flex-direction: column; gap: 5px; overflow: auto; }
.wd-shell .modal-footer { display: flex; align-items: center; gap: 8px; padding: 12px 18px; border-top: 1px solid var(--wd-hairline); background: rgba(255, 255, 255, .03); }
.wd-shell .modal-footer .spacer { flex: 1 1 auto; }
/* The export dialog needs a wider box: it lists projects, and 452px clipped the
   company name on every row. */
.wd-shell .modal-wide { width: min(560px, 100%); }
.wd-shell .modal-lead {
  margin: 0 0 4px; font-size: 11.5px; line-height: 18px;
  color: rgba(255, 255, 255, .60);
}
/* ---------- export intents: the choice that decides what the form asks ---- */
.wd-shell .export-intent {
  display: grid; grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 8px; margin: 10px 0 4px;
}
.wd-shell .export-intent-btn {
  display: flex; flex-direction: column; gap: 2px; text-align: left;
  padding: 9px 10px; border-radius: 8px; cursor: pointer;
  background: rgba(255, 255, 255, .04); border: 1px solid var(--wd-hairline);
  font-family: inherit; transition: background-color 200ms ease-out, border-color 200ms ease-out;
}
.wd-shell .export-intent-btn:hover { background: rgba(255, 255, 255, .08); }
.wd-shell .export-intent-btn[data-active="true"] {
  background: var(--wd-primary-soft); border-color: rgba(10, 132, 255, .45);
}
.wd-shell .export-intent-label { font-size: 11.5px; line-height: 17px; font-weight: 600; color: var(--wd-text); }
.wd-shell .export-intent-hint { font-size: 10px; line-height: 14px; color: rgba(255, 255, 255, .46); }
.wd-shell .export-stage-filter {
  display: flex; align-items: center; gap: 6px; flex-wrap: wrap;
  padding: 6px 0 2px;
}
.wd-shell .export-stage-filter .btn[data-active="true"] {
  background: var(--wd-primary-soft); border-color: rgba(10, 132, 255, .45); color: var(--wd-primary-deep);
}
.wd-shell .export-stage-filter .btn[data-zero="true"] { opacity: .45; }
.wd-shell .export-stage-count {
  margin-left: 5px; font-size: 9.5px; font-variant-numeric: tabular-nums;
  color: rgba(255, 255, 255, .44);
}

.wd-shell .export-toolbar {
  display: flex; align-items: center; gap: 7px;
  padding: 8px 0 6px;
}
.wd-shell .export-count {
  margin-left: auto; font-size: 10.5px; line-height: 16px;
  color: rgba(255, 255, 255, .46); font-variant-numeric: tabular-nums;
}
.wd-shell .export-list {
  list-style: none; margin: 0; padding: 0;
  max-height: 42vh; overflow: auto;
  border: 1px solid var(--wd-hairline); border-radius: 8px;
}
.wd-shell .export-row {
  display: flex; align-items: flex-start; gap: 9px;
  padding: 8px 11px; cursor: pointer;
  border-bottom: 1px solid var(--wd-hairline);
  transition: background-color 200ms ease-out;
}
.wd-shell .export-list li:last-child .export-row { border-bottom: 0; }
.wd-shell .export-row:hover { background: rgba(255, 255, 255, .04); }
.wd-shell .export-row[data-selected="true"] { background: var(--wd-primary-soft); }
.wd-shell .export-row input[type="checkbox"] { accent-color: var(--wd-primary); flex: none; margin: 2px 0 0; }
.wd-shell .export-row-text { display: flex; flex-direction: column; gap: 1px; min-width: 0; }
.wd-shell .export-row-name {
  font-size: 11.5px; line-height: 17px; font-weight: 600; color: var(--wd-text);
  overflow-wrap: anywhere;
}
.wd-shell .export-row-meta {
  font-size: 10.5px; line-height: 15px;
  color: rgba(255, 255, 255, .46); font-variant-numeric: tabular-nums;
}
.wd-shell .checkbox-row {
  display: flex; align-items: center; gap: 10px;
  padding: 9px 11px; border-radius: 8px; cursor: pointer;
  border: 1px solid transparent; transition: background-color 200ms ease-out, border-color 200ms ease-out;
}
.wd-shell .checkbox-row:hover { background: rgba(255, 255, 255, .05); }
.wd-shell .checkbox-row[data-selected="true"] { border-color: var(--wd-hairline); background: rgba(255, 255, 255, .05); }
.wd-shell .checkbox-row input[type="radio"] { accent-color: var(--wd-primary); flex: none; margin: 0; }
.wd-shell .field { display: flex; flex-direction: column; gap: 5px; }
.wd-shell .field-label { font-size: 12px; color: rgba(255, 255, 255, .66); }
.wd-shell .input {
  height: 28px; width: 94px; padding: 0 9px; border-radius: 6px;
  border: 1px solid var(--wd-hairline); background: rgba(255, 255, 255, .06);
  color: var(--wd-text); font-variant-numeric: tabular-nums;
  transition: border-color 200ms ease-out, background-color 200ms ease-out;
}
.wd-shell .input:focus-visible { outline: 2px solid var(--wd-primary); outline-offset: 1px; }
.wd-shell .form-error { margin: 2px 0 0; font-size: 11px; color: var(--wd-red); }
.wd-shell .inline-field { display: flex; align-items: center; gap: 9px; padding: 4px 11px 4px 35px; }
.wd-shell .helper-box {
  margin-top: 7px; padding: 9px 11px; border-radius: 8px;
  background: rgba(255, 255, 255, .04); border: 1px solid var(--wd-hairline);
  font-size: 11px; line-height: 17px; color: rgba(255, 255, 255, .46);
}

/* ---------- sidebar glyph ---------- */
.wd-glyph { display: block; }

/* ---------- responsive: keep the toolbar one line, then let it wrap ---------- */
@media (max-width: 1180px) {
  .wd-shell .module-rail { min-height: 48px; height: auto; padding: 6px 20px; flex-wrap: wrap; row-gap: 4px; }
  .wd-shell .page-header-text { padding: 16px 20px 8px; }
  .wd-shell .toolbar { margin: 2px 20px 6px; }
  .wd-shell .page-body { padding: 10px 20px 32px; }
  .wd-shell .page-footer { padding: 6px 20px; }
}
@media (max-width: 860px) {
  .wd-shell .module-rail-hint { display: none; }
  .wd-shell .module-rail { gap: 4px; }
  .wd-shell .header-actions { flex-wrap: wrap; row-gap: 4px; }
  .wd-shell .page-title { font-size: 22px; line-height: 28px; }
  .wd-shell .page-subtitle { font-size: 12px; }
}
@media (prefers-reduced-motion: reduce) {
  .wd-shell .spinner { animation-duration: 2.4s; }
  .wd-shell .btn, .wd-shell .filter-chip, .wd-shell .search-box, .wd-shell .view-switch-btn,
  .wd-shell .module-tab, .wd-shell .sort-select, .wd-shell .export-intent-btn,
  .wd-shell .export-row, .wd-shell .checkbox-row, .wd-shell .search-clear, .wd-shell .input {
    transition: none;
  }
}
`
