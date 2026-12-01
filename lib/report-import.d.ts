import type { Report } from './report-contract.js';
export interface PreparedCandidate {
    pocId: string;
    action: 'create' | 'append' | 'unchanged';
    seq?: number;
    yaml?: string;
}
/** Pure, all-or-nothing planning. Do not call Git or write the user's ledger. */
export declare function prepareReport(input: Report, existing: ReadonlyMap<string, string>): PreparedCandidate[];
