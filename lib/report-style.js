/**
 * The stylesheet for the POC 3.2 report page.
 *
 * ## Two screens, one document
 *
 * The page is one HTML file with two screens: the worksheet the colleague fills
 * in, and a read-only dossier of the project. The top bar carries a two-tab
 * switcher; only one screen is displayed at a time.
 *
 * The visual split is the point, not decoration. Everything the colleague may
 * EDIT sits on the worksheet — every input is an inset field, so "this one is
 * mine to fill" is legible at a glance. Everything they may only READ sits on
 * the second screen, which has no inputs at all. The previous design mixed both
 * in one column of bordered cards, and the practical result was that nobody
 * could tell which boxes were theirs to fill.
 *
 * ## The same material as the dashboard
 *
 * This export is the dashboard's offline sibling, so it wears the same macOS
 * "vibrancy" material rather than a separate paper theme:
 *
 * 1. Three greys, one hierarchy. `#1C1C1E` is the window, `#2C2C2E` is the
 *    sheet, `#3A3A3C` is chrome (top bar, footer, selected controls). Depth is a
 *    lightness step plus one 1px white-10% hairline; never a thick border.
 * 2. Serif titles, system sans body, mono for ids and numbers. The serif/sans
 *    dialogue is what separates this from a generic dark form.
 * 3. Blue is the only accent (`#0A84FF`); green/amber/red are judgement colours
 *    and never chrome.
 * 4. Colour-only motion, 200ms ease-out. No lift, no scale.
 * 5. Desktop density: 13px body, 11px labels, 52px chrome bars.
 *
 * ## Everything is scoped under `.rp-app`
 *
 * The document is opened from `file://` and shares a machine with nothing else,
 * but the generated page still owns only its own `main#app` element. Scoping
 * every selector keeps that boundary honest and makes the stylesheet safe to
 * embed next to any other content in the same file.
 *
 * ## No external resources
 *
 * Fonts are named, never fetched: a `file://` page that requests a webfont gets
 * a blocked request and a flash of fallback text on a colleague's laptop with no
 * network. The stacks below degrade to the platform's own faces.
 */
export const REPORT_STYLE = `
/* The palette lives on :root, not on .rp-app, because the body element needs the canvas
   colour too. Scoping the variables to the app shell left an 8px browser-default
   margin and a white strip around the whole page — the one thing a document
   opened from file:// must not have. It also declares a dark colour-scheme so
   native date pickers and select menus open dark instead of flashing white. */
:root{
  color-scheme:dark;
  --canvas:#1C1C1E; --paper:#2C2C2E;
  --ink:rgba(255,255,255,.94); --ink2:rgba(255,255,255,.70); --ink3:rgba(255,255,255,.52); --ink4:rgba(255,255,255,.40);
  --line:rgba(255,255,255,.10); --line2:rgba(255,255,255,.07); --line3:rgba(255,255,255,.14);
  --accent:#0A84FF; --accent-deep:#409CFF; --accent-soft:rgba(10,132,255,.18); --accent-line:rgba(10,132,255,.38);
  --mint:#30D158; --green-soft:rgba(48,209,88,.16);
  --flag:#FF9F0A; --flag-soft:rgba(255,159,10,.16);
  --stop:#FF453A; --stop-soft:rgba(255,69,58,.16);
  --mute-soft:rgba(142,142,147,.18);
  --shadow-2:inset 0 1px 0 rgba(255,255,255,.07),0 8px 24px rgba(0,0,0,.34);
  --shadow-3:inset 0 1px 0 rgba(255,255,255,.07),0 24px 64px rgba(0,0,0,.50);
  --sans:-apple-system,BlinkMacSystemFont,'SF Pro Text','PingFang SC','Helvetica Neue','Microsoft YaHei',system-ui,sans-serif;
  --serif:'New York','Songti SC','Noto Serif SC','Source Han Serif SC',SimSun,Georgia,'Times New Roman',serif;
  --mono:'SF Mono',ui-monospace,SFMono-Regular,Menlo,'Cascadia Mono',Consolas,monospace;
}
html,body{
  margin:0; padding:0;
  background:var(--canvas); color:var(--ink);
  font-family:var(--sans); font-size:13px; line-height:1.5;
  -webkit-font-smoothing:antialiased; -moz-osx-font-smoothing:grayscale;
}
/* The hidden attribute must win over the display rules below: a flex button with
   display set ignores it, which left controls visible when the page meant to hide
   them (the "add plan" link while the plan group was closed). */
[hidden]{display:none!important}
.rp-app{
  background:var(--canvas);
  padding-bottom:88px; margin:0;
}
.rp-app *{box-sizing:border-box;margin:0;padding:0}
.rp-app button{font:inherit;color:inherit;background:none;border:0;cursor:pointer}
.rp-app input,.rp-app textarea,.rp-app select{font:inherit;color:inherit;background:none;border:0;outline:0;width:100%}
.rp-app textarea{resize:none;overflow:hidden}
.rp-app :focus-visible{outline:2px solid var(--accent);outline-offset:2px}
.rp-app ::selection{background:rgba(10,132,255,.35);color:#fff}
.rp-app *{scrollbar-width:thin;scrollbar-color:rgba(255,255,255,.22) transparent}
.rp-app ::-webkit-scrollbar{width:10px;height:10px}
.rp-app ::-webkit-scrollbar-thumb{background:rgba(255,255,255,.18);border-radius:999px;border:3px solid transparent;background-clip:content-box}
.rp-app .rp-sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}

/* ---------- top bar ---------- */
.rp-top{position:sticky;top:0;z-index:50;height:52px;display:flex;align-items:center;justify-content:space-between;padding:0 40px;background:rgba(58,58,60,.88);border-bottom:1px solid var(--line);-webkit-backdrop-filter:blur(30px) saturate(160%);backdrop-filter:blur(30px) saturate(160%)}
.rp-top-l,.rp-top-r{display:flex;align-items:center}
.rp-top-l{gap:12px}
.rp-dot{width:7px;height:7px;border-radius:50%;background:var(--accent);flex:none}
.rp-top .rp-id{font-family:var(--mono);font-size:11px;letter-spacing:.8px;color:var(--accent-deep)}
.rp-vsep{width:1px;height:12px;background:var(--line3)}
.rp-top .rp-act{font-size:12px;color:var(--ink2)}
.rp-top-r{gap:16px}
.rp-savestate{font-family:var(--mono);font-size:10px;letter-spacing:.5px;color:var(--ink4);transition:color .2s}
.rp-savestate.is-flash{color:var(--mint)}
.rp-tabs{display:flex;gap:2px;padding:2px;background:rgba(255,255,255,.06);border-radius:8px}
.rp-tab{padding:5px 12px;border-radius:6px;font-size:11px;font-weight:500;color:rgba(255,255,255,.58);transition:background-color .2s,color .2s}
.rp-tab:hover{color:var(--ink)}
.rp-tab[aria-selected="true"]{background:var(--accent-soft);color:var(--ink);font-weight:600}
.rp-tab[disabled]{opacity:.45;cursor:not-allowed}
.rp-tab[disabled]:hover{background:transparent;color:rgba(255,255,255,.58)}

/* ---------- screens ---------- */
.rp-screen{display:none;padding:40px 0 32px}
.rp-screen.is-on{display:block}
.rp-paper{width:1080px;margin:0 auto;background:var(--paper);border:1px solid var(--line);border-radius:14px;box-shadow:var(--shadow-3);padding:52px 60px}

/* ---------- head ---------- */
.rp-eyebrow{display:flex;align-items:center;justify-content:space-between;padding-bottom:18px}
.rp-eyebrow-l{display:flex;align-items:center;gap:10px}
.rp-eyebrow .rp-tagline{font-family:var(--mono);font-size:10.5px;letter-spacing:1.8px;color:var(--accent-deep)}
.rp-rule{width:34px;height:1px;background:var(--accent-line);flex:none}
.rp-eyebrow .rp-when{font-size:11px;color:var(--ink3)}
.rp-eyebrow .rp-pages{font-family:var(--mono);font-size:10.5px;letter-spacing:1.2px;color:var(--ink4)}
.rp-h1{font-family:var(--serif);font-size:38px;font-weight:700;letter-spacing:-.01em;line-height:1.35;color:var(--ink)}
.rp-subline{display:flex;align-items:center;gap:16px;padding-top:10px;flex-wrap:wrap}
.rp-chip-stage{display:inline-flex;align-items:center;gap:7px;padding:4px 11px;background:var(--accent-soft);border:1px solid rgba(10,132,255,.28);border-radius:999px}
.rp-chip-stage i{width:5px;height:5px;border-radius:50%;background:var(--accent);flex:none}
.rp-chip-stage b{font-size:11px;font-weight:500;color:var(--accent-deep);font-family:var(--mono)}
.rp-subline .rp-muted{font-size:11.5px;color:var(--ink3)}
.rp-vsep2{width:1px;height:11px;background:var(--line);flex:none}
.rp-subline .rp-st{font-size:11.5px;color:var(--ink2)}

.rp-facts{display:flex;align-items:flex-end;padding-top:24px;flex-wrap:wrap;gap:14px 0}
.rp-fact{flex:1 1 18%;min-width:150px;padding-left:20px;border-left:1px solid var(--line2)}
.rp-fact:first-child{padding-left:0;border-left:0}
.rp-fact dt{font-size:10.5px;color:var(--ink3);margin-bottom:6px}
.rp-fact dd{font-size:12.5px;font-weight:500;color:var(--ink);line-height:1.4;word-break:break-word}
.rp-fact dd.is-empty{color:var(--ink4);font-weight:400}
.rp-hairline{height:1px;background:var(--line3);margin-top:22px}

.rp-guide{display:flex;align-items:center;gap:12px;padding:22px 0;flex-wrap:wrap}
.rp-guide svg{flex:none;color:var(--accent)}
.rp-guide p{flex:1;font-size:12px;color:var(--ink2);min-width:240px}
.rp-guide a{display:inline-flex;align-items:center;gap:4px;font-size:12px;font-weight:500;color:var(--accent-deep);text-decoration:none;flex:none;cursor:pointer}
.rp-guide a:hover{color:var(--accent)}

/* ---------- section head ---------- */
.rp-sechead{display:flex;align-items:center;justify-content:space-between;padding:26px 0 16px;gap:16px}
.rp-secl{display:flex;align-items:center;gap:11px;min-width:0}
.rp-secnum{width:26px;height:26px;border-radius:50%;flex:none;display:flex;align-items:center;justify-content:center;background:rgba(255,255,255,.06);border:1px solid var(--line);color:var(--accent-deep);font-family:var(--mono);font-size:11.5px;font-weight:600}
.rp-secnum.is-hollow{background:transparent;border:1px solid var(--line);color:var(--ink3)}
.rp-sectitle{font-size:17px;font-weight:600;color:var(--ink);letter-spacing:-.1px}
.rp-secsub{font-size:11.5px;color:var(--ink3);padding-top:2px}
.rp-secnote{font-size:11px;color:var(--ink4);flex:none}
/* Every section after the first opens with a hairline, the way a printed form
   separates its numbered blocks. Without it the page reads as one long scroll. */
.rp-section-rule{border-top:1px solid var(--line2)}
.rp-pill{padding:4px 10px;background:rgba(255,255,255,.06);border-radius:999px;font-family:var(--mono);font-size:10.5px;color:var(--ink2);flex:none}

/* ---------- plan card ---------- */
.rp-plan{border-top:1px solid var(--line2)}
.rp-plan.is-open{background:rgba(255,255,255,.035);border-top-color:transparent;border-radius:10px}
.rp-planhead{display:flex;align-items:center;gap:14px;padding:15px 16px;flex-wrap:wrap}
.rp-planid{font-family:var(--mono);font-size:10px;letter-spacing:.4px;color:var(--ink4);flex:none}
.rp-plangoal{font-size:13.5px;font-weight:500;flex:1 1 200px;min-width:0;word-break:break-word;color:var(--ink)}
.rp-planmeta{font-size:11px;color:var(--ink3);flex:none}
.rp-seg{display:inline-flex;border:1px solid var(--line);border-radius:8px;overflow:hidden;flex:none;background:rgba(255,255,255,.04)}
.rp-seg button{padding:6px 11px;font-size:11px;color:var(--ink3);background:transparent;border-left:1px solid var(--line);transition:background-color .2s,color .2s}
.rp-seg button:first-child{border-left:0}
.rp-seg button:hover{background:rgba(255,255,255,.08);color:var(--ink2)}
.rp-seg button[aria-pressed="true"]{background:var(--accent-soft);color:var(--accent-deep);font-weight:600}
.rp-seg button[aria-pressed="true"]:hover{background:var(--accent-soft)}

.rp-planbody{padding:0 16px 18px}
.rp-f{margin-bottom:16px}
.rp-f:last-child{margin-bottom:0}
.rp-label{display:flex;align-items:center;gap:6px;font-family:var(--mono);font-size:10px;letter-spacing:.9px;color:var(--ink3);margin-bottom:7px;flex-wrap:wrap}
.rp-label .rp-req{color:var(--accent-deep)}
.rp-label .rp-hint{font-family:var(--sans);letter-spacing:0;font-size:10.5px;color:var(--ink4)}
/* A standalone hint is prose, not a label suffix. Without its own rule it fell
   back to the 13px body size in full ink and read as a paragraph of the form
   itself — the words a colleague skims and ignores are exactly the ones that
   explain what the section wants. */
p.rp-hint{font-size:12px;line-height:1.7;color:var(--ink3)}
.rp-box{background:rgba(255,255,255,.055);border:1px solid var(--line);border-radius:8px;padding:10px 12px}
.rp-box.is-quiet{background:rgba(255,255,255,.04);border-color:var(--line2)}
.rp-box:focus-within{border-color:var(--accent-line);box-shadow:0 0 0 3px rgba(10,132,255,.22)}
.rp-box.is-error{border-color:var(--stop);background:var(--stop-soft)}
.rp-box textarea,.rp-box input{font-size:12.5px;line-height:1.75;color:var(--ink)}
.rp-box input::placeholder,.rp-box textarea::placeholder{color:var(--ink4)}
.rp-err{color:var(--stop);font-size:11px;padding-top:5px}
.rp-err-general{display:block;padding:0 0 10px}
.rp-addline{display:inline-flex;align-items:center;gap:5px;font-size:11px;font-weight:500;color:var(--accent-deep);padding:2px 0}
.rp-addline:hover{color:var(--accent)}

.rp-two{display:flex;gap:20px;align-items:flex-start}
.rp-two>.rp-f{flex:1;margin-bottom:0;min-width:0}
.rp-chips{display:flex;flex-wrap:wrap;gap:7px}
.rp-chip{display:inline-flex;align-items:center;gap:5px;padding:5px 9px;border:1px solid var(--line);border-radius:7px;background:rgba(255,255,255,.04);font-family:var(--mono);font-size:10.5px;color:var(--ink3);transition:background-color .2s,border-color .2s,color .2s}
.rp-chip:hover{border-color:var(--line3);color:var(--ink2)}
.rp-chip[aria-pressed="true"]{background:var(--accent-soft);border-color:var(--accent-line);color:var(--accent-deep)}
.rp-chip svg{flex:none}

.rp-collapsed{display:flex;align-items:center;gap:14px;padding:12px 16px;border-bottom:1px solid var(--line2);flex-wrap:wrap}
.rp-collapsed .rp-box{flex:1 1 200px}
.rp-collapsed .rp-box input{font-size:12px;color:var(--ink4)}
.rp-mini{display:inline-flex;align-items:center;gap:5px;padding:5px 9px;flex:none;border:1px solid var(--line);border-radius:7px;background:rgba(255,255,255,.04);font-size:10.5px;color:var(--ink2);transition:background-color .2s,border-color .2s,color .2s}
.rp-mini:hover{border-color:var(--line3);background:rgba(255,255,255,.08);color:var(--ink)}
.rp-mini svg{color:var(--ink3);flex:none}
.rp-mini[data-n="1"]{border-color:var(--accent-line);background:var(--accent-soft);color:var(--accent-deep)}
.rp-mini[data-n="1"] svg{color:var(--accent-deep)}
.rp-plangoal.is-muted{color:var(--ink4)}
.rp-planfoot{display:flex;align-items:center;gap:18px;padding-top:16px}
/* Preview rows: one block per work item, so a line's answer and its customer
   feedback read together instead of as one flat key/value table. */
.rp-prev-item{padding-top:16px}
.rp-prev-head{display:flex;align-items:baseline;gap:10px;flex-wrap:wrap}
.rp-prev-tag{font-family:var(--mono);font-size:10px;letter-spacing:.4px;color:var(--ink4);flex:none}
.rp-prev-title{font-size:13px;font-weight:500;color:var(--ink);word-break:break-word}

/* The "nothing happened this round" option.
   It is a statement about the whole round, not a chip in a row, so it owns the
   full width and keeps its own type scale. Rendered as a bordered inline chip it
   wrapped onto three lines in a 174px box next to nothing — the one control a
   colleague is most likely to reach for, and the least legible thing on screen. */
.rp-noop{display:flex;align-items:flex-start;gap:11px;width:100%;padding:13px 16px;border:1px solid var(--line);border-radius:10px;background:rgba(255,255,255,.035);cursor:pointer;transition:border-color .2s,background-color .2s}
.rp-noop:hover{border-color:var(--line3)}
.rp-noop:focus-within{border-color:var(--accent-line);box-shadow:0 0 0 3px rgba(10,132,255,.22)}
.rp-noop input[type=checkbox]{width:14px;height:14px;margin-top:2px;flex:none;accent-color:var(--accent);cursor:pointer}
.rp-noop .rp-noop-t{display:block;font-size:13px;font-weight:500;color:var(--ink);transition:color .2s}
.rp-noop .rp-noop-s{display:block;font-size:11px;line-height:1.5;color:var(--ink3);padding-top:3px}
.rp-noop[data-n="1"]{border-color:var(--accent-line);background:var(--accent-soft)}
.rp-noop[data-n="1"] .rp-noop-t{color:var(--accent-deep)}
.rp-noop-spacer{height:14px}

/* ---------- three-up ---------- */
.rp-three{display:flex;gap:14px;flex-wrap:wrap}
.rp-three>.rp-f{flex:1 1 28%;margin-bottom:0;min-width:170px}
.rp-select{display:flex;align-items:center;justify-content:space-between;gap:8px;background:rgba(255,255,255,.055);border:1px solid var(--line);border-radius:8px;padding:10px 12px}
.rp-select.is-error{border-color:var(--stop);background:var(--stop-soft)}
.rp-select span{font-size:12.5px}
.rp-select svg{flex:none;color:var(--ink4)}
.rp-select input[type=date]{font-family:var(--mono);font-size:12.5px;cursor:pointer}
.rp-select select{font-size:12.5px;cursor:pointer;appearance:none;padding-right:4px}
.rp-select select option{background:var(--paper);color:var(--ink)}

/* ---------- choice ---------- */
.rp-choice{display:flex;gap:10px;padding-bottom:20px;flex-wrap:wrap}
.rp-choice button{display:inline-flex;align-items:center;gap:8px;padding:9px 15px;border:1px solid var(--line);border-radius:8px;background:rgba(255,255,255,.04);font-size:12px;color:var(--ink2);transition:background-color .2s,border-color .2s,color .2s}
.rp-choice button:hover{border-color:var(--line3);color:var(--ink)}
.rp-choice button[aria-pressed="true"]{background:var(--accent-soft);border-color:var(--accent-line);color:var(--accent-deep);font-weight:600}
.rp-choice button[aria-pressed="true"] svg{color:var(--accent-deep)}
.rp-choice button svg{color:var(--ink4);flex:none}
.rp-choice.is-error button{border-color:var(--stop)}

.rp-prow{display:flex;gap:12px;align-items:flex-end;margin-bottom:12px;flex-wrap:wrap}
.rp-prow>.rp-f{margin-bottom:0}
.rp-prow .rp-grow{flex:1 1 260px;min-width:0}
.rp-prow .rp-w180{width:180px;flex:0 0 auto}
.rp-prow .rp-w160{width:160px;flex:0 0 auto}
.rp-delbtn{width:38px;height:38px;display:flex;align-items:center;justify-content:center;border:1px solid var(--line2);border-radius:8px;color:var(--ink4);flex:none}
.rp-delbtn:hover{border-color:var(--stop);background:var(--stop-soft);color:var(--stop)}

/* ---------- accordion ---------- */
.rp-acc{border-top:1px solid var(--line2);margin-top:18px}
.rp-acchead{display:flex;align-items:center;justify-content:space-between;padding:22px 0;width:100%;text-align:left;gap:12px}
.rp-accl{display:flex;align-items:center;gap:12px;min-width:0}
.rp-accl>svg{color:var(--ink3);flex:none;transition:transform .2s}
.rp-acc[data-open="1"] .rp-accl>svg{transform:rotate(180deg)}
.rp-acctitle{font-size:14.5px;font-weight:500}
.rp-accsub{font-size:11px;color:var(--ink3);padding-top:2px}
.rp-accopt{font-family:var(--mono);font-size:10px;letter-spacing:1px;color:var(--ink4);flex:none}
.rp-accbody{padding-bottom:24px;display:none}
.rp-acc[data-open="1"] .rp-accbody{display:block}

.rp-stagetabs{display:flex;gap:6px;padding-bottom:16px;flex-wrap:wrap}
.rp-stagetabs button{display:inline-flex;align-items:center;gap:8px;padding:8px 13px;border:1px solid var(--line);border-radius:8px;background:rgba(255,255,255,.04);font-size:12px;color:var(--ink2);transition:background-color .2s,border-color .2s,color .2s}
.rp-stagetabs button:hover{border-color:var(--line3);color:var(--ink)}
.rp-stagetabs button[aria-selected="true"]{background:var(--accent-soft);border-color:var(--accent-line);color:var(--accent-deep);font-weight:600}
.rp-stagetabs .rp-code{font-family:var(--mono);font-size:11px;color:var(--ink3)}
.rp-stagetabs button[aria-selected="true"] .rp-code{color:var(--accent-deep)}
.rp-stagetabs .rp-pip{width:5px;height:5px;border-radius:50%;background:var(--mint);flex:none}

.rp-panel{background:rgba(255,255,255,.035);border:1px solid var(--line2);border-radius:10px;padding:18px 20px}
.rp-panelhead{display:flex;align-items:center;justify-content:space-between;margin-bottom:14px;gap:12px;flex-wrap:wrap}
.rp-panelhead .rp-l{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.rp-panelhead .rp-stagecode{font-family:var(--mono);font-size:10.5px;letter-spacing:.8px;color:var(--ink2)}
.rp-panelhead .rp-count{font-family:var(--mono);font-size:10px;color:var(--ink4)}
.rp-panel .rp-box{background:rgba(0,0,0,.18)}
/* ---------- dossier ---------- */
.rp-lead{font-size:12.5px;color:var(--ink2);line-height:1.8;max-width:760px;padding-top:12px}
.rp-stats{display:flex;padding-top:26px;flex-wrap:wrap;gap:16px 0}
.rp-stat{flex:1 1 18%;min-width:120px;padding-left:18px;border-left:1px solid var(--line2)}
.rp-stat:first-child{padding-left:0;border-left:0}
.rp-stat dt{font-family:var(--mono);font-size:10px;letter-spacing:.7px;color:var(--ink3);margin-bottom:5px}
.rp-stat dd{font-family:var(--serif);font-size:20px;font-weight:600;line-height:1.2;color:var(--ink)}
.rp-hairline2{height:1px;background:var(--line3);margin-top:22px}

.rp-dsechead{display:flex;align-items:flex-end;justify-content:space-between;padding:34px 0 16px;gap:16px;flex-wrap:wrap}
.rp-dsecl{display:flex;align-items:flex-end;gap:11px}
.rp-dsecnum{font-family:var(--mono);font-size:10.5px;letter-spacing:1.5px;color:var(--accent-deep);padding-bottom:4px}
.rp-dsectitle{font-family:var(--serif);font-size:21px;font-weight:700;letter-spacing:-.01em;line-height:1.3;color:var(--ink)}
.rp-dsecnote{font-size:11px;color:var(--ink3);text-align:right;max-width:280px}

.rp-arg{display:flex;gap:30px;padding:16px 0;border-top:1px solid var(--line2);align-items:flex-start}
.rp-arg dt{width:170px;flex:none;font-size:11.5px;font-weight:500;color:var(--ink2);line-height:1.6}
.rp-arg dd{flex:1;font-size:12.5px;line-height:1.85;white-space:pre-wrap;word-break:break-word;color:var(--ink)}
.rp-arg dd.is-empty{color:var(--ink4);font-style:italic;line-height:1.6}

.rp-warn{display:flex;align-items:center;gap:10px;padding:12px 14px;margin-top:14px;background:var(--flag-soft);border-left:2px solid var(--flag);border-radius:8px;font-size:11.5px;color:var(--flag);line-height:1.6}
.rp-warn svg{flex:none}

.rp-cols{display:flex;gap:24px;padding-bottom:22px}
.rp-col{flex:1;padding-left:20px;border-left:1px solid var(--line2);min-width:0}
.rp-col:first-child{padding-left:0;border-left:0}
.rp-col dt{font-family:var(--mono);font-size:10px;letter-spacing:.8px;color:var(--ink3);margin-bottom:7px}
.rp-col dd{font-size:12px;line-height:1.7;word-break:break-word}

.rp-hrow{display:flex;align-items:center;justify-content:space-between;padding:6px 0 10px;border-top:1px solid var(--line2);gap:12px}
.rp-hrow b{font-size:12px;font-weight:600;color:var(--ink2)}
.rp-hrow span{font-size:10.5px;color:var(--ink4)}

.rp-row{display:flex;align-items:center;gap:18px;padding:12px 0;border-top:1px solid var(--line2);flex-wrap:wrap}
.rp-row .rp-rid{width:62px;flex:none;font-family:var(--mono);font-size:10.5px;color:var(--ink4)}
.rp-row .rp-rt{width:140px;flex:none;font-size:12.5px;font-weight:500}
.rp-row .rp-rd{flex:1 1 200px;font-size:12px;color:var(--ink2);line-height:1.5;min-width:0}
.rp-row .rp-rw{flex:1 1 220px;min-width:0}
.rp-row .rp-rsub{font-size:11.5px;color:var(--ink2);line-height:1.5;padding-top:3px}
.rp-tagchip{padding:3px 10px;border-radius:999px;font-size:10.5px;font-weight:500;flex:none;text-align:center;min-width:74px}
.rp-tagchip.is-ok{background:var(--green-soft);color:var(--mint)}
.rp-tagchip.is-warn{background:var(--flag-soft);color:var(--flag)}
.rp-tagchip.is-mute{background:var(--mute-soft);color:var(--ink2)}
.rp-rright{width:110px;flex:none;text-align:right}
.rp-rright .rp-st{font-size:11px;font-weight:500}
.rp-rright .rp-ev{font-family:var(--mono);font-size:10px;color:var(--ink4);padding-top:3px}

.rp-round{display:flex;gap:24px;padding:20px 0;border-top:1px solid var(--line2);align-items:flex-start}
.rp-round.is-hidden{display:none}
.rp-roundgut{width:78px;flex:none;text-align:right}
.rp-roundgut .rp-seq{font-family:var(--serif);font-size:17px;font-weight:600;line-height:1.2;color:var(--ink)}
.rp-roundgut .rp-date{font-family:var(--mono);font-size:10px;color:var(--ink4);padding-top:6px}
.rp-roundc{flex:1;min-width:0}
.rp-tagrow{display:flex;align-items:center;gap:8px;margin-bottom:9px;flex-wrap:wrap}
.rp-tag{font-size:10.5px;padding:3px 8px;border-radius:999px;background:rgba(255,255,255,.06);color:var(--ink2)}
.rp-tag.is-acc{background:var(--accent-soft);color:var(--accent-deep)}
.rp-tagrow .rp-fill{flex:1;min-width:0}
.rp-tagrow .rp-pct{font-family:var(--mono);font-size:10.5px;color:var(--ink3)}
.rp-roundc p{font-size:12.5px;line-height:1.85;white-space:pre-wrap;word-break:break-word;color:var(--ink)}
.rp-roundf{display:flex;align-items:center;gap:16px;padding-top:9px;font-size:10.5px;color:var(--ink3);flex-wrap:wrap}
.rp-roundf .rp-ids{font-family:var(--mono);color:var(--accent-deep);letter-spacing:.4px}
.rp-roundf i{width:3px;height:3px;border-radius:50%;background:var(--ink4);flex:none}
/* Per-line customer feedback: the ledger keeps it on the line, so the dossier
   prints it under the round with the work item it belongs to. */
.rp-feedback{margin-top:10px;padding:10px 12px;background:rgba(255,255,255,.035);border:1px solid var(--line2);border-radius:8px;display:flex;flex-direction:column;gap:6px}
.rp-fbrow{display:flex;gap:10px;align-items:baseline;flex-wrap:wrap}
.rp-fbtitle{flex:none;font-size:11px;color:var(--ink3)}
.rp-fbtext{flex:1;min-width:200px;font-size:12px;color:var(--ink2);line-height:1.7;word-break:break-word}
.rp-older{display:inline-flex;align-items:center;gap:8px;font-size:11px;color:var(--ink3);padding-top:16px}
.rp-older:hover{color:var(--ink)}
.rp-older svg{flex:none;transition:transform .2s}
.rp-older[aria-expanded="true"] svg{transform:rotate(180deg)}

.rp-cards4{display:flex;gap:12px;padding-bottom:10px;flex-wrap:wrap}
.rp-card4{flex:1 1 20%;min-width:130px;padding:16px;border:1px solid var(--line2);border-radius:10px;background:rgba(255,255,255,.035)}
.rp-card4 dt{font-family:var(--mono);font-size:10px;letter-spacing:.8px;color:var(--ink3);margin-bottom:6px}
.rp-card4 .rp-v{display:flex;align-items:flex-end;gap:5px}
.rp-card4 .rp-v b{font-family:var(--serif);font-size:28px;font-weight:600;line-height:1.1;color:var(--ink)}
.rp-card4 .rp-v span{font-size:12px;color:var(--ink3);padding-bottom:3px}
.rp-card4 .rp-n{font-size:10.5px;color:var(--ink4);padding-top:6px;line-height:1.5}
.rp-t-flag{color:var(--flag)}
.rp-t-stop{color:var(--stop)}
.rp-t-mute{color:var(--ink2)}

.rp-emptybox{display:flex;flex-direction:column;align-items:center;gap:8px;padding:20px 22px;background:rgba(255,255,255,.035);border-radius:10px;text-align:center}
.rp-emptybox svg{color:var(--ink4)}
.rp-emptybox b{font-size:12.5px;font-weight:500;color:var(--ink2)}
.rp-emptybox span{font-size:11px;color:var(--ink4)}
.rp-pfoot{text-align:center;font-size:11px;color:var(--ink3);padding-top:26px}

/* ---------- footer bar ---------- */
.rp-bar{position:fixed;left:0;right:0;bottom:0;z-index:40;height:64px;display:flex;align-items:center;justify-content:space-between;padding:0 40px;background:rgba(28,28,30,.90);border-top:1px solid var(--line);-webkit-backdrop-filter:blur(30px) saturate(160%);backdrop-filter:blur(30px) saturate(160%);gap:16px}
.rp-bar-l{display:flex;align-items:center;gap:16px;min-width:0}
.rp-ring{width:26px;height:26px;border-radius:50%;flex:none;display:flex;align-items:center;justify-content:center;background:conic-gradient(var(--accent) calc(var(--p,0) * 1%), rgba(255,255,255,.10) 0)}
.rp-ring i{width:20px;height:20px;border-radius:50%;background:#1C1C1E;display:flex;align-items:center;justify-content:center;font-family:var(--mono);font-size:9px;font-style:normal;color:var(--accent-deep)}
.rp-ring.is-done{background:var(--mint)}
.rp-ring.is-done i{background:var(--mint);color:#0B2A16}
.rp-bartxt{min-width:0}
.rp-barmain{font-size:12.5px;font-weight:500;color:var(--ink);transition:color .2s}
.rp-barsub{font-size:10.5px;color:var(--ink4);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:620px}
.rp-bar-r{display:flex;align-items:center;gap:10px;flex:none}
.rp-btn{height:32px;padding:0 16px;display:inline-flex;align-items:center;justify-content:center;border-radius:8px;font-size:12.5px;font-weight:500;transition:background-color .2s,border-color .2s,color .2s}
.rp-btn.is-ghost{background:rgba(255,255,255,.08);border:1px solid var(--line);color:rgba(255,255,255,.82)}
.rp-btn.is-ghost:hover{background:rgba(255,255,255,.12);border-color:var(--line3);color:var(--ink)}
.rp-btn.is-solid{background:var(--accent);color:#fff;padding:0 20px}
.rp-btn.is-solid:hover{background:#2F95FF}
.rp-btn[hidden]{display:none}

/* ---------- modal / toast / notice ---------- */
.rp-overlay{position:fixed;inset:0;z-index:80;background:rgba(10,10,12,.48);-webkit-backdrop-filter:blur(24px) saturate(140%);backdrop-filter:blur(24px) saturate(140%);display:none;align-items:center;justify-content:center;padding:40px}
.rp-overlay.is-on{display:flex}
.rp-modalcard{width:720px;max-width:100%;max-height:80vh;overflow:auto;background:rgba(44,44,46,.92);border:1px solid var(--line3);border-radius:14px;box-shadow:var(--shadow-3);-webkit-backdrop-filter:blur(40px) saturate(160%);backdrop-filter:blur(40px) saturate(160%);padding:32px 36px}
.rp-modalcard h2{font-family:var(--serif);font-size:22px;font-weight:700;margin-bottom:6px}
.rp-modalcard .rp-msub{font-size:11.5px;color:var(--ink3);margin-bottom:24px}
.rp-modalcard h3{font-size:11px;font-family:var(--mono);letter-spacing:1px;color:var(--ink3);margin:20px 0 8px}
.rp-modalcard ul{list-style:none}
.rp-modalcard li{display:flex;gap:14px;padding:9px 0;border-top:1px solid var(--line2);font-size:12.5px}
.rp-modalcard li .rp-k{width:110px;flex:none;color:var(--ink3);font-size:11.5px;font-family:var(--mono)}
.rp-modalcard li .rp-v{flex:1;color:var(--ink);word-break:break-word}
.rp-modalactions{display:flex;justify-content:flex-end;gap:10px;margin-top:28px;flex-wrap:wrap}
.rp-modalcard .rp-btn.is-plain{border:1px solid var(--line);background:rgba(255,255,255,.08);color:var(--ink2)}
.rp-modalcard .rp-btn.is-plain:hover{background:rgba(255,255,255,.12);color:var(--ink)}
.rp-modalcard .rp-btn.is-dark{background:var(--accent);color:#fff;padding:0 20px}
.rp-modalcard .rp-btn.is-dark:hover{background:#2F95FF}

.rp-toast{position:fixed;left:50%;bottom:80px;transform:translateX(-50%) translateY(12px);background:rgba(58,58,60,.94);border:1px solid var(--line3);color:var(--ink);font-size:12.5px;padding:10px 18px;border-radius:10px;opacity:0;pointer-events:none;transition:opacity .25s,transform .25s;z-index:90;box-shadow:var(--shadow-2);-webkit-backdrop-filter:blur(30px) saturate(160%);backdrop-filter:blur(30px) saturate(160%);display:flex;align-items:center;gap:10px;max-width:90vw}
.rp-toast.is-on{opacity:1;transform:translateX(-50%) translateY(0)}
.rp-toast svg{color:var(--mint);flex:none}

.rp-notice{display:flex;align-items:center;gap:12px;padding:12px 16px;margin:16px auto;max-width:1080px;background:var(--accent-soft);border:1px solid rgba(10,132,255,.28);border-radius:10px;font-size:12px;color:var(--ink2);flex-wrap:wrap}
.rp-notice.is-warn{background:var(--flag-soft);border-color:rgba(255,159,10,.28);color:var(--flag)}
.rp-notice p{flex:1;min-width:200px}
.rp-notice button{font-size:11.5px;color:var(--accent-deep);font-weight:500;flex:none}
.rp-notice.is-warn button{color:var(--flag)}

.rp-fatal{max-width:720px;margin:80px auto;padding:32px 36px;background:var(--paper);border:1px solid var(--line);border-radius:14px;box-shadow:var(--shadow-2)}
.rp-fatal h1{font-family:var(--serif);font-size:22px;margin-bottom:10px}
.rp-fatal p{font-size:13px;color:var(--ink2);line-height:1.8}

/* ---------- narrower windows ---------- */
@media (max-width:1140px){
  .rp-paper{width:auto;max-width:100%;margin:0 24px;padding:40px 32px}
  .rp-top{padding:0 24px}
  .rp-bar{padding:0 24px}
  .rp-barsub{max-width:340px}
  .rp-two{flex-direction:column;gap:16px}
  .rp-prow .rp-grow{flex:1 1 100%}
  .rp-prow .rp-w180,.rp-prow .rp-w160{width:calc(50% - 25px);flex:1 1 40%}
  .rp-prow .rp-delbtn{margin-left:auto}
  .rp-cols{flex-direction:column;gap:16px}
  .rp-col{padding-left:0;border-left:0}
  .rp-arg{flex-direction:column;gap:8px}
  .rp-arg dt{width:auto}
  .rp-round{flex-direction:column;gap:10px}
  .rp-roundgut{width:auto;text-align:left}
  .rp-label{white-space:normal}
  .rp-modalcard{padding:28px 24px}
}
`.trim();
