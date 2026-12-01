/**
 * The stylesheet for the POC 3.2 report page and its return receipt.
 *
 * This is a plain string on purpose: the page is a single offline HTML file, so
 * there is nothing to import and no build-time asset to reference. The Host
 * embeds it in a `<style>` element; {@link REPORT_PAGE_SCRIPT} reads the same
 * bytes back out of the document when it builds the return receipt, so the page
 * and the receipt cannot drift apart.
 *
 * Constraints:
 * - No `@import`, no remote font, no remote image: the file has to open from
 *   `file://` on a locked-down laptop with no network.
 * - Every selector is prefixed `rp-` so it cannot collide with the Host shell.
 * - Both the interactive page and the read-only receipt live here. The receipt
 *   only reuses tokens and adds `rp-rec-*` layout rules.
 */
export const REPORT_STYLE: string = `
:root{
  --rp-primary:#2864E8;
  --rp-primary-dark:#1E54C9;
  --rp-primary-soft:rgba(40,100,232,.08);
  --rp-text:#141F2E;
  --rp-text-2:#48586D;
  --rp-text-3:#8794A6;
  --rp-bg:#F4F6FA;
  --rp-surface:#fff;
  --rp-inset:#F7F9FC;
  --rp-line:#E5EAF1;
  --rp-line-2:#D3DBE6;
  --rp-green:#1E7D62;
  --rp-green-soft:rgba(30,125,98,.10);
  --rp-amber:#A96C10;
  --rp-amber-soft:rgba(169,108,16,.11);
  --rp-red:#B93B2C;
  --rp-red-soft:rgba(185,59,44,.08);
  --rp-mono:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;
  --rp-shadow-1:0 1px 2px rgba(20,32,52,.04);
  --rp-shadow-2:0 2px 8px rgba(20,32,52,.07);
  --rp-radius:10px;
}
*{box-sizing:border-box;margin:0;padding:0}
[hidden]{display:none!important}
html{-webkit-text-size-adjust:100%}
body{
  font-family:'Avenir Next','PingFang SC','Microsoft YaHei',system-ui,-apple-system,sans-serif;
  background:var(--rp-bg);color:var(--rp-text);font-size:14px;line-height:22px;
  -webkit-font-smoothing:antialiased;padding:26px 20px 122px;
}
.rp-app{max-width:820px;margin:0 auto}
.rp-sr{
  position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;
  clip:rect(0,0,0,0);white-space:nowrap;border:0;
}
:focus-visible{outline:2px solid var(--rp-primary);outline-offset:2px}
.rp-fatal{
  max-width:820px;margin:40px auto;padding:18px 20px;background:var(--rp-surface);
  border:1px solid var(--rp-line);border-left:3px solid var(--rp-red);border-radius:10px;
  color:var(--rp-text-2);font-size:13px;line-height:20px;white-space:pre-wrap;
}

/* ============================ header ============================ */
.rp-head{display:flex;align-items:flex-start;gap:24px;margin-bottom:20px}
.rp-head-main{flex:1;min-width:0}
.rp-eyebrow{font-size:11px;font-weight:700;letter-spacing:.1em;text-transform:uppercase;color:var(--rp-primary)}
.rp-title{margin:6px 0 0;font-size:27px;line-height:35px;font-weight:700;letter-spacing:-.022em;overflow-wrap:anywhere}
.rp-meta{margin-top:7px;display:flex;flex-wrap:wrap;align-items:center;font-size:12.5px;color:var(--rp-text-3)}
.rp-meta span{padding:0 9px;border-right:1px solid var(--rp-line)}
.rp-meta span:first-child{padding-left:0}
.rp-meta span:last-child{border-right:0}
.rp-meta b{color:var(--rp-text-2);font-weight:600}
.rp-head-round{flex:none;text-align:right;padding-top:2px}
.rp-big{font-size:34px;line-height:36px;font-weight:700;font-variant-numeric:tabular-nums;letter-spacing:-.03em}
.rp-small{font-size:10.5px;color:var(--rp-text-3);letter-spacing:.04em}
.rp-idents{display:flex;flex-wrap:wrap;gap:6px 14px;margin-top:10px;font-size:12px;color:var(--rp-text-3)}
.rp-idents b{color:var(--rp-text-2);font-weight:600}

/* ============================ notices ============================ */
.rp-notice{
  display:flex;align-items:flex-start;gap:10px;margin-bottom:14px;padding:10px 13px;
  border:1px solid rgba(40,100,232,.2);background:var(--rp-primary-soft);
  border-radius:8px;font-size:12px;line-height:18px;color:var(--rp-text-2);
}
.rp-notice.is-warn{border-color:rgba(169,108,16,.3);background:var(--rp-amber-soft)}
.rp-notice p{flex:1}
.rp-notice button{
  flex:none;border:0;background:none;color:var(--rp-primary);font:inherit;
  font-weight:650;cursor:pointer;padding:1px 2px;
}
.rp-notice button:hover{text-decoration:underline}

/* ============================ tabs ============================ */
.rp-tabs{
  display:flex;gap:6px;overflow-x:auto;margin:0 0 18px;padding-bottom:2px;
  scrollbar-width:thin;
}
.rp-tab{
  flex:none;display:inline-flex;align-items:center;gap:7px;padding:7px 12px;
  border:1px solid var(--rp-line);border-radius:8px;background:var(--rp-surface);
  font:inherit;font-size:12.5px;color:var(--rp-text-2);cursor:pointer;white-space:nowrap;
}
.rp-tab:hover{border-color:var(--rp-line-2)}
.rp-tab[aria-selected="true"]{border-color:var(--rp-primary);background:var(--rp-primary-soft);color:var(--rp-primary);font-weight:650}
.rp-tab-id{font-family:var(--rp-mono);font-size:10px;color:var(--rp-text-3)}
.rp-tab-dot{width:6px;height:6px;border-radius:50%;background:var(--rp-line-2)}
.rp-tab-dot[data-filled="true"]{background:var(--rp-green)}

/* ============================ sections ============================ */
.rp-sec{margin-top:28px;scroll-margin-top:20px}
.rp-sec-head{display:flex;align-items:center;gap:11px;margin-bottom:4px}
.rp-sec-num{
  flex:none;width:23px;height:23px;border-radius:7px;background:var(--rp-text);color:#fff;
  font-size:12px;font-weight:700;display:flex;align-items:center;justify-content:center;
  font-variant-numeric:tabular-nums;
}
.rp-sec-title{font-size:16.5px;font-weight:700;letter-spacing:-.012em}
.rp-sec-count{margin-left:auto;font-size:11px;color:var(--rp-text-3);font-variant-numeric:tabular-nums}
.rp-sec-note{margin:0 0 13px 34px;font-size:12px;line-height:19px;color:var(--rp-text-3)}

/* ============================ round strip ============================ */
.rp-roundbar{
  border:1px solid var(--rp-line);background:var(--rp-surface);border-radius:var(--rp-radius);
  padding:13px 14px;margin:0 0 12px;box-shadow:var(--rp-shadow-1);
}
.rp-grid-3{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:11px 13px}
.rp-grid-2{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:11px 13px}
@media(max-width:760px){
  .rp-grid-3{grid-template-columns:repeat(2,minmax(0,1fr))}
}
@media(max-width:520px){
  .rp-grid-3,.rp-grid-2{grid-template-columns:minmax(0,1fr)}
}

/* ============================ item card ============================ */
.rp-item{
  background:var(--rp-surface);border:1px solid var(--rp-line);border-radius:11px;
  padding:14px 16px 15px 17px;margin-bottom:10px;border-left:3px solid var(--rp-line-2);
  box-shadow:var(--rp-shadow-1);transition:border-color .15s,box-shadow .15s;
}
.rp-item:hover{box-shadow:var(--rp-shadow-2)}
.rp-item[data-status="done"]{border-left-color:var(--rp-green)}
.rp-item[data-status="doing"]{border-left-color:var(--rp-primary)}
.rp-item[data-status="delay"]{border-left-color:var(--rp-amber)}
.rp-item[data-status="drop"]{border-left-color:var(--rp-text-3)}
.rp-item-top{display:flex;align-items:flex-start;gap:10px;flex-wrap:wrap}
.rp-idx{flex:none;font-family:var(--rp-mono);font-size:10.5px;color:var(--rp-text-3);padding-top:4px}
.rp-item-title{flex:1;min-width:180px}
.rp-plan-text{font-size:14.5px;line-height:21px;font-weight:650;letter-spacing:-.008em;overflow-wrap:anywhere}
.rp-item-sub{margin-top:2px;font-size:11px;color:var(--rp-text-3)}
.rp-item-sub b{color:var(--rp-text-2);font-weight:600}
.rp-tag{
  display:inline-block;font-size:9.5px;font-weight:700;letter-spacing:.02em;
  padding:1px 6px;border-radius:4px;vertical-align:1px;margin-left:7px;
}
.rp-tag-plan{background:var(--rp-inset);color:var(--rp-text-3);border:1px solid var(--rp-line)}
.rp-tag-extra{background:var(--rp-primary-soft);color:var(--rp-primary)}
.rp-item-body{margin-top:11px;padding-left:22px}
.rp-item-top .rp-del{margin-top:1px}
.rp-statusf{flex:none;margin-top:0;min-width:0}
.rp-item-top .rp-statusf{margin-top:1px}

/* ============================ segmented status ============================ */
.rp-seg{
  display:flex;flex:none;flex-wrap:wrap;gap:0;border:1px solid var(--rp-line);
  border-radius:8px;overflow:hidden;background:var(--rp-surface);
}
.rp-seg button{
  border:0;background:transparent;font:inherit;font-size:11px;color:var(--rp-text-3);
  padding:5px 9px;cursor:pointer;white-space:nowrap;border-right:1px solid var(--rp-line);
}
.rp-seg button:last-child{border-right:0}
.rp-seg button:hover{background:var(--rp-inset);color:var(--rp-text-2)}
.rp-seg button[aria-pressed="true"]{font-weight:700}
.rp-seg button[data-k="done"][aria-pressed="true"]{background:var(--rp-green-soft);color:var(--rp-green)}
.rp-seg button[data-k="doing"][aria-pressed="true"]{background:var(--rp-primary-soft);color:var(--rp-primary)}
.rp-seg button[data-k="delay"][aria-pressed="true"]{background:var(--rp-amber-soft);color:var(--rp-amber)}
.rp-seg button[data-k="drop"][aria-pressed="true"]{background:var(--rp-inset);color:var(--rp-text-2)}
.rp-seg.is-error{border-color:var(--rp-red);box-shadow:0 0 0 2px var(--rp-red-soft)}
.rp-mini-label{display:block;font-size:11.5px;font-weight:650;color:var(--rp-text-2);margin-bottom:5px}
.rp-line-status{margin-top:12px}

/* ============================ fields ============================ */
.rp-f{margin-top:11px;min-width:0}
.rp-f:first-child{margin-top:0}
.rp-label{display:block;font-size:11.5px;font-weight:650;color:var(--rp-text-2);margin-bottom:5px;line-height:17px}
.rp-label .rp-req{color:var(--rp-red);margin-left:2px}
.rp-help{font-size:10.5px;line-height:16px;color:var(--rp-text-3);margin:-2px 0 5px}
.rp-input,.rp-area,.rp-select{
  width:100%;padding:8px 11px;border:1px solid var(--rp-line);border-radius:7px;
  font-family:inherit;font-size:13.5px;line-height:20px;background:var(--rp-surface);color:var(--rp-text);
}
.rp-input::placeholder,.rp-area::placeholder{color:#A9B4C2}
.rp-input:focus,.rp-area:focus,.rp-select:focus{
  outline:none;border-color:var(--rp-primary);box-shadow:0 0 0 3px var(--rp-primary-soft);
}
.rp-area{min-height:58px;resize:vertical}
.rp-select{appearance:none;background-image:linear-gradient(45deg,transparent 50%,var(--rp-text-3) 50%),linear-gradient(135deg,var(--rp-text-3) 50%,transparent 50%);background-position:calc(100% - 15px) 50%,calc(100% - 10px) 50%;background-size:5px 5px,5px 5px;background-repeat:no-repeat;padding-right:30px}
.rp-input.is-invalid,.rp-area.is-invalid,.rp-select.is-invalid{border-color:var(--rp-red);background-color:#FFFDFC}
.rp-f.is-error>.rp-input,.rp-f.is-error>.rp-area,.rp-f.is-error>.rp-select,
.rp-f.is-error .rp-ev-row .rp-input,.rp-f.is-error .rp-ev-row .rp-select{border-color:var(--rp-red)}
.rp-err{display:none;margin-top:5px;font-size:11px;line-height:16px;color:var(--rp-red)}
.rp-f.is-error .rp-err,.rp-err.is-error{display:block}
.rp-err-general{margin:0 0 12px 34px}
.rp-inline-note{font-size:11px;line-height:17px;color:var(--rp-text-3);margin-top:5px}

/* ============================ evidence ============================ */
.rp-ev{margin-top:12px}
.rp-ev-bar{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.rp-ev-count{
  font-size:11px;color:var(--rp-text-3);padding:4px 9px;border-radius:6px;
  background:var(--rp-inset);border:1px solid var(--rp-line);
}
.rp-ev-count.has{color:var(--rp-green);background:var(--rp-green-soft);border-color:rgba(30,125,98,.18)}
.rp-ev-toggle{
  background:none;border:0;font:inherit;font-size:11.5px;color:var(--rp-primary);
  cursor:pointer;font-weight:650;padding:4px 2px;
}
.rp-ev-toggle:hover{text-decoration:underline}
.rp-ev-list{margin-top:8px;display:none;flex-direction:column;gap:8px}
.rp-ev-list[data-open="true"]{display:flex}
.rp-ev-field{margin-top:0}
.rp-ev-row{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,.7fr) minmax(0,.55fr) 30px;gap:7px;align-items:center}
.rp-del{
  flex:none;background:none;border:1px solid var(--rp-line);border-radius:6px;
  color:var(--rp-text-3);width:30px;height:36px;cursor:pointer;font-size:14px;line-height:1;
}
.rp-del:hover{border-color:rgba(185,59,44,.3);color:var(--rp-red)}
.rp-ev-add{
  align-self:flex-start;background:none;border:1px dashed var(--rp-line-2);border-radius:7px;
  color:var(--rp-text-2);font:inherit;font-size:11.5px;font-weight:650;cursor:pointer;padding:6px 11px;
}
.rp-ev-add:hover{border-color:var(--rp-primary);color:var(--rp-primary);background:var(--rp-primary-soft)}

/* ============================ checks / extras ============================ */
.rp-more{margin-top:12px}
.rp-more>summary{
  cursor:pointer;list-style:none;font-size:11.5px;font-weight:650;color:var(--rp-text-2);
  display:flex;align-items:center;gap:7px;padding:3px 0;
}
.rp-more>summary::-webkit-details-marker{display:none}
.rp-more>summary::before{
  content:'';flex:none;width:0;height:0;border-left:5px solid var(--rp-text-3);
  border-top:4px solid transparent;border-bottom:4px solid transparent;transition:transform .15s;
}
.rp-more[open]>summary::before{transform:rotate(90deg)}
.rp-more-body{margin-top:10px;padding-top:2px}
.rp-checks{display:flex;flex-wrap:wrap;gap:7px}
.rp-check{
  display:inline-flex;align-items:center;gap:6px;padding:6px 10px;
  border:1px solid var(--rp-line);border-radius:7px;background:var(--rp-surface);
  font-size:12px;color:var(--rp-text-2);cursor:pointer;
}
.rp-check input{accent-color:var(--rp-primary);margin:0}
.rp-check.is-on{border-color:var(--rp-primary);background:var(--rp-primary-soft);color:var(--rp-primary)}
.rp-check-id{font-family:var(--rp-mono);font-size:9.5px;color:var(--rp-text-3)}

/* ============================ add buttons ============================ */
.rp-add{
  display:flex;align-items:center;justify-content:center;gap:7px;width:100%;
  padding:11px;border:1.5px dashed var(--rp-line-2);border-radius:10px;background:transparent;
  color:var(--rp-text-2);font:inherit;font-size:13px;font-weight:650;cursor:pointer;margin-top:10px;
}
.rp-add:hover{border-color:var(--rp-primary);color:var(--rp-primary);background:var(--rp-primary-soft)}

/* ============================ next plans ============================ */
.rp-choice{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:12px}
@media(max-width:560px){.rp-choice{grid-template-columns:minmax(0,1fr)}}
.rp-choice-opt{
  position:relative;display:flex;flex-direction:column;gap:2px;padding:10px 12px;
  border:1px solid var(--rp-line);border-radius:9px;background:var(--rp-surface);cursor:pointer;
}
.rp-choice-opt input{position:absolute;opacity:0;width:1px;height:1px}
.rp-choice-opt .rp-choice-title{font-size:12.5px;font-weight:650;color:var(--rp-text-2)}
.rp-choice-opt .rp-choice-hint{font-size:10.5px;line-height:16px;color:var(--rp-text-3)}
.rp-choice-opt.is-on{border-color:var(--rp-primary);background:var(--rp-primary-soft);box-shadow:0 0 0 2px var(--rp-primary-soft)}
.rp-choice-opt.is-on .rp-choice-title{color:var(--rp-primary)}
.rp-choice-opt:focus-within{outline:2px solid var(--rp-primary);outline-offset:2px}
.rp-plan-row{
  display:grid;grid-template-columns:minmax(0,1.7fr) minmax(0,.9fr) minmax(0,.9fr) 30px;
  gap:8px;align-items:start;margin-bottom:8px;
}
.rp-plan-list.is-error .rp-plan-row .rp-input{border-color:var(--rp-red)}
.rp-plans-empty{font-size:11.5px;color:var(--rp-text-3);margin:2px 0 8px}
.rp-plan-row .rp-f{margin-top:0;min-width:0}
.rp-plan-row .rp-err{margin-top:4px}
@media(max-width:680px){
  .rp-plan-row{grid-template-columns:minmax(0,1fr) minmax(0,1fr) 30px}
  .rp-plan-row .rp-plan-goal{grid-column:1/-1}
}

/* ============================ optional / stage notes ============================ */
.rp-opt{margin-top:32px;border-top:1px solid var(--rp-line);padding-top:18px}
.rp-opt>summary{
  cursor:pointer;list-style:none;font-size:13.5px;font-weight:650;color:var(--rp-text-2);
  display:flex;align-items:center;gap:9px;
}
.rp-opt>summary::-webkit-details-marker{display:none}
.rp-opt>summary::before{
  content:'';flex:none;width:0;height:0;border-left:5px solid var(--rp-text-3);
  border-top:4px solid transparent;border-bottom:4px solid transparent;transition:transform .15s;
}
.rp-opt[open]>summary::before{transform:rotate(90deg)}
.rp-opt-note{font-size:11.5px;line-height:18px;color:var(--rp-text-3);margin:7px 0 0 20px}
.rp-opt-body{margin-top:14px;display:grid;gap:10px}
.rp-stage{
  border:1px solid var(--rp-line);border-radius:9px;background:var(--rp-surface);
  padding:10px 13px;
}
.rp-stage>summary{
  cursor:pointer;list-style:none;display:flex;align-items:center;gap:8px;
  font-size:12.5px;font-weight:650;color:var(--rp-text-2);
}
.rp-stage>summary::-webkit-details-marker{display:none}
.rp-stage>summary::before{
  content:'';flex:none;width:0;height:0;border-left:5px solid var(--rp-text-3);
  border-top:4px solid transparent;border-bottom:4px solid transparent;transition:transform .15s;
}
.rp-stage[open]>summary::before{transform:rotate(90deg)}
.rp-stage-badge{
  font-size:9.5px;font-weight:700;padding:1px 6px;border-radius:4px;
  background:var(--rp-primary-soft);color:var(--rp-primary);letter-spacing:.02em;
}
.rp-stage-body{margin-top:9px}

/* ============================ preview ============================ */
.rp-preview{margin-top:30px;border:1px solid var(--rp-line);border-radius:10px;background:var(--rp-surface);scroll-margin-bottom:120px}
.rp-preview>summary{
  cursor:pointer;list-style:none;padding:12px 15px;font-size:12.5px;font-weight:650;
  color:var(--rp-text-2);display:flex;align-items:center;gap:8px;
}
.rp-preview>summary::-webkit-details-marker{display:none}
.rp-preview>summary::before{
  content:'';flex:none;width:0;height:0;border-left:5px solid var(--rp-text-3);
  border-top:4px solid transparent;border-bottom:4px solid transparent;transition:transform .15s;
}
.rp-preview[open]>summary::before{transform:rotate(90deg)}
.rp-preview-body{padding:0 15px 14px;font-size:12px;line-height:19px;color:var(--rp-text-2)}
.rp-preview-list{list-style:none;display:flex;flex-direction:column;gap:6px;margin-top:8px}
.rp-preview-list li{padding:7px 10px;border-radius:7px;background:var(--rp-inset);overflow-wrap:anywhere}
.rp-preview-list b{font-weight:650;color:var(--rp-text)}
.rp-preview-dim{color:var(--rp-text-3);font-size:11px}
.rp-preview h3{font-size:11px;font-weight:650;letter-spacing:.05em;text-transform:uppercase;color:var(--rp-text-3);margin:12px 0 0}

/* ============================ footer bar ============================ */
.rp-bar{
  position:fixed;left:0;right:0;bottom:0;background:rgba(255,255,255,.97);
  border-top:1px solid var(--rp-line);backdrop-filter:blur(8px);
  padding:11px 20px calc(11px + env(safe-area-inset-bottom,0px));
  box-shadow:0 -2px 12px rgba(20,32,52,.05);z-index:40;
}
.rp-bar-in{max-width:820px;margin:0 auto;display:flex;align-items:center;gap:10px;flex-wrap:wrap}
.rp-state{flex:1;min-width:180px;font-size:12px;line-height:18px;color:var(--rp-text-3)}
.rp-state b{color:var(--rp-amber);font-weight:700}
.rp-state .rp-ok{color:var(--rp-green);font-weight:650}
.rp-bar-actions{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.rp-btn{
  padding:9px 15px;border-radius:8px;border:1px solid var(--rp-line);background:var(--rp-surface);
  font:inherit;font-size:13px;color:var(--rp-text-2);cursor:pointer;white-space:nowrap;font-weight:600;
}
.rp-btn:hover{background:var(--rp-inset)}
.rp-btn:disabled{opacity:.55;cursor:progress}
.rp-btn-primary{background:var(--rp-primary);border-color:var(--rp-primary);color:#fff}
.rp-btn-primary:hover{background:var(--rp-primary-dark)}
.rp-linkbtn{
  border:0;background:none;padding:6px 2px;font:inherit;font-size:11.5px;
  color:var(--rp-text-3);cursor:pointer;text-decoration:underline;white-space:nowrap;
}
.rp-linkbtn:hover{color:var(--rp-text-2)}
@media(max-width:620px){
  body{padding:18px 13px 142px}
  .rp-head{gap:12px}
  .rp-title{font-size:23px;line-height:30px}
  .rp-big{font-size:28px;line-height:30px}
  .rp-item{padding:12px 13px 13px 14px}
  .rp-item-body{padding-left:0}
  .rp-sec-note{margin-left:0}
  .rp-item-top .rp-statusf{width:100%;margin-top:8px}
  .rp-item-top .rp-seg{width:100%;margin-top:0}
  .rp-item-top .rp-seg button{flex:1;padding:6px 4px;text-align:center}
  .rp-seg button{padding:6px 8px}
  .rp-ev-row{grid-template-columns:minmax(0,1fr) minmax(0,1fr) 30px}
  .rp-ev-row .rp-ev-type{grid-column:1/3}
  .rp-bar-in{align-items:stretch}
  .rp-state{flex:1 1 100%;min-width:0}
  .rp-bar-actions{flex:1 1 100%}
  .rp-bar-actions .rp-btn-primary{flex:1}
}

/* ============================ toast / modal ============================ */
.rp-toast{
  position:fixed;left:50%;bottom:86px;transform:translateX(-50%);
  max-width:min(560px,calc(100vw - 32px));padding:10px 15px;border-radius:9px;
  background:rgba(20,31,46,.94);color:#fff;font-size:12.5px;line-height:18px;
  box-shadow:0 6px 22px rgba(20,32,52,.22);z-index:60;
}
.rp-modal{position:fixed;inset:0;background:rgba(12,20,32,.44);display:flex;align-items:center;justify-content:center;padding:20px;z-index:70}
.rp-modal-card{
  width:100%;max-width:540px;max-height:86vh;overflow:auto;background:var(--rp-surface);
  border-radius:14px;padding:20px 22px;box-shadow:0 18px 48px rgba(12,20,32,.26);
}
.rp-modal-card h2{font-size:17px;line-height:24px;font-weight:700;margin:0 0 8px}
.rp-modal-card p{font-size:12.5px;line-height:19px;color:var(--rp-text-2)}
.rp-modal-list{list-style:none;display:flex;flex-direction:column;gap:6px;margin:12px 0 0}
.rp-modal-list li{padding:7px 10px;border-radius:7px;background:var(--rp-inset);font-size:12px;overflow-wrap:anywhere}
.rp-modal-list b{font-weight:650;color:var(--rp-text)}
.rp-modal-actions{display:flex;justify-content:flex-end;gap:8px;margin-top:18px;flex-wrap:wrap}

/* ============================ return receipt ============================ */
body.rp-rec-body{
  background:var(--rp-bg);padding:24px 20px 56px;font-size:13px;line-height:20px;
}
.rp-rec-shell{max-width:820px;margin:0 auto;display:flex;flex-direction:column;gap:14px}
.rp-rec-note{
  background:var(--rp-primary-soft);border:1px solid rgba(40,100,232,.2);
  border-radius:8px;padding:10px 14px;font-size:11.5px;line-height:18px;color:var(--rp-text-2);
}
.rp-rec-bar{display:flex;flex-wrap:wrap;gap:8px;justify-content:space-between;align-items:baseline;font-size:11.5px;font-weight:600;color:var(--rp-text-2)}
.rp-rec-dim{font-weight:400;color:var(--rp-text-3)}
.rp-rec-card{background:var(--rp-surface);border:1px solid var(--rp-line);border-radius:10px;padding:18px 20px;display:flex;flex-direction:column;gap:16px}
.rp-rec-head{padding-bottom:12px;border-bottom:1px solid var(--rp-line)}
.rp-rec-head h1{margin:0;font-size:19px;line-height:27px;font-weight:700;letter-spacing:-.01em;overflow-wrap:anywhere}
.rp-rec-meta{margin-top:4px;font-size:10.5px;color:var(--rp-text-3);font-family:var(--rp-mono);overflow-wrap:anywhere}
.rp-rec-sec h2{margin:0 0 7px;font-size:11px;font-weight:650;letter-spacing:.05em;text-transform:uppercase;color:var(--rp-text-3)}
.rp-rec-sec h3{margin:12px 0 6px;font-size:11.5px;font-weight:650;color:var(--rp-text-2)}
.rp-rec-sec dl{display:flex;flex-direction:column;gap:0}
.rp-rec-pair{display:grid;grid-template-columns:132px minmax(0,1fr);gap:12px;padding:6px 0;border-top:1px dashed var(--rp-line)}
.rp-rec-pair:first-child{border-top:0}
.rp-rec-pair dt{font-size:11.5px;color:var(--rp-text-3);line-height:19px}
.rp-rec-pair dd{font-size:12.5px;line-height:20px;color:var(--rp-text);white-space:pre-wrap;overflow-wrap:anywhere}
.rp-rec-lines{list-style:none;display:flex;flex-direction:column;gap:8px}
.rp-rec-lines>li{padding:9px 11px;border-radius:8px;background:var(--rp-inset);border:1px solid var(--rp-line)}
.rp-rec-line-head{display:flex;align-items:flex-start;gap:8px;justify-content:space-between}
.rp-rec-line-title{font-size:12.5px;line-height:19px;font-weight:650;color:var(--rp-text);overflow-wrap:anywhere}
.rp-rec-status{flex:none;font-size:10px;font-weight:700;padding:1px 7px;border-radius:4px;background:var(--rp-inset);color:var(--rp-text-3);border:1px solid var(--rp-line)}
.rp-rec-status[data-status="done"]{background:var(--rp-green-soft);color:var(--rp-green);border-color:rgba(30,125,98,.2)}
.rp-rec-status[data-status="doing"]{background:var(--rp-primary-soft);color:var(--rp-primary);border-color:rgba(40,100,232,.2)}
.rp-rec-status[data-status="delay"]{background:var(--rp-amber-soft);color:var(--rp-amber);border-color:rgba(169,108,16,.2)}
.rp-rec-actual{margin-top:4px;font-size:12px;line-height:19px;color:var(--rp-text);white-space:pre-wrap;overflow-wrap:anywhere}
.rp-rec-more{margin-top:4px;font-size:11px;line-height:17px;color:var(--rp-text-3);overflow-wrap:anywhere}
.rp-rec-plans{list-style:none;display:flex;flex-direction:column;gap:5px}
.rp-rec-plans li{padding:6px 10px;border-radius:6px;background:var(--rp-inset);font-size:12px;line-height:18px;overflow-wrap:anywhere}
.rp-rec-plans li span{color:var(--rp-text-3);font-size:11px;margin-left:8px}
.rp-rec-new{border-left:3px solid var(--rp-green);padding-left:13px}
.rp-rec-new h2{color:var(--rp-green)}
.rp-rec-tag{margin-left:7px;padding:1px 6px;border-radius:4px;font-size:9px;background:rgba(33,133,104,.12);color:var(--rp-green);text-transform:none;letter-spacing:0}
.rp-rec-skip{font-size:11.5px;line-height:18px;color:var(--rp-text-3);padding:0 2px}
@media(max-width:560px){
  body.rp-rec-body{padding:14px 12px 36px}
  .rp-rec-card{padding:14px 15px}
  .rp-rec-pair{grid-template-columns:minmax(0,1fr);gap:2px}
}
@media print{
  body.rp-rec-body{background:#fff;padding:0}
  .rp-rec-note{display:none}
  .rp-rec-card{break-inside:avoid;border-color:#ccc}
}
@media(prefers-reduced-motion:reduce){
  *{transition:none!important}
}
`
