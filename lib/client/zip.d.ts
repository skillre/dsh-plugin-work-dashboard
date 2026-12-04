/**
 * A minimal ZIP writer — store only, no compression, no dependency.
 *
 * ## Why this exists
 *
 * Exporting several projects produces one form per project, and the browser will
 * not let a single click start several downloads: the first `<a download>` is
 * allowed, the rest are blocked until the user grants "automatic downloads" for
 * the origin. That permission prompt is easy to miss and, once missed, the batch
 * looks like it exported one file. Shipping the batch as one archive keeps the
 * one-file-per-project rule *inside* the download while still being exactly one
 * download.
 *
 * ## Why hand-rolled
 *
 * The client bundle is built with esbuild from this repository's own sources; a
 * zip library would be a new runtime dependency for ~130 lines of struct
 * packing. Store (method 0) is enough: the payload is UTF-8 HTML that is already
 * mostly compressible-by-nobody's-standard, and the file is opened locally, not
 * served.
 *
 * ## What it does not do
 *
 * No directory entries (the paths used here are flat), no ZIP64 (a batch is
 * capped well below 4 GiB by `MAX_REPORT_PROJECTS`), no encryption, no comments.
 */
/** One member of the archive; `name` is the path inside it. */
export interface ZipEntry {
    readonly name: string;
    readonly content: string;
}
/**
 * Pack the entries into one archive.
 *
 * Entry order is preserved, so the download lists the projects in the order the
 * reader selected them.
 */
export declare function buildZip(entries: readonly ZipEntry[], at?: Date): Blob;
