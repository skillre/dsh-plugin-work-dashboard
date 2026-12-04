import { z } from 'zod';
import type { PocRecord, ProgressRecord } from './types.js';
export declare const LEDGER_VERSION = "3.2";
export declare const REPORT_FORMAT = "poc-report/1";
export declare const REPORT_DATA_ID = "poc-return-data";
export declare const MAX_REPORT_BYTES: number;
export declare const MAX_REPORT_PROJECTS = 200;
export declare const REPORT_ENUMS: {
    readonly type: readonly ["内部Review", "客户阶段同步", "Checkpoint"];
    readonly change: readonly ["阶段推进", "场景新增", "目标调整", "证据补充", "风险出现", "风险解除", "无实质进展"];
    readonly status: readonly ["已完成", "进行中", "未开始", "延期", "取消"];
    readonly evidence: readonly ["文档", "截图", "数据", "邮件", "链接"];
    readonly completion: readonly ["0%", "25%", "50%", "75%", "100%"];
    readonly system: readonly ["人保体系", "国寿体系"];
    readonly poc_type: readonly ["AI安全", "保护AI", "ACG", "SDL", "虚拟化", "大体量项目"];
    readonly risk: readonly ["high", "medium", "low"];
};
export declare const projectId: z.ZodString;
declare const line: z.ZodObject<{
    plan_id: z.ZodOptional<z.ZodUnion<[z.ZodTemplateLiteral<`plan-${string}`>, z.ZodString]>>;
    title: z.ZodString;
    status: z.ZodEnum<{
        未开始: "未开始";
        取消: "取消";
        进行中: "进行中";
        已完成: "已完成";
        延期: "延期";
    }>;
    actual: z.ZodString;
    evidence: z.ZodOptional<z.ZodArray<z.ZodObject<{
        title: z.ZodString;
        link: z.ZodOptional<z.ZodString>;
        type: z.ZodOptional<z.ZodEnum<{
            文档: "文档";
            截图: "截图";
            数据: "数据";
            邮件: "邮件";
            链接: "链接";
        }>>;
    }, z.core.$strict>>>;
    customer: z.ZodOptional<z.ZodObject<{
        synced_with: z.ZodOptional<z.ZodString>;
        feedback: z.ZodOptional<z.ZodString>;
    }, z.core.$strict>>;
    scenario_ids: z.ZodOptional<z.ZodArray<z.ZodString>>;
    criteria_ids: z.ZodOptional<z.ZodArray<z.ZodString>>;
    completion: z.ZodOptional<z.ZodEnum<{
        "0%": "0%";
        "25%": "25%";
        "50%": "50%";
        "75%": "75%";
        "100%": "100%";
    }>>;
}, z.core.$strict>;
declare const round: z.ZodObject<{
    submission_id: z.ZodUUID;
    date: z.ZodISODate;
    type: z.ZodEnum<{
        内部Review: "内部Review";
        客户阶段同步: "客户阶段同步";
        Checkpoint: "Checkpoint";
    }>;
    change: z.ZodEnum<{
        阶段推进: "阶段推进";
        场景新增: "场景新增";
        目标调整: "目标调整";
        证据补充: "证据补充";
        风险出现: "风险出现";
        风险解除: "风险解除";
        无实质进展: "无实质进展";
    }>;
    lines: z.ZodArray<z.ZodObject<{
        plan_id: z.ZodOptional<z.ZodUnion<[z.ZodTemplateLiteral<`plan-${string}`>, z.ZodString]>>;
        title: z.ZodString;
        status: z.ZodEnum<{
            未开始: "未开始";
            取消: "取消";
            进行中: "进行中";
            已完成: "已完成";
            延期: "延期";
        }>;
        actual: z.ZodString;
        evidence: z.ZodOptional<z.ZodArray<z.ZodObject<{
            title: z.ZodString;
            link: z.ZodOptional<z.ZodString>;
            type: z.ZodOptional<z.ZodEnum<{
                文档: "文档";
                截图: "截图";
                数据: "数据";
                邮件: "邮件";
                链接: "链接";
            }>>;
        }, z.core.$strict>>>;
        customer: z.ZodOptional<z.ZodObject<{
            synced_with: z.ZodOptional<z.ZodString>;
            feedback: z.ZodOptional<z.ZodString>;
        }, z.core.$strict>>;
        scenario_ids: z.ZodOptional<z.ZodArray<z.ZodString>>;
        criteria_ids: z.ZodOptional<z.ZodArray<z.ZodString>>;
        completion: z.ZodOptional<z.ZodEnum<{
            "0%": "0%";
            "25%": "25%";
            "50%": "50%";
            "75%": "75%";
            "100%": "100%";
        }>>;
    }, z.core.$strict>>;
    next_plans: z.ZodArray<z.ZodObject<{
        id: z.ZodTemplateLiteral<`plan-${string}`>;
        goal: z.ZodString;
        owner: z.ZodString;
        deadline: z.ZodISODate;
    }, z.core.$strict>>;
}, z.core.$strict>;
export declare const reportSchema: z.ZodDiscriminatedUnion<[z.ZodObject<{
    intent: z.ZodLiteral<"new">;
    changes: z.ZodTuple<[z.ZodObject<{
        poc_id: z.ZodString;
        identity: z.ZodObject<{
            name: z.ZodString;
            owner: z.ZodString;
            company: z.ZodString;
            tech_owner: z.ZodString;
            system: z.ZodOptional<z.ZodEnum<{
                人保体系: "人保体系";
                国寿体系: "国寿体系";
            }>>;
            department: z.ZodOptional<z.ZodString>;
            sales: z.ZodOptional<z.ZodString>;
            amount_wan: z.ZodOptional<z.ZodNumber>;
            poc_type: z.ZodOptional<z.ZodEnum<{
                大体量项目: "大体量项目";
                AI安全: "AI安全";
                保护AI: "保护AI";
                ACG: "ACG";
                SDL: "SDL";
                虚拟化: "虚拟化";
            }>>;
            exec_sponsor: z.ZodOptional<z.ZodString>;
        }, z.core.$strict>;
        gate0: z.ZodObject<{
            why_customer: z.ZodString;
            why_us: z.ZodString;
            decision_chain: z.ZodString;
            post_poc_decision: z.ZodString;
            competitor: z.ZodOptional<z.ZodString>;
        }, z.core.$strict>;
        round: z.ZodOptional<z.ZodObject<{
            submission_id: z.ZodUUID;
            date: z.ZodISODate;
            type: z.ZodEnum<{
                内部Review: "内部Review";
                客户阶段同步: "客户阶段同步";
                Checkpoint: "Checkpoint";
            }>;
            change: z.ZodEnum<{
                阶段推进: "阶段推进";
                场景新增: "场景新增";
                目标调整: "目标调整";
                证据补充: "证据补充";
                风险出现: "风险出现";
                风险解除: "风险解除";
                无实质进展: "无实质进展";
            }>;
            lines: z.ZodArray<z.ZodObject<{
                plan_id: z.ZodOptional<z.ZodUnion<[z.ZodTemplateLiteral<`plan-${string}`>, z.ZodString]>>;
                title: z.ZodString;
                status: z.ZodEnum<{
                    未开始: "未开始";
                    取消: "取消";
                    进行中: "进行中";
                    已完成: "已完成";
                    延期: "延期";
                }>;
                actual: z.ZodString;
                evidence: z.ZodOptional<z.ZodArray<z.ZodObject<{
                    title: z.ZodString;
                    link: z.ZodOptional<z.ZodString>;
                    type: z.ZodOptional<z.ZodEnum<{
                        文档: "文档";
                        截图: "截图";
                        数据: "数据";
                        邮件: "邮件";
                        链接: "链接";
                    }>>;
                }, z.core.$strict>>>;
                customer: z.ZodOptional<z.ZodObject<{
                    synced_with: z.ZodOptional<z.ZodString>;
                    feedback: z.ZodOptional<z.ZodString>;
                }, z.core.$strict>>;
                scenario_ids: z.ZodOptional<z.ZodArray<z.ZodString>>;
                criteria_ids: z.ZodOptional<z.ZodArray<z.ZodString>>;
                completion: z.ZodOptional<z.ZodEnum<{
                    "0%": "0%";
                    "25%": "25%";
                    "50%": "50%";
                    "75%": "75%";
                    "100%": "100%";
                }>>;
            }, z.core.$strict>>;
            next_plans: z.ZodArray<z.ZodObject<{
                id: z.ZodTemplateLiteral<`plan-${string}`>;
                goal: z.ZodString;
                owner: z.ZodString;
                deadline: z.ZodISODate;
            }, z.core.$strict>>;
        }, z.core.$strict>>;
        stage_notes: z.ZodOptional<z.ZodArray<z.ZodObject<{
            stage: z.ZodEnum<{
                G0: "G0";
                G1: "G1";
                G2: "G2";
                G4: "G4";
            }>;
            text: z.ZodString;
        }, z.core.$strict>>>;
    }, z.core.$strict>], null>;
    format: z.ZodLiteral<"poc-report/1">;
    ledger_version: z.ZodLiteral<"3.2">;
}, z.core.$strict>, z.ZodObject<{
    intent: z.ZodLiteral<"progress">;
    changes: z.ZodArray<z.ZodObject<{
        poc_id: z.ZodString;
        base: z.ZodString;
        round: z.ZodObject<{
            submission_id: z.ZodUUID;
            date: z.ZodISODate;
            type: z.ZodEnum<{
                内部Review: "内部Review";
                客户阶段同步: "客户阶段同步";
                Checkpoint: "Checkpoint";
            }>;
            change: z.ZodEnum<{
                阶段推进: "阶段推进";
                场景新增: "场景新增";
                目标调整: "目标调整";
                证据补充: "证据补充";
                风险出现: "风险出现";
                风险解除: "风险解除";
                无实质进展: "无实质进展";
            }>;
            lines: z.ZodArray<z.ZodObject<{
                plan_id: z.ZodOptional<z.ZodUnion<[z.ZodTemplateLiteral<`plan-${string}`>, z.ZodString]>>;
                title: z.ZodString;
                status: z.ZodEnum<{
                    未开始: "未开始";
                    取消: "取消";
                    进行中: "进行中";
                    已完成: "已完成";
                    延期: "延期";
                }>;
                actual: z.ZodString;
                evidence: z.ZodOptional<z.ZodArray<z.ZodObject<{
                    title: z.ZodString;
                    link: z.ZodOptional<z.ZodString>;
                    type: z.ZodOptional<z.ZodEnum<{
                        文档: "文档";
                        截图: "截图";
                        数据: "数据";
                        邮件: "邮件";
                        链接: "链接";
                    }>>;
                }, z.core.$strict>>>;
                customer: z.ZodOptional<z.ZodObject<{
                    synced_with: z.ZodOptional<z.ZodString>;
                    feedback: z.ZodOptional<z.ZodString>;
                }, z.core.$strict>>;
                scenario_ids: z.ZodOptional<z.ZodArray<z.ZodString>>;
                criteria_ids: z.ZodOptional<z.ZodArray<z.ZodString>>;
                completion: z.ZodOptional<z.ZodEnum<{
                    "0%": "0%";
                    "25%": "25%";
                    "50%": "50%";
                    "75%": "75%";
                    "100%": "100%";
                }>>;
            }, z.core.$strict>>;
            next_plans: z.ZodArray<z.ZodObject<{
                id: z.ZodTemplateLiteral<`plan-${string}`>;
                goal: z.ZodString;
                owner: z.ZodString;
                deadline: z.ZodISODate;
            }, z.core.$strict>>;
        }, z.core.$strict>;
        stage_notes: z.ZodOptional<z.ZodArray<z.ZodObject<{
            stage: z.ZodEnum<{
                G0: "G0";
                G1: "G1";
                G2: "G2";
                G4: "G4";
            }>;
            text: z.ZodString;
        }, z.core.$strict>>>;
    }, z.core.$strict>>;
    format: z.ZodLiteral<"poc-report/1">;
    ledger_version: z.ZodLiteral<"3.2">;
}, z.core.$strict>], "intent">;
export type Report = z.infer<typeof reportSchema>;
export type ReportRound = z.infer<typeof round>;
export type ReportLine = z.infer<typeof line>;
export declare function readReport(input: string): Report;
/** Stable by value rather than YAML formatting or key order; the real record is separate from the rendered subset. */
export declare function projectBase(project: PocRecord): string;
export declare function canonical(value: unknown): string;
export declare function lastRound(project: PocRecord): ProgressRecord | undefined;
export interface ReportPlan {
    id: string;
    goal: string;
    owner: string;
    deadline: string;
}
export declare function previousPlans(project: PocRecord): ReportPlan[];
/** Stable report-derived read data. Never treat colleague-reported status as a review verdict. */
export declare function structuredSummary(roundRecord: ProgressRecord): string;
/**
 * What the colleague needs to read before answering this round.
 *
 * The export used to carry only the previous plan, so a form opened as a blank
 * grid attached to nothing: the person filling it in had no way to know what the
 * project was for, what had already been tried, or what was still missing. This
 * projection is the whole project, flattened for a page that has no ledger and
 * no network.
 *
 * It is a **snapshot**, taken at export time, and strictly read-only. Every
 * field is already resolved to a string or a plain object — the page must never
 * reach back into `PocRecord`, because the record is not in the file.
 *
 * Deliberate shape choices:
 *
 * - `text` fields keep `''` for "not filled" instead of being omitted. The page
 *   renders "台账未填写" from the empty string; a missing key would force the
 *   page to invent a reason it cannot know.
 * - `rounds` is capped by the caller, not here. The projection reports every
 *   round it was given plus `roundTotal`, so the page can say "还有 N 轮未展开".
 */
export interface DossierRound {
    seq: string;
    date: string;
    type: string;
    change: string;
    /** `实测 91.2% …` — the round's own words, already joined. */
    actual: string;
    /**
     * Structured lines when the round has them, else `[]`. Customer feedback is
     * carried per line because that is where the report payload puts it: a 3.2
     * round may have a different conversation on every work item, and the ledger
     * forbids round-level mirrors of line facts.
     */
    lines: Array<{
        title: string;
        status: string;
        actual: string;
        customer: string;
    }>;
    completion: string;
    evidenceCount: number;
    /** `scn-01 · cri-02`, or `''`. */
    ids: string;
    customer: string;
}
export interface DossierProject {
    pocId: string;
    name: string;
    stage: string;
    status: string;
    owner: string;
    company: string;
    department: string;
    system: string;
    sales: string;
    techOwner: string;
    execSponsor: string;
    amountWan: string;
    pocType: string;
    /** Whole days in the current stage; `null` when the ledger has no `stage_since`. */
    daysInStage: number | null;
    /** `已导出的那一刻`, `''` when never fetched. */
    stageSince: string;
    g0Conclusion: string;
    g0Complete: boolean;
    gate0: {
        whyCustomer: string;
        whyUs: string;
        decisionChain: string;
        postPocDecision: string;
        competitor: string;
        /** Field keys still empty, in schema order: `['decision_chain', …]`. */
        missing: string[];
    };
    plan: {
        customerPain: string;
        expectedRecognition: string;
        ourEdge: string;
        timelineStart: string;
        timelineEnd: string;
        criteria: Array<{
            id: string;
            name: string;
            metric: string;
            status: string;
        }>;
        scenarios: Array<{
            id: string;
            name: string;
            goal: string;
            status: string;
            evidenceCount: number;
        }>;
        risks: Array<{
            name: string;
            level: string;
            mitigation: string;
        }>;
    };
    /** Newest first, already capped. */
    rounds: DossierRound[];
    /** How many rounds the ledger holds, for the "还有 N 轮" line. */
    roundTotal: number;
    outcome: {
        achievement: string;
        proved: string;
        recognized: string;
        nextBusiness: string;
        overall: string;
    };
    /** Derived counters the "现在卡在哪" row shows. */
    gaps: {
        stalled: boolean;
        stalledDays: number | null;
        unverifiedCriteria: number;
        g0Missing: number;
        pendingPlans: number;
    };
}
/** Flatten one round for the dossier list. */
export declare function dossierRound(entry: ProgressRecord): DossierRound;
/**
 * Build the read-only dossier embedded in every progress form.
 *
 * `recentRounds` is the caller's cap. Two is the default the user chose: enough
 * to see what was promised and what happened, few enough that a project with
 * forty rounds still opens instantly.
 */
export declare function buildDossier(project: PocRecord, summary: {
    daysInStage: number | null;
    stageSince: string;
    g0Conclusion: string;
    g0Complete: boolean;
    unverifiedCriteria: number;
}, recentRounds?: number): DossierProject;
export {};
