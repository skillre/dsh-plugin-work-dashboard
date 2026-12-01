import type { ProgressLineRecord, ProgressRecord, ProgressView } from './types.js';
/** Both export and import must agree which projects accept new progress. */
export declare function canReportProgress(stage: unknown, status: unknown): boolean;
export declare const structuredLines: (round: ProgressRecord | null | undefined) => ProgressLineRecord[] | undefined;
export declare const roundActual: (round: ProgressRecord) => string;
export declare const roundEvidence: (round: ProgressRecord | null | undefined) => import("./types.js").EvidenceRecord[];
/** Project one linked item at a time to retain evidence/review attribution in the scenario pane. */
export declare function scenarioRoundViews(view: ProgressView, scenarioId: string): ProgressView[];
