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
 * - Only the interactive page lives here. Saving writes the same document back
 *   with the colleague's answers embedded, so there is no second "receipt"
 *   style sheet to keep in sync.
 */
export declare const REPORT_STYLE: string;
