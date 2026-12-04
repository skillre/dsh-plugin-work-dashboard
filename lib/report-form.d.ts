import type { DossierProject } from './report-contract.js';
import type { PocRecord } from './types.js';
/**
 * Build one collection form.
 *
 * `dossier` is the project's read-only second page. It is optional because the
 * two callers differ: the Host always has the ledger and passes it, while a
 * blank new-project form has no project to describe. A `null` dossier is also
 * legal — the page then shows "档案暂不可用" rather than a half-rendered one.
 */
export declare function buildReportHtml(intent: 'new' | 'progress', records: readonly PocRecord[], now?: Date, dossier?: DossierProject | null): string;
/**
 * The suggested download name for one form file.
 *
 * `项目名称_负责人` is the part the recipient reads in a chat list of files, so
 * it comes first; the intent and the date make two exports of the same project
 * distinguishable without opening either.
 */
export declare function reportFileName(intent: 'new' | 'progress', project: {
    name?: string;
    owner?: string;
    pocId?: string;
} | null, now?: Date): string;
/**
 * One download name per project, made unique inside this batch.
 *
 * Two projects may legitimately share a name and an owner; without a suffix the
 * second download would silently replace the first in the recipient's folder.
 */
export declare function reportFileNames(intent: 'new' | 'progress', projects: readonly {
    name?: string;
    owner?: string;
    pocId?: string;
}[], now?: Date): string[];
/**
 * The download name of a multi-project batch.
 *
 * A batch travels as ONE archive because browsers allow a single automatic
 * download per click: the second `<a download>` in the same gesture is blocked
 * (or silently dropped) unless the user grants "multiple downloads" for the
 * origin, which is a permission prompt most people never notice. One archive is
 * one download, so every selected project actually arrives. Inside it the files
 * are still one form per project.
 */
export declare function reportArchiveName(now?: Date): string;
