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
export declare const REPORT_STYLE: string;
