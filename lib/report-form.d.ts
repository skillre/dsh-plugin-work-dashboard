import type { PocRecord } from './types.js';
export declare function buildReportHtml(intent: 'new' | 'progress', records: readonly PocRecord[], now?: Date): string;
export declare function reportFileName(intent: 'new' | 'progress', ids: readonly string[], now?: Date): string;
