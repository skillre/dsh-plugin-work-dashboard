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
 * EDIT sits on a white sheet with visible input boxes; everything they may only
 * READ sits on the second screen, which has no inputs at all. The previous
 * design mixed both in one column of bordered cards, and the practical result
 * was that nobody could tell which boxes were theirs to fill.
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
 * network. The stacks below degrade to the platform's own Chinese faces.
 */
export declare const REPORT_STYLE: string;
