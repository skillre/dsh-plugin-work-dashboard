import YAML from 'yaml';
import { canReportProgress } from './progress.js';
import { canonical, LEDGER_VERSION, previousPlans, projectBase, reportSchema } from './report-contract.js';
function requireUnique(values, what) {
    if (new Set(values).size !== values.length)
        throw new Error(`${what} 不可重复`);
}
function candidateRound(project, round, notes) {
    const plans = previousPlans(project);
    const byId = new Map(plans.map((p) => [p.id, p]));
    const used = round.lines.flatMap((line) => line.plan_id ? [line.plan_id] : []);
    requireUnique(used, '上轮计划的反馈');
    for (const line of round.lines) {
        if (line.plan_id && byId.get(line.plan_id)?.goal !== line.title)
            throw new Error('反馈条目不匹配上轮计划编号或标题');
        for (const [ids, available, name] of [
            [line.scenario_ids, project.plan?.scenarios, '场景'], [line.criteria_ids, project.plan?.criteria, '指标'],
        ]) {
            requireUnique(ids ?? [], `${line.title} 的${name}`);
            for (const id of ids ?? []) {
                if (!available?.some((item) => item.id === id))
                    throw new Error(`${line.title}：${name} ${id} 不存在`);
            }
        }
    }
    if (used.length !== plans.length)
        throw new Error('请逐项填写上轮计划，含未开始或取消的项目');
    const oldPlanIds = (project.progress ?? []).flatMap((entry) => (entry.next_plans ?? []).map((p) => p.id));
    requireUnique([...oldPlanIds, ...round.next_plans.map((plan) => plan.id)], '计划编号');
    if (!round.lines.length && !round.next_plans.length && round.change !== '无实质进展') {
        throw new Error('请填写一个进展或下一步计划；都没有时请选择「无实质进展」');
    }
    let max = 0;
    for (const entry of project.progress ?? []) {
        if (typeof entry.seq === 'number' && Number.isSafeInteger(entry.seq))
            max = Math.max(max, entry.seq);
    }
    if (max >= Number.MAX_SAFE_INTEGER)
        throw new Error('台账轮次编号超出可用范围');
    const { lines, ...facts } = round;
    return {
        seq: max + 1, ...facts, ...(notes?.length ? { stage_notes: notes } : {}),
        lines: lines.map((line) => ({
            title: line.title, status: line.status, actual: line.actual,
            ...(line.plan_id ? { plan_id: line.plan_id } : {}),
            ...(line.evidence ? { evidence: line.evidence.map((entry) => ({ title: entry.title, link: entry.link ?? null, type: entry.type ?? null })) } : {}),
            ...(line.customer ? { customer: { ...(line.customer.synced_with ? { synced_with: line.customer.synced_with } : {}), ...(line.customer.feedback ? { feedback: line.customer.feedback } : {}) } } : {}),
            ...(line.scenario_ids ? { scenario_ids: line.scenario_ids } : {}),
            ...(line.criteria_ids ? { criteria_ids: line.criteria_ids } : {}),
            ...(line.completion ? { completion: line.completion } : {}),
        })),
    };
}
function sameSubmission(stored, round, notes) {
    // A reviewer may have supplemented a line with a separate audit. It is not a
    // member-submitted change and does not affect the replay comparison.
    const { seq: _seq, stage_notes, lines, ...rest } = stored;
    return canonical({ ...rest, lines: lines?.map(({ review: _review, evidence, ...facts }) => ({ ...facts, ...(evidence ? { evidence: evidence.map((entry) => ({ title: entry.title, ...(entry.link ? { link: entry.link } : {}), ...(entry.type ? { type: entry.type } : {}) })) } : {}) })), stage_notes: stage_notes ?? [] })
        === canonical({ ...round, stage_notes: notes ?? [] });
}
/** Pure, all-or-nothing planning. Do not call Git or write the user's ledger. */
export function prepareReport(input, existing) {
    const report = reportSchema.parse(input);
    requireUnique(report.changes.map((change) => change.poc_id), '项目编号');
    requireUnique(report.changes.flatMap((change) => change.round ? [change.round.submission_id] : []), '回执编号');
    if (report.intent === 'new') {
        const change = report.changes[0];
        const { poc_id: pocId, identity, gate0, round, stage_notes: notes } = change;
        requireUnique((notes ?? []).map((note) => note.stage), '补充阶段');
        if (notes?.length && !round)
            throw new Error('保存阶段补充需随首轮进展记录');
        const { company, system, department, name, owner, tech_owner, amount_wan, poc_type, sales, exec_sponsor } = identity;
        const project = {
            schema_version: LEDGER_VERSION, poc_id: pocId, name, owner, tech_owner,
            amount_wan: amount_wan ?? null, poc_type: poc_type ?? null, sales: sales ?? null, exec_sponsor: exec_sponsor ?? null,
            org: { company, system: system ?? null, department: department ?? null },
            stage: 'G0-立项', status: '未开始',
            gate0: { ...gate0, competitor: gate0.competitor ?? null }, plan: { scenarios: [], criteria: [], risks: [] }, progress: [], outcome: {},
        };
        if (existing.has(pocId))
            throw new Error(`项目 ${pocId} 已存在，不能用新建回执覆盖`);
        if (round)
            project.progress.push(candidateRound(project, round, notes));
        return [{ pocId, action: 'create', ...(round ? { seq: 1 } : {}), yaml: YAML.stringify(project) }];
    }
    return report.changes.map(({ poc_id: pocId, base, round, stage_notes: notes }) => {
        requireUnique((notes ?? []).map((note) => note.stage), '补充阶段');
        const source = existing.get(pocId);
        if (!source)
            throw new Error(`项目 ${pocId} 不存在，不能自动新建`);
        const doc = YAML.parseDocument(source);
        if (doc.errors.length)
            throw new Error(`${pocId} 的台账 YAML 无法解析`);
        const project = doc.toJS({ maxAliasCount: 50 });
        if (!project || project.poc_id !== pocId)
            throw new Error(`${pocId} 文件内编号不匹配`);
        if (!Array.isArray(project.progress))
            throw new Error(`${pocId} 的历史进展不是列表`);
        if (project.schema_version !== LEDGER_VERSION)
            throw new Error(`${pocId} 尚未迁移到台账 3.2，请先迁移再重新导出`);
        const saved = project.progress.find((entry) => entry?.submission_id === round.submission_id);
        if (saved) {
            if (!sameSubmission(saved, round, notes))
                throw new Error(`${pocId}：同一个回执编号已入账，但内容不同，不能重复提交`);
            return { pocId, action: 'unchanged', ...(typeof saved.seq === 'number' ? { seq: saved.seq } : {}) };
        }
        if (projectBase(project) !== base)
            throw new Error(`${pocId} 自导出后已有变更。请核对差异后重新导出，不能覆盖或把旧计划当成当前计划。`);
        if (!canReportProgress(project.stage, project.status))
            throw new Error(`${pocId} 已结束，不能追加进展`);
        const entry = candidateRound(project, round, notes);
        const list = doc.get('progress', true);
        if (!YAML.isSeq(list))
            throw new Error(`${pocId} 的进展不是可追加的 YAML 列表`);
        list.add(doc.createNode(entry));
        return { pocId, action: 'append', seq: entry.seq, yaml: doc.toString() };
    });
}
