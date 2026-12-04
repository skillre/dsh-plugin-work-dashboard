/**
 * POC 3.2 report page: the offline form a colleague edits, plus the read-only
 * return receipt it produces.
 *
 * ## Contract
 *
 * The Host writes the shell and the data block; this module only supplies two
 * strings:
 *
 * - `REPORT_STYLE`  — embedded in a `<style>` element.
 * - `REPORT_PAGE_SCRIPT` — embedded in a `<script>` element **after** the DOM
 *   nodes `<main id="app"></main>` and
 *   a `<script type="application/json" id="poc-report-input">` data block (with its
 *   matching closing tag) that carries the page payload.
 *
 * Everything else is built here. The page has to work from `file://` with no
 * network, so there are no imports, no fonts, no images and no requests.
 *
 * ## Why the script is a function rendered through `toString()`
 *
 * The script is write-once plain JavaScript that runs inside the generated HTML
 * page. If it were a template literal it would get no TypeScript checking at
 * all — the first symptom of a typo would be a blank page on a colleague's
 * laptop. So the browser code lives in `reportPage()`, a normal typed function,
 * and is serialised with `Function.prototype.toString()`. Everything it needs is
 * declared inside it: no module scope, no Host constants, no `Node` APIs.
 *
 * The generated return receipt is a self-contained HTML file. It repeats the
 * payload in `<script type="application/json" id="poc-return-data">` (escaped,
 * never executed) and lists the same facts as readable cards for a recipient
 * who just double-clicks the file. The receipt carries no scripts beyond that
 * inert JSON block.
 *
 * ## The payload (poc-report/1, ledger_version 3.2)
 *
 * `changes[]` is one entry per project the colleague actually filled in:
 *
 * - `new`:      `{ poc_id, identity, gate0, stage_notes?, round? }`
 * - `progress`: `{ poc_id, base, stage_notes?, round }`
 *
 * `round` is `{ submission_id, date, type, change, lines[], next_plans[] }`.
 * Facts only: no `seq`, no Gate verdicts, no `review`. Execution state lives on
 * each line and is not a result. Empty optional fields are omitted rather than
 * sent as `null`, so "not answered" stays distinguishable from "answered empty".
 *
 * ## Host integration
 *
 * Drafts are stored under `poc-report-draft:<form_id>` and are discarded when
 * the form's per-project `base` digests change, so a draft can never be applied
 * on top of a different baseline.
 */
/**
 * Build and run the page.
 *
 * This function is serialised verbatim into the generated HTML, so it must stay
 * self-contained: every helper is declared inside it, and it references no
 * module-level value. TypeScript still checks the body before it is stringified.
 */
function reportPage() {
    'use strict';
    var win = globalThis;
    var doc = win.document;
    if (!doc)
        return;
    // -------------------------------------------------------------------------
    // Tiny helpers
    // -------------------------------------------------------------------------
    function txt(value) {
        if (value === null || value === undefined)
            return '';
        return String(value);
    }
    function trim(value) {
        return txt(value).replace(/^\s+|\s+$/g, '');
    }
    /** Read a string with a hard length cap, so a corrupted draft cannot bloat the page. */
    function str(value, max) {
        var text = typeof value === 'string' ? value : '';
        return text.length > max ? text.slice(0, max) : text;
    }
    function escapeHtml(value) {
        return txt(value)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }
    /**
     * Escape a JSON string for a `<script type="application/json">` block.
     *
     * A literal closing script tag inside the data would end the element before its
     * content did. Escaping `<`/`>` as JSON unicode escapes keeps the bytes valid
     * JSON and inert, so the data can never become markup or code.
     */
    function scriptSafe(json) {
        return json
            .replace(/</g, '\\u003c')
            .replace(/>/g, '\\u003e')
            .replace(/\u2028/g, '\\u2028')
            .replace(/\u2029/g, '\\u2029');
    }
    function localToday() {
        var date = new Date();
        var month = date.getMonth() + 1;
        var day = date.getDate();
        return date.getFullYear() + '-' + (month < 10 ? '0' : '') + month + '-' + (day < 10 ? '0' : '') + day;
    }
    function isCalendarDate(value) {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(value))
            return false;
        var parts = value.split('-');
        var year = Number(at(parts, 0));
        var month = Number(at(parts, 1));
        var day = Number(at(parts, 2));
        if (!(year > 1900 && year < 2200) || !(month >= 1 && month <= 12) || !(day >= 1))
            return false;
        var leap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
        var lengths = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
        var max = at(lengths, month - 1);
        return typeof max === 'number' && day <= max;
    }
    function isUuid(value) {
        return /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/.test(txt(value));
    }
    function uuid() {
        var cryptoObj = win.crypto;
        if (cryptoObj && typeof cryptoObj.randomUUID === 'function') {
            try {
                return String(cryptoObj.randomUUID());
            }
            catch (error) { }
        }
        var bytes = new Uint8Array(16);
        var filled = false;
        if (cryptoObj && typeof cryptoObj.getRandomValues === 'function') {
            try {
                cryptoObj.getRandomValues(bytes);
                filled = true;
            }
            catch (error) { }
        }
        if (!filled) {
            for (var i = 0; i < 16; i += 1)
                bytes[i] = Math.floor(Math.random() * 256);
        }
        bytes[6] = (at(bytes, 6) & 15) | 64;
        bytes[8] = (at(bytes, 8) & 63) | 128;
        var hex = '';
        for (var j = 0; j < 16; j += 1)
            hex += (at(bytes, j) + 256).toString(16).slice(1);
        return hex.slice(0, 8) + '-' + hex.slice(8, 12) + '-' + hex.slice(12, 16) + '-' + hex.slice(16, 20) + '-' + hex.slice(20);
    }
    function statusTone(value) {
        if (value === '已完成')
            return 'done';
        if (value === '进行中')
            return 'doing';
        if (value === '延期')
            return 'delay';
        if (value === '取消')
            return 'drop';
        return 'idle';
    }
    function el(tag, cls) {
        var node = doc.createElement(tag);
        if (cls)
            node.className = cls;
        return node;
    }
    function addText(parent, value) {
        parent.appendChild(doc.createTextNode(txt(value)));
    }
    function append(parent, child) {
        parent.appendChild(child);
        return child;
    }
    function clearNode(node) {
        while (node && node.firstChild)
            node.removeChild(node.firstChild);
    }
    function setText(node, value) {
        if (node)
            node.textContent = txt(value);
    }
    /** First ancestor (or self) carrying the attribute, or null. */
    function closestAttr(target, attr) {
        var node = target;
        while (node && node !== doc) {
            if (node.nodeType === 1 && typeof node.hasAttribute === 'function' && node.hasAttribute(attr))
                return node;
            node = node.parentNode;
        }
        return null;
    }
    function dataOf(node, key) {
        if (!node || typeof node.getAttribute !== 'function')
            return '';
        return txt(node.getAttribute('data-' + key));
    }
    function idFor(path) {
        return 'rp-' + path.replace(/[^A-Za-z0-9]+/g, '-');
    }
    function messageOf(error) {
        if (error && typeof error.message === 'string')
            return error.message;
        return txt(error);
    }
    function at(list, index) {
        return list[index];
    }
    // -------------------------------------------------------------------------
    // Data from the Host
    // -------------------------------------------------------------------------
    var FALLBACK_ENUMS = {
        type: ['内部Review', '客户阶段同步', 'Checkpoint'],
        change: ['阶段推进', '场景新增', '目标调整', '证据补充', '风险出现', '风险解除', '无实质进展'],
        status: ['已完成', '进行中', '未开始', '延期', '取消'],
        evidence: ['文档', '截图', '数据', '邮件', '链接'],
        completion: ['0%', '25%', '50%', '75%', '100%'],
        system: ['人保体系', '国寿体系'],
        poc_type: ['SDL', 'ACG', 'AI安全', '保护AI', '虚拟化', '大体量项目'],
        risk: ['high', 'medium', 'low'],
    };
    var STAGES = ['G0', 'G1', 'G2', 'G4'];
    var STAGE_LABELS = {
        G0: 'G0 · 立项',
        G1: 'G1 · 方案设计',
        G2: 'G2 · 方案验证',
        G4: 'G4 · 结果转化',
    };
    var intent = 'new';
    var today = '';
    var formId = '';
    var enums = {};
    var projectInputs = [];
    var bases = [];
    /** The parsed `poc-report-input` block, kept so a save can embed it again. */
    var inputRaw = null;
    var state = { active: 0, workspaces: [], screen: 1 };
    /** The project's read-only second screen, or `null` when the Host had none. */
    var dossier = null;
    /** `2026-12-03 22:41`, the moment the snapshot was taken. */
    var exportedAt = '';
    var app = null;
    var fieldRefs = {};
    var notices = [];
    var noticesRendered = {};
    var storageOk = false;
    var storageKey = '';
    var saveTimer = null;
    var barTimer = null;
    var exporting = false;
    var justExported = false;
    var booted = false;
    function normalizeEnums(raw) {
        var result = {};
        var keys = ['type', 'change', 'status', 'evidence', 'completion', 'system', 'poc_type', 'risk'];
        for (var i = 0; i < keys.length; i += 1) {
            var key = at(keys, i);
            var source = raw && Array.isArray(at(raw, key)) ? at(raw, key) : [];
            var list = [];
            for (var j = 0; j < source.length; j += 1) {
                var value = trim(at(source, j));
                if (value !== '' && list.indexOf(value) < 0)
                    list.push(value);
            }
            result[key] = list.length ? list : at(FALLBACK_ENUMS, key).slice();
        }
        return result;
    }
    function toProjectInput(raw) {
        var plansIn = raw && Array.isArray(raw.previous_plans) ? raw.previous_plans : [];
        var plans = [];
        for (var i = 0; i < plansIn.length; i += 1) {
            var plan = at(plansIn, i);
            if (!plan || typeof plan !== 'object')
                continue;
            plans.push({
                id: str(plan.id, 120),
                goal: str(plan.goal, 1000),
                owner: str(plan.owner, 120),
                deadline: str(plan.deadline, 20),
            });
        }
        function named(list) {
            var out = [];
            var source = Array.isArray(list) ? list : [];
            for (var k = 0; k < source.length; k += 1) {
                var item = at(source, k);
                if (!item || typeof item !== 'object')
                    continue;
                var id = str(item.id, 120);
                var name = str(item.name, 500);
                if (id === '' && name === '')
                    continue;
                out.push({ id: id, name: name });
            }
            return out;
        }
        var count = Number(raw && raw.round_count);
        return {
            pocId: str(raw && raw.poc_id, 120),
            name: str(raw && raw.name, 500),
            stage: str(raw && raw.stage, 60),
            status: str(raw && raw.status, 60),
            owner: str(raw && raw.owner, 120),
            company: str(raw && raw.company, 200),
            base: str(raw && raw.base, 4000),
            previousDate: str(raw && raw.previous_date, 20),
            roundCount: Number.isFinite(count) ? count : 0,
            previousPlans: plans,
            scenarios: named(raw && raw.scenarios),
            criteria: named(raw && raw.criteria),
        };
    }
    function parseInput() {
        var node = doc.getElementById('poc-report-input');
        var raw = node ? txt(node.textContent) : '';
        if (trim(raw) === '')
            throw new Error('页面里没有找到 poc-report-input 数据块，无法显示表单。');
        var parsed;
        try {
            parsed = JSON.parse(raw);
        }
        catch (error) {
            throw new Error('表单数据不是合法 JSON，无法显示表单。');
        }
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
            throw new Error('表单数据格式不对：顶层必须是对象。');
        }
        return parsed;
    }
    /**
     * Coerce the Host's dossier into the shape the second screen renders.
     *
     * Returns `null` for anything unusable rather than throwing: the dossier is
     * context, and a malformed one must not stop the colleague from recording this
     * round. An `undefined` dossier (a new-project form) is the normal case, not an
     * error.
     *
     * Every string is length-capped so a corrupted payload cannot bloat the page,
     * and every list is bounded so one enormous project cannot make the file slow
     * to open.
     */
    function normalizeDossier(raw) {
        if (!raw || typeof raw !== 'object' || Array.isArray(raw))
            return null;
        function strList(value, max) {
            var source = Array.isArray(value) ? value : [];
            var out = [];
            for (var i = 0; i < source.length && out.length < max; i += 1) {
                var item = str(at(source, i), 200);
                if (item !== '')
                    out.push(item);
            }
            return out;
        }
        var g0 = raw.gate0 && typeof raw.gate0 === 'object' ? raw.gate0 : {};
        var plan = raw.plan && typeof raw.plan === 'object' ? raw.plan : {};
        var outcome = raw.outcome && typeof raw.outcome === 'object' ? raw.outcome : {};
        var gaps = raw.gaps && typeof raw.gaps === 'object' ? raw.gaps : {};
        function refs(source, max, build) {
            var list = Array.isArray(source) ? source : [];
            var out = [];
            for (var i = 0; i < list.length && out.length < max; i += 1) {
                var item = at(list, i);
                if (!item || typeof item !== 'object')
                    continue;
                out.push(build(item));
            }
            return out;
        }
        var rounds = [];
        var roundSource = Array.isArray(raw.rounds) ? raw.rounds : [];
        for (var r = 0; r < roundSource.length && rounds.length < 10; r += 1) {
            var round = at(roundSource, r);
            if (!round || typeof round !== 'object')
                continue;
            var lines = [];
            var lineSource = Array.isArray(round.lines) ? round.lines : [];
            for (var l = 0; l < lineSource.length && lines.length < 100; l += 1) {
                var line = at(lineSource, l);
                if (!line || typeof line !== 'object')
                    continue;
                lines.push({ title: str(line.title, 500), status: str(line.status, 30), actual: str(line.actual, 4000) });
            }
            rounds.push({
                seq: str(round.seq, 20),
                date: str(round.date, 20),
                type: str(round.type, 40),
                change: str(round.change, 40),
                actual: str(round.actual, 12_000),
                lines: lines,
                completion: str(round.completion, 10),
                evidenceCount: typeof round.evidenceCount === 'number' && round.evidenceCount >= 0 ? round.evidenceCount : 0,
                ids: str(round.ids, 400),
                customer: str(round.customer, 1000),
            });
        }
        var total = Number(raw.roundTotal);
        return {
            pocId: str(raw.pocId, 120),
            name: str(raw.name, 500),
            stage: str(raw.stage, 60),
            status: str(raw.status, 60),
            owner: str(raw.owner, 120),
            company: str(raw.company, 200),
            department: str(raw.department, 200),
            system: str(raw.system, 40),
            sales: str(raw.sales, 120),
            techOwner: str(raw.techOwner, 120),
            execSponsor: str(raw.execSponsor, 120),
            amountWan: str(raw.amountWan, 30),
            pocType: str(raw.pocType, 40),
            daysInStage: typeof raw.daysInStage === 'number' && Number.isFinite(raw.daysInStage) ? raw.daysInStage : null,
            stageSince: str(raw.stageSince, 20),
            g0Conclusion: str(raw.g0Conclusion, 60),
            g0Complete: raw.g0Complete === true,
            gate0: {
                whyCustomer: str(g0.whyCustomer, 12_000),
                whyUs: str(g0.whyUs, 12_000),
                decisionChain: str(g0.decisionChain, 12_000),
                postPocDecision: str(g0.postPocDecision, 12_000),
                competitor: str(g0.competitor, 1000),
                missing: strList(g0.missing, 20),
            },
            plan: {
                customerPain: str(plan.customerPain, 4000),
                expectedRecognition: str(plan.expectedRecognition, 4000),
                ourEdge: str(plan.ourEdge, 4000),
                timelineStart: str(plan.timelineStart, 20),
                timelineEnd: str(plan.timelineEnd, 20),
                criteria: refs(plan.criteria, 100, function (item) {
                    return { id: str(item.id, 40), name: str(item.name, 500), metric: str(item.metric, 1000), status: str(item.status, 40) };
                }),
                scenarios: refs(plan.scenarios, 100, function (item) {
                    return {
                        id: str(item.id, 40), name: str(item.name, 500), goal: str(item.goal, 2000), status: str(item.status, 40),
                        evidenceCount: typeof item.evidenceCount === 'number' && item.evidenceCount >= 0 ? item.evidenceCount : 0,
                    };
                }),
                risks: refs(plan.risks, 50, function (item) {
                    return { name: str(item.name, 500), level: str(item.level, 20), mitigation: str(item.mitigation, 2000) };
                }),
            },
            rounds: rounds,
            roundTotal: Number.isFinite(total) && total >= 0 ? total : rounds.length,
            outcome: {
                achievement: str(outcome.achievement, 2000),
                proved: str(outcome.proved, 4000),
                recognized: str(outcome.recognized, 4000),
                nextBusiness: str(outcome.nextBusiness, 4000),
                overall: str(outcome.overall, 4000),
            },
            gaps: {
                stalled: gaps.stalled === true,
                stalledDays: typeof gaps.stalledDays === 'number' && Number.isFinite(gaps.stalledDays) ? gaps.stalledDays : null,
                unverifiedCriteria: typeof gaps.unverifiedCriteria === 'number' && gaps.unverifiedCriteria >= 0 ? gaps.unverifiedCriteria : 0,
                g0Missing: typeof gaps.g0Missing === 'number' && gaps.g0Missing >= 0 ? gaps.g0Missing : 0,
                pendingPlans: typeof gaps.pendingPlans === 'number' && gaps.pendingPlans >= 0 ? gaps.pendingPlans : 0,
            },
        };
    }
    function normalizeData(raw) {
        intent = raw.intent === 'progress' ? 'progress' : 'new';
        today = isCalendarDate(txt(raw.today)) ? txt(raw.today) : localToday();
        formId = trim(raw.form_id) || 'draft-' + today;
        exportedAt = trim(raw.exported_at);
        dossier = normalizeDossier(raw.dossier);
        enums = normalizeEnums(raw.enums);
        projectInputs = [];
        if (intent === 'progress') {
            var list = Array.isArray(raw.projects) ? raw.projects : [];
            for (var i = 0; i < list.length; i += 1) {
                projectInputs.push(toProjectInput(at(list, i)));
            }
            if (!projectInputs.length)
                throw new Error('记录进展的表单里没有项目数据，无法显示表单。');
        }
        bases = [];
        for (var j = 0; j < projectInputs.length; j += 1)
            bases.push(at(projectInputs, j).base);
    }
    // -------------------------------------------------------------------------
    // State factories
    // -------------------------------------------------------------------------
    function blankIdentity() {
        return {
            pocId: '',
            name: '',
            owner: '',
            company: '',
            system: '',
            department: '',
            sales: '',
            amountWan: '',
            pocType: '',
            techOwner: '',
            execSponsor: '',
        };
    }
    function blankGate0() {
        return { whyCustomer: '', whyUs: '', decisionChain: '', postPocDecision: '', competitor: '' };
    }
    function blankStageNotes() {
        return { G0: '', G1: '', G2: '', G4: '' };
    }
    function makeEvidence(ws) {
        ws.evSeq += 1;
        return { key: 'e' + ws.evSeq, title: '', link: '', type: '' };
    }
    function makeExtraLine(ws) {
        ws.lineSeq += 1;
        return {
            key: 'x' + ws.lineSeq,
            planId: '',
            title: '',
            editableTitle: true,
            status: '',
            actual: '',
            evidence: [makeEvidence(ws)],
            customerSynced: '',
            customerFeedback: '',
            scenarioIds: [],
            criteriaIds: [],
            completion: '',
        };
    }
    function makePlan(ws) {
        ws.planSeq += 1;
        return { key: 'n' + ws.planSeq, id: 'plan-' + uuid(), goal: '', owner: '', deadline: '' };
    }
    function makeNewWorkspace() {
        return {
            index: 0,
            isNew: true,
            input: null,
            identity: blankIdentity(),
            gate0: blankGate0(),
            roundDate: today,
            roundType: '',
            roundChange: '',
            lines: [],
            plansChoice: '',
            plans: [],
            noProgress: false,
            stageNotes: blankStageNotes(),
            openLines: {},
            stageTab: 'G0',
            stageOpen: true,
            submissionId: '',
            lastSignature: '',
            lineSeq: 0,
            planSeq: 0,
            evSeq: 0,
        };
    }
    function makeProgressWorkspace(input, index) {
        var ws = {
            index: index,
            isNew: false,
            input: input,
            identity: blankIdentity(),
            gate0: blankGate0(),
            roundDate: today,
            roundType: '',
            roundChange: '',
            lines: [],
            plansChoice: '',
            plans: [],
            noProgress: false,
            stageNotes: blankStageNotes(),
            openLines: {},
            stageTab: 'G0',
            stageOpen: true,
            submissionId: '',
            lastSignature: '',
            lineSeq: 0,
            planSeq: 0,
            evSeq: 0,
        };
        for (var i = 0; i < input.previousPlans.length; i += 1) {
            var plan = at(input.previousPlans, i);
            ws.lines.push({
                key: 'p' + i,
                planId: plan.id,
                title: plan.goal,
                editableTitle: false,
                status: '',
                actual: '',
                evidence: [makeEvidence(ws)],
                customerSynced: '',
                customerFeedback: '',
                scenarioIds: [],
                criteriaIds: [],
                completion: '',
            });
        }
        // One blank plan-external row is present from the start, so "计划之外还做了
        // 什么" opens with a field to type in instead of a button. It carries no
        // content, so validation ignores it and `buildRound` drops it.
        ws.lines.push(makeExtraLine(ws));
        ws.openLines[at(ws.lines, ws.lines.length - 1).key] = false;
        return ws;
    }
    function makeWorkspaces() {
        if (intent === 'new')
            return [makeNewWorkspace()];
        var list = [];
        for (var i = 0; i < projectInputs.length; i += 1) {
            list.push(makeProgressWorkspace(at(projectInputs, i), i));
        }
        return list;
    }
    function activeWorkspace() {
        var ws = at(state.workspaces, state.active);
        if (ws)
            return ws;
        return at(state.workspaces, 0);
    }
    function findLine(ws, key) {
        for (var i = 0; i < ws.lines.length; i += 1) {
            if (at(ws.lines, i).key === key)
                return at(ws.lines, i);
        }
        return null;
    }
    function findEvidence(line, key) {
        for (var i = 0; i < line.evidence.length; i += 1) {
            if (at(line.evidence, i).key === key)
                return at(line.evidence, i);
        }
        return null;
    }
    function findPlan(ws, key) {
        for (var i = 0; i < ws.plans.length; i += 1) {
            if (at(ws.plans, i).key === key)
                return at(ws.plans, i);
        }
        return null;
    }
    // -------------------------------------------------------------------------
    // Drafts
    // -------------------------------------------------------------------------
    function probeStorage() {
        try {
            win.localStorage.setItem('__poc_report_probe__', '1');
            win.localStorage.removeItem('__poc_report_probe__');
            return true;
        }
        catch (error) {
            return false;
        }
    }
    function serializeState() {
        var workspaces = [];
        for (var i = 0; i < state.workspaces.length; i += 1) {
            var ws = at(state.workspaces, i);
            workspaces.push({
                isNew: ws.isNew,
                identity: ws.identity,
                gate0: ws.gate0,
                roundDate: ws.roundDate,
                roundType: ws.roundType,
                roundChange: ws.roundChange,
                lines: ws.lines,
                plansChoice: ws.plansChoice,
                plans: ws.plans,
                noProgress: ws.noProgress,
                stageNotes: ws.stageNotes,
                submissionId: ws.submissionId,
                lastSignature: ws.lastSignature,
                lineSeq: ws.lineSeq,
                planSeq: ws.planSeq,
                evSeq: ws.evSeq,
            });
        }
        return {
            v: 1,
            formId: formId,
            intent: intent,
            bases: bases,
            active: state.active,
            workspaces: workspaces,
        };
    }
    function saveDraftNow() {
        if (!storageOk || storageKey === '')
            return;
        try {
            win.localStorage.setItem(storageKey, JSON.stringify(serializeState()));
        }
        catch (error) {
            storageOk = false;
            pushNotice('storage', '浏览器没有可用的本地存储，草稿无法自动保存；请填完后及时点「保存」。', true);
        }
    }
    function scheduleSave() {
        if (!storageOk)
            return;
        if (saveTimer)
            win.clearTimeout(saveTimer);
        saveTimer = win.setTimeout(saveDraftNow, 300);
    }
    function enumMember(list, value) {
        return list.indexOf(value) >= 0 ? value : '';
    }
    function applyLineFields(ws, line, saved) {
        if (!saved || typeof saved !== 'object')
            return;
        if (line.editableTitle)
            line.title = str(saved.title, 500);
        line.status = enumMember(enums.status, str(saved.status, 30));
        line.actual = str(saved.actual, 5000);
        line.customerSynced = str(saved.customerSynced, 500);
        line.customerFeedback = str(saved.customerFeedback, 5000);
        line.completion = enumMember(enums.completion, str(saved.completion, 10));
        var scenarios = ws.input ? ws.input.scenarios : [];
        var criteria = ws.input ? ws.input.criteria : [];
        line.scenarioIds = [];
        var savedScenarios = Array.isArray(saved.scenarioIds) ? saved.scenarioIds : [];
        for (var i = 0; i < savedScenarios.length; i += 1) {
            var scn = str(at(savedScenarios, i), 120);
            if (!scn)
                continue;
            for (var s = 0; s < scenarios.length; s += 1) {
                if (at(scenarios, s).id === scn)
                    line.scenarioIds.push(scn);
            }
        }
        line.criteriaIds = [];
        var savedCriteria = Array.isArray(saved.criteriaIds) ? saved.criteriaIds : [];
        for (var j = 0; j < savedCriteria.length; j += 1) {
            var cri = str(at(savedCriteria, j), 120);
            if (!cri)
                continue;
            for (var c = 0; c < criteria.length; c += 1) {
                if (at(criteria, c).id === cri)
                    line.criteriaIds.push(cri);
            }
        }
        var evidence = Array.isArray(saved.evidence) ? saved.evidence : [];
        var restored = [];
        for (var e = 0; e < evidence.length && restored.length < 30; e += 1) {
            var item = at(evidence, e);
            if (!item || typeof item !== 'object')
                continue;
            var title = str(item.title, 500);
            var link = str(item.link, 1000);
            var type = enumMember(enums.evidence, str(item.type, 30));
            if (title === '' && link === '' && type === '')
                continue;
            var ev = makeEvidence(ws);
            ev.title = title;
            ev.link = link;
            ev.type = type;
            restored.push(ev);
        }
        if (restored.length)
            line.evidence = restored;
    }
    function restoreWorkspace(ws, saved) {
        if (!saved || typeof saved !== 'object')
            return;
        var savedIdentity = saved.identity && typeof saved.identity === 'object' ? saved.identity : {};
        ws.identity.pocId = str(savedIdentity.pocId, 120);
        ws.identity.name = str(savedIdentity.name, 500);
        ws.identity.owner = str(savedIdentity.owner, 120);
        ws.identity.company = str(savedIdentity.company, 200);
        ws.identity.system = enumMember(enums.system, str(savedIdentity.system, 40));
        ws.identity.department = str(savedIdentity.department, 200);
        ws.identity.sales = str(savedIdentity.sales, 120);
        ws.identity.amountWan = str(savedIdentity.amountWan, 30);
        ws.identity.pocType = enumMember(enums.poc_type, str(savedIdentity.pocType, 40));
        ws.identity.techOwner = str(savedIdentity.techOwner, 120);
        ws.identity.execSponsor = str(savedIdentity.execSponsor, 120);
        var savedGate0 = saved.gate0 && typeof saved.gate0 === 'object' ? saved.gate0 : {};
        ws.gate0.whyCustomer = str(savedGate0.whyCustomer, 5000);
        ws.gate0.whyUs = str(savedGate0.whyUs, 5000);
        ws.gate0.decisionChain = str(savedGate0.decisionChain, 5000);
        ws.gate0.postPocDecision = str(savedGate0.postPocDecision, 5000);
        ws.gate0.competitor = str(savedGate0.competitor, 1000);
        ws.roundDate = isCalendarDate(str(saved.roundDate, 20)) ? str(saved.roundDate, 20) : today;
        ws.roundType = enumMember(enums.type, str(saved.roundType, 40));
        ws.roundChange = enumMember(enums.change, str(saved.roundChange, 40));
        var savedNotes = saved.stageNotes && typeof saved.stageNotes === 'object' ? saved.stageNotes : {};
        ws.stageNotes.G0 = str(savedNotes.G0, 5000);
        ws.stageNotes.G1 = str(savedNotes.G1, 5000);
        ws.stageNotes.G2 = str(savedNotes.G2, 5000);
        ws.stageNotes.G4 = str(savedNotes.G4, 5000);
        ws.plansChoice = txt(saved.plansChoice) === 'has' || txt(saved.plansChoice) === 'none' ? txt(saved.plansChoice) : '';
        ws.noProgress = saved.noProgress === true && ws.input !== null && ws.input.previousPlans.length === 0;
        ws.submissionId = isUuid(saved.submissionId) ? str(saved.submissionId, 40) : '';
        ws.lastSignature = str(saved.lastSignature, 4000);
        var savedLines = Array.isArray(saved.lines) ? saved.lines : [];
        var byPlan = {};
        var extras = [];
        for (var i = 0; i < savedLines.length; i += 1) {
            var savedLine = at(savedLines, i);
            if (!savedLine || typeof savedLine !== 'object')
                continue;
            var planId = str(savedLine.planId, 120);
            if (planId !== '')
                byPlan[planId] = savedLine;
            else
                extras.push(savedLine);
        }
        for (var j = 0; j < ws.lines.length; j += 1) {
            var line = at(ws.lines, j);
            if (!line.editableTitle && at(byPlan, line.planId))
                applyLineFields(ws, line, at(byPlan, line.planId));
        }
        // Plan-external rows: the boot workspace already carries one blank row so the
        // section opens with a field to type in, but that row is UI, not saved state.
        // Replacing it with the saved rows is what keeps the count stable across
        // reloads — appending would leave the placeholder in place and add the saved
        // rows on top of it, so every reopen (or refresh) grew the list by one.
        if (extras.length) {
            var kept = [];
            for (var m = 0; m < ws.lines.length; m += 1) {
                if (!at(ws.lines, m).editableTitle)
                    kept.push(at(ws.lines, m));
            }
            for (var k = 0; k < extras.length && k < 100; k += 1) {
                var extra = makeExtraLine(ws);
                applyLineFields(ws, extra, at(extras, k));
                kept.push(extra);
            }
            ws.lines = kept;
        }
        var savedPlans = Array.isArray(saved.plans) ? saved.plans : [];
        for (var p = 0; p < savedPlans.length && ws.plans.length < 50; p += 1) {
            var item = at(savedPlans, p);
            if (!item || typeof item !== 'object')
                continue;
            var plan = makePlan(ws);
            var savedId = str(item.id, 60);
            if (/^plan-[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/.test(savedId))
                plan.id = savedId;
            plan.goal = str(item.goal, 1000);
            plan.owner = str(item.owner, 120);
            plan.deadline = str(item.deadline, 20);
            if (plan.goal === '' && plan.owner === '' && plan.deadline === '')
                continue;
            ws.plans.push(plan);
        }
    }
    function loadDraft() {
        if (!storageOk || storageKey === '')
            return false;
        var raw = null;
        try {
            raw = win.localStorage.getItem(storageKey);
        }
        catch (error) {
            return false;
        }
        if (!raw)
            return false;
        var saved;
        try {
            saved = JSON.parse(raw);
        }
        catch (error) {
            return false;
        }
        if (!saved || saved.v !== 1 || txt(saved.formId) !== formId || txt(saved.intent) !== intent)
            return false;
        if (JSON.stringify(Array.isArray(saved.bases) ? saved.bases : []) !== JSON.stringify(bases))
            return false;
        var workspaces = Array.isArray(saved.workspaces) ? saved.workspaces : [];
        if (workspaces.length !== state.workspaces.length)
            return false;
        for (var i = 0; i < workspaces.length; i += 1) {
            restoreWorkspace(at(state.workspaces, i), at(workspaces, i));
        }
        var active = Number(saved.active);
        if (Number.isInteger(active) && active >= 0 && active < state.workspaces.length)
            state.active = active;
        return true;
    }
    /** Apply the snapshot embedded in a saved form file (no localStorage needed). */
    function loadSavedDraft(saved) {
        if (!saved || saved.v !== 1)
            return false;
        var workspaces = Array.isArray(saved.workspaces) ? saved.workspaces : [];
        if (workspaces.length !== state.workspaces.length)
            return false;
        for (var i = 0; i < workspaces.length; i += 1) {
            restoreWorkspace(at(state.workspaces, i), at(workspaces, i));
        }
        var active = Number(saved.active);
        if (Number.isInteger(active) && active >= 0 && active < state.workspaces.length)
            state.active = active;
        return true;
    }
    function resetDraft() {
        var confirmed = true;
        if (typeof win.confirm === 'function') {
            try {
                confirmed = win.confirm('清除已经填写的草稿，重新开始？');
            }
            catch (error) {
                confirmed = true;
            }
        }
        if (!confirmed)
            return;
        if (storageOk && storageKey !== '') {
            try {
                win.localStorage.removeItem(storageKey);
            }
            catch (error) { }
        }
        state.workspaces = makeWorkspaces();
        state.active = 0;
        var kept = [];
        for (var i = 0; i < notices.length; i += 1) {
            if (at(notices, i).id !== 'restored')
                kept.push(at(notices, i));
        }
        notices = kept;
        renderPage();
        toast('已清除草稿，页面恢复为初始状态。');
    }
    // -------------------------------------------------------------------------
    // Notices / toast / modal
    // -------------------------------------------------------------------------
    function pushNotice(id, text, warn) {
        for (var i = 0; i < notices.length; i += 1) {
            if (at(notices, i).id === id) {
                at(notices, i).text = text;
                at(notices, i).warn = warn;
                renderNotices();
                return;
            }
        }
        notices.push({ id: id, text: text, warn: warn });
        renderNotices();
    }
    function renderNotices() {
        if (!app)
            return;
        var existing = app.querySelector('#rp-notices');
        if (existing)
            existing.parentNode.removeChild(existing);
        var box = el('div', '');
        box.id = 'rp-notices';
        for (var i = 0; i < notices.length; i += 1) {
            var notice = at(notices, i);
            var card = el('div', 'rp-notice' + (notice.warn ? ' is-warn' : ''));
            var p = el('p', '');
            addText(p, notice.text);
            card.appendChild(p);
            if (notice.id === 'restored') {
                var reset = el('button', '');
                reset.type = 'button';
                reset.setAttribute('data-act', 'reset-draft');
                setText(reset, '重新填写');
                card.appendChild(reset);
            }
            var dismiss = el('button', '');
            dismiss.type = 'button';
            dismiss.setAttribute('data-act', 'dismiss-notice');
            dismiss.setAttribute('data-id', notice.id);
            setText(dismiss, '知道了');
            card.appendChild(dismiss);
            box.appendChild(card);
            noticesRendered[notice.id] = true;
        }
        var top = app.querySelector('.rp-top');
        app.insertBefore(box, top ? top.nextSibling : app.firstChild);
    }
    var toastNode = null;
    var toastTimer = null;
    function toast(message) {
        if (!toastNode)
            return;
        setText(toastNode, message);
        toastNode.hidden = false;
        if (toastTimer)
            win.clearTimeout(toastTimer);
        toastTimer = win.setTimeout(function () {
            toastNode.hidden = true;
        }, 3000);
    }
    var modalNode = null;
    var modalList = null;
    var modalConfirm = null;
    var modalCancel = null;
    var pendingConfirm = null;
    var lastFocus = null;
    /** Build the toast and the one modal both flows share. */
    function ensureChrome() {
        toastNode = el('div', 'rp-toast');
        toastNode.hidden = true;
        toastNode.setAttribute('role', 'status');
        toastNode.setAttribute('aria-live', 'polite');
        var iconSpan = svgIcon('check', 14);
        toastNode.appendChild(iconSpan);
        var toastText = el('span', '');
        toastText.id = 'rp-toast-text';
        toastNode.appendChild(toastText);
        doc.body.appendChild(toastNode);
        modalNode = el('div', 'rp-overlay');
        var card = el('div', 'rp-modalcard');
        card.setAttribute('role', 'dialog');
        card.setAttribute('aria-modal', 'true');
        card.setAttribute('aria-labelledby', 'rp-modal-title');
        var title = el('h2', '');
        title.id = 'rp-modal-title';
        card.appendChild(title);
        var sub = el('p', 'rp-msub');
        sub.id = 'rp-modal-sub';
        card.appendChild(sub);
        modalList = el('div', '');
        modalList.id = 'rp-modal-body';
        card.appendChild(modalList);
        var actions = el('div', 'rp-modalactions');
        modalCancel = el('button', 'rp-btn is-plain');
        modalCancel.type = 'button';
        setText(modalCancel, '继续填写');
        modalConfirm = el('button', 'rp-btn is-dark');
        modalConfirm.type = 'button';
        setText(modalConfirm, '确认保存');
        actions.appendChild(modalCancel);
        actions.appendChild(modalConfirm);
        card.appendChild(actions);
        modalNode.appendChild(card);
        doc.body.appendChild(modalNode);
        modalCancel.addEventListener('click', function () {
            closeModal();
        });
        modalConfirm.addEventListener('click', function () {
            var run = pendingConfirm ? pendingConfirm.run : null;
            var skipped = pendingConfirm ? pendingConfirm.skipped : [];
            closeModal();
            if (typeof run === 'function')
                run(skipped);
        });
        modalNode.addEventListener('click', function (event) {
            if (event.target === modalNode)
                closeModal();
        });
    }
    /**
     * Show the modal in one of its two modes.
     *
     * `preview` lists what a save would write, so the colleague can check before
     * committing. `confirm-skip` is the batch case: some selected project was never
     * touched and would be left out of the download.
     */
    function openModal(mode, body, skipped, run) {
        if (!modalNode)
            return;
        var title = doc.getElementById('rp-modal-title');
        var sub = doc.getElementById('rp-modal-sub');
        clearNode(modalList);
        if (mode === 'preview') {
            setText(title, '保存后写进文件的内容');
            setText(sub, '这份快照会嵌进同一个 HTML 文件，不写入台账。DSH 校验后才会准备待审差异。');
            setText(modalCancel, '继续填写');
            setText(modalConfirm, '确认保存');
            modalList.appendChild(body);
        }
        else {
            setText(title, '还有项目没有填写');
            setText(sub, '下面这些项目本次没有任何填写，不会包含在保存的文件里。');
            setText(modalCancel, '返回填写');
            setText(modalConfirm, '跳过这些项目，继续');
            var list = el('ul', '');
            for (var i = 0; i < skipped.length; i += 1) {
                var item = el('li', '');
                var k = el('span', 'rp-k');
                setText(k, at(skipped, i).input.pocId);
                var v = el('span', 'rp-v');
                setText(v, at(skipped, i).input.name || '未命名项目');
                item.appendChild(k);
                item.appendChild(v);
                list.appendChild(item);
            }
            modalList.appendChild(list);
        }
        pendingConfirm = { skipped: skipped, run: run };
        lastFocus = doc.activeElement;
        modalNode.className = 'rp-overlay is-on';
    }
    function closeModal() {
        if (!modalNode)
            return;
        modalNode.className = 'rp-overlay';
        pendingConfirm = null;
        if (lastFocus && typeof lastFocus.focus === 'function')
            lastFocus.focus();
    }
    // -------------------------------------------------------------------------
    // Blank / presence helpers
    // -------------------------------------------------------------------------
    function evidenceHasContent(ev) {
        return trim(ev.title) !== '' || trim(ev.link) !== '' || trim(ev.type) !== '';
    }
    function lineHasContent(line) {
        if (line.editableTitle && trim(line.title) !== '')
            return true;
        if (trim(line.status) !== '' || trim(line.actual) !== '')
            return true;
        if (trim(line.customerSynced) !== '' || trim(line.customerFeedback) !== '')
            return true;
        if (line.scenarioIds.length || line.criteriaIds.length)
            return true;
        if (trim(line.completion) !== '')
            return true;
        for (var i = 0; i < line.evidence.length; i += 1) {
            if (evidenceHasContent(at(line.evidence, i)))
                return true;
        }
        return false;
    }
    function planHasContent(plan) {
        return trim(plan.goal) !== '' || trim(plan.owner) !== '' || trim(plan.deadline) !== '';
    }
    function stageNotesPresent(ws) {
        for (var i = 0; i < STAGES.length; i += 1) {
            if (trim(ws.stageNotes[at(STAGES, i)]) !== '')
                return true;
        }
        return false;
    }
    function touched(ws) {
        if (ws.isNew)
            return true;
        if (ws.noProgress)
            return true;
        for (var i = 0; i < ws.lines.length; i += 1) {
            if (lineHasContent(at(ws.lines, i)))
                return true;
        }
        if (ws.plansChoice !== '')
            return true;
        for (var j = 0; j < ws.plans.length; j += 1) {
            if (planHasContent(at(ws.plans, j)))
                return true;
        }
        if (stageNotesPresent(ws))
            return true;
        if (trim(ws.roundType) !== '' || trim(ws.roundChange) !== '')
            return true;
        return false;
    }
    function newRoundPresent(ws) {
        for (var i = 0; i < ws.lines.length; i += 1) {
            if (lineHasContent(at(ws.lines, i)))
                return true;
        }
        if (ws.plansChoice === 'has')
            return true;
        if (trim(ws.roundType) !== '' || trim(ws.roundChange) !== '')
            return true;
        return false;
    }
    function progressRoundPresent(ws) {
        if (ws.noProgress)
            return true;
        for (var i = 0; i < ws.lines.length; i += 1) {
            if (lineHasContent(at(ws.lines, i)))
                return true;
        }
        if (ws.plansChoice === 'has') {
            for (var j = 0; j < ws.plans.length; j += 1) {
                if (planHasContent(at(ws.plans, j)))
                    return true;
            }
        }
        if (trim(ws.roundType) !== '' || trim(ws.roundChange) !== '')
            return true;
        return false;
    }
    // -------------------------------------------------------------------------
    // Rendering helpers
    // -------------------------------------------------------------------------
    function registerRef(path, node) {
        fieldRefs[path] = node;
    }
    function mkInput(value, placeholder, maxLength) {
        var input = el('input', 'rp-input');
        input.type = 'text';
        input.value = value;
        if (placeholder)
            input.placeholder = placeholder;
        if (maxLength > 0)
            input.maxLength = maxLength;
        input.autocomplete = 'off';
        return input;
    }
    function mkArea(value, placeholder, rows) {
        var area = el('textarea', 'rp-area');
        area.rows = rows;
        area.maxLength = 5000;
        area.value = value;
        if (placeholder)
            area.placeholder = placeholder;
        return area;
    }
    function mkDate(value) {
        var input = el('input', 'rp-input');
        input.type = 'date';
        input.value = value;
        return input;
    }
    function mkNumber(value) {
        var input = el('input', 'rp-input');
        input.type = 'number';
        input.setAttribute('inputmode', 'decimal');
        input.setAttribute('min', '0');
        input.setAttribute('step', '0.1');
        input.value = value;
        return input;
    }
    function mkSelect(values, value, emptyLabel) {
        var select = el('select', 'rp-select');
        var blank = el('option', '');
        blank.value = '';
        setText(blank, emptyLabel);
        select.appendChild(blank);
        for (var i = 0; i < values.length; i += 1) {
            var option = el('option', '');
            option.value = at(values, i);
            setText(option, at(values, i));
            select.appendChild(option);
        }
        select.value = value;
        return select;
    }
    function wrapField(path, labelText, required, control, help) {
        var wrap = el('div', 'rp-f');
        var id = idFor(path);
        var label = el('label', 'rp-label');
        label.setAttribute('for', id);
        label.id = id + '-label';
        addText(label, labelText);
        if (required) {
            var req = el('span', 'rp-req');
            setText(req, '*');
            label.appendChild(req);
        }
        control.id = id;
        control.setAttribute('aria-describedby', id + '-err');
        wrap.appendChild(label);
        if (help) {
            var hint = el('p', 'rp-help');
            addText(hint, help);
            wrap.appendChild(hint);
        }
        wrap.appendChild(control);
        var err = el('p', 'rp-err');
        err.id = id + '-err';
        wrap.appendChild(err);
        registerRef(path, wrap);
        return wrap;
    }
    function wrapGroup(path, labelText, required, group, help) {
        var wrap = el('div', 'rp-f');
        var id = idFor(path);
        var label = el('span', 'rp-sr');
        label.id = id + '-label';
        addText(label, labelText);
        if (required)
            label.setAttribute('data-required', 'true');
        group.setAttribute('aria-labelledby', id + '-label');
        group.setAttribute('aria-describedby', id + '-err');
        wrap.appendChild(label);
        if (help) {
            var hint = el('p', 'rp-help');
            addText(hint, help);
            wrap.appendChild(hint);
        }
        wrap.appendChild(group);
        var err = el('p', 'rp-err');
        err.id = id + '-err';
        wrap.appendChild(err);
        registerRef(path, wrap);
        return wrap;
    }
    // -------------------------------------------------------------------------
    // Small DOM builders shared by both screens
    // -------------------------------------------------------------------------
    function svgIcon(name, size) {
        var paths = {
            pen: 'M12 20h9|M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z',
            arrow: 'M5 12h14|m12 5 7 7-7 7',
            chevron: 'm6 9 6 6 6-6',
            chevronUp: 'm18 15-6-6-6 6',
            file: 'M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z|M14 2v6h6',
            x: 'M18 6 6 18|m6 6 12 12',
            plus: 'M12 5v14|M5 12h14',
            check: 'M20 6 9 17l-5-5',
            square: 'M3 3h18v18H3z',
            chat: 'M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z',
            list: 'm3 6 2 2 4-4|m3 14 2 2 4-4|M13 8h8|M13 16h8',
            info: 'M12 12v5|M12 7h.01',
            warn: 'M12 8v4|M12 16h.01',
            minus: 'M5 12h14',
            circle: 'M12 12m-10 0a10 10 0 1 0 20 0a10 10 0 1 0 -20 0',
            target: 'M12 12m-10 0a10 10 0 1 0 20 0a10 10 0 1 0 -20 0|M12 12m-3 0a3 3 0 1 0 6 0a3 3 0 1 0 -6 0',
            shield: 'M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z',
        };
        var parts = txt(at(paths, name)).split('|');
        var markup = '';
        for (var i = 0; i < parts.length; i += 1) {
            var d = at(parts, i);
            if (d === '')
                continue;
            if (d.indexOf('m-') === 0)
                markup += '<circle cx="12" cy="12" r="10"/>';
            else if (d.indexOf('M3 3h18v18H3z') === 0)
                markup += '<rect x="3" y="3" width="18" height="18" rx="2"/>';
            else
                markup += '<path d="' + d + '"/>';
        }
        var node = el('span', '');
        node.innerHTML = '<svg width="' + size + '" height="' + size + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' + markup + '</svg>';
        return node.firstChild;
    }
    function mono(text) {
        var node = el('span', '');
        setText(node, text);
        node.style.fontFamily = 'var(--mono)';
        return node;
    }
    /** One labelled field: label row, control box, inline error slot. */
    function fieldWrap(path, label, required, control, hint, boxClass) {
        var wrap = el('div', 'rp-f');
        var lab = el('label', 'rp-label');
        setText(lab, label);
        if (required) {
            var req = el('span', 'rp-req');
            setText(req, '*');
            lab.appendChild(req);
        }
        if (hint !== '') {
            var h = el('span', 'rp-hint');
            setText(h, hint);
            lab.appendChild(h);
        }
        var box = el('div', 'rp-box' + (boxClass === '' ? '' : ' ' + boxClass));
        box.appendChild(control);
        var err = el('span', 'rp-err');
        lab.setAttribute('for', '');
        wrap.appendChild(lab);
        wrap.appendChild(box);
        wrap.appendChild(err);
        registerRef(path, wrap);
        return wrap;
    }
    /**
     * A section head: numbered badge, title, one-line lead, right-hand note.
     *
     * `noteKind` picks the note's treatment. `pill` is for a count the reader
     * scans ("3 项 · 已完成 1"); `note` is for an instruction ("三项都必填").
     */
    function sectionShell(num, title, sub, note, noteKind = 'note') {
        var head = el('div', 'rp-sechead');
        var left = el('div', 'rp-secl');
        // An empty `num` means this block is a continuation of the section above it,
        // so it gets no badge at all — an empty circle reads as a broken number.
        if (num !== '') {
            var badge = el('span', 'rp-secnum');
            setText(badge, num);
            left.appendChild(badge);
        }
        var titles = el('div', '');
        var t = el('div', 'rp-sectitle');
        setText(t, title);
        titles.appendChild(t);
        if (sub !== '') {
            var s = el('div', 'rp-secsub');
            setText(s, sub);
            titles.appendChild(s);
        }
        left.appendChild(titles);
        head.appendChild(left);
        if (note !== '') {
            var n = el('span', noteKind === 'pill' ? 'rp-pill' : 'rp-secnote');
            setText(n, note);
            if (noteKind === 'pill')
                n.setAttribute('role', 'status');
            head.appendChild(n);
        }
        return head;
    }
    /** A worksheet section; everything after the first sits under a hairline. */
    function worksheetSection(rule) {
        var sec = el('section', rule ? 'rp-section-rule' : '');
        return sec;
    }
    function sectionNote(sec, text) {
        var p = el('p', 'rp-secsub');
        p.style.padding = '0 0 10px 35px';
        setText(p, text);
        sec.appendChild(p);
    }
    // -------------------------------------------------------------------------
    // Screen 1: the worksheet
    // -------------------------------------------------------------------------
    function renderNoticesBox() {
        var box = el('div', '');
        box.id = 'rp-notices';
        for (var i = 0; i < notices.length; i += 1) {
            var notice = at(notices, i);
            var card = el('div', 'rp-notice' + (notice.warn ? ' is-warn' : ''));
            var p = el('p', '');
            addText(p, notice.text);
            card.appendChild(p);
            if (notice.id === 'restored') {
                var reset = el('button', '');
                reset.type = 'button';
                reset.setAttribute('data-act', 'reset-draft');
                setText(reset, '重新填写');
                card.appendChild(reset);
            }
            var dismiss = el('button', '');
            dismiss.type = 'button';
            dismiss.setAttribute('data-act', 'dismiss-notice');
            dismiss.setAttribute('data-id', notice.id);
            setText(dismiss, '知道了');
            card.appendChild(dismiss);
            box.appendChild(card);
            noticesRendered[notice.id] = true;
        }
        return box;
    }
    /** The dark bar with the project id, the save state and the two screen tabs. */
    function renderTopBar(ws) {
        var bar = el('header', 'rp-top');
        var left = el('div', 'rp-top-l');
        left.appendChild(el('i', 'rp-dot'));
        var idNode = el('span', 'rp-id');
        setText(idNode, ws.isNew ? '新建项目' : ws.input.pocId);
        left.appendChild(idNode);
        left.appendChild(el('span', 'rp-vsep'));
        var act = el('span', 'rp-act');
        setText(act, state.screen === 1 ? (ws.isNew ? '登记立项' : '记录进展') : '项目档案');
        left.appendChild(act);
        bar.appendChild(left);
        var right = el('div', 'rp-top-r');
        var save = el('span', 'rp-savestate');
        save.id = 'rp-savestate';
        setText(save, storageOk ? '草稿已存本机' : '草稿不会自动保存');
        right.appendChild(save);
        var tabs = el('div', 'rp-tabs');
        tabs.setAttribute('role', 'tablist');
        tabs.setAttribute('aria-label', '切换页面');
        var names = ['1 填写', '2 项目档案'];
        for (var i = 0; i < 2; i += 1) {
            var tab = el('button', 'rp-tab');
            tab.type = 'button';
            tab.setAttribute('role', 'tab');
            tab.setAttribute('data-act', 'screen');
            tab.setAttribute('data-n', String(i + 1));
            tab.setAttribute('aria-selected', state.screen === i + 1 ? 'true' : 'false');
            setText(tab, at(names, i));
            // A new-project form has no ledger record to describe, so the dossier tab
            // is disabled rather than opening an empty page.
            if (i === 1 && dossier === null)
                tab.disabled = true;
            tabs.appendChild(tab);
        }
        right.appendChild(tabs);
        bar.appendChild(right);
        return bar;
    }
    function eyebrowLine(tagText, when, pages) {
        var row = el('div', 'rp-eyebrow');
        var left = el('div', 'rp-eyebrow-l');
        var tag = el('span', 'rp-tagline');
        setText(tag, tagText);
        left.appendChild(tag);
        left.appendChild(el('i', 'rp-rule'));
        var whenNode = el('span', 'rp-when');
        setText(whenNode, when);
        left.appendChild(whenNode);
        row.appendChild(left);
        var p = el('span', 'rp-pages');
        setText(p, pages);
        row.appendChild(p);
        return row;
    }
    function factRow(label, value) {
        var cell = el('div', 'rp-fact');
        var dt = el('dt', '');
        setText(dt, label);
        var dd = el('dd', value === '' ? 'is-empty' : '');
        setText(dd, value === '' ? '—' : value);
        cell.appendChild(dt);
        cell.appendChild(dd);
        return cell;
    }
    /** Screen 1 head: who the project is, plus the plain-language ground rules. */
    function renderWorksheetHead(ws) {
        var head = el('div', '');
        var rounds = ws.isNew ? 1 : (Number.isFinite(ws.input.roundCount) ? ws.input.roundCount : 0) + 1;
        var when = exportedAt === '' ? '' : '数据截至 ' + exportedAt;
        head.appendChild(eyebrowLine(ws.isNew ? '立项登记' : '第 ' + rounds + ' 次进展', when, '01 / 02'));
        var h1 = el('h1', 'rp-h1');
        setText(h1, ws.isNew ? '登记一个 POC 项目' : (ws.input.name || ws.input.pocId));
        head.appendChild(h1);
        var sub = el('div', 'rp-subline');
        if (!ws.isNew) {
            var input = ws.input;
            var chip = el('span', 'rp-chip-stage');
            chip.appendChild(el('i', ''));
            var b = el('b', '');
            setText(b, input.stage || '阶段未填');
            chip.appendChild(b);
            sub.appendChild(chip);
            if (dossier && dossier.daysInStage !== null) {
                var days = el('span', 'rp-muted');
                setText(days, '已在本阶段 ' + dossier.daysInStage + ' 天');
                sub.appendChild(days);
            }
            sub.appendChild(el('i', 'rp-vsep2'));
            var st = el('span', 'rp-st');
            setText(st, input.status || '状态未填');
            sub.appendChild(st);
        }
        else {
            var tip = el('span', 'rp-muted');
            setText(tip, '带 * 的为立项必填；其余由台账维护');
            sub.appendChild(tip);
        }
        head.appendChild(sub);
        // A new form gets no summary strip: it would restate the fields sitting a few
        // centimetres below it, and it could only ever update on a re-render.
        if (ws.isNew)
            return head;
        var facts = el('dl', 'rp-facts');
        if (dossier) {
            var where = [dossier.company, dossier.department].filter(function (part) { return part !== ''; }).join(' · ');
            facts.appendChild(factRow('客户', where));
            facts.appendChild(factRow('项目负责人', dossier.owner));
            facts.appendChild(factRow('客户技术责任人', dossier.techOwner));
            facts.appendChild(factRow('合同金额', dossier.amountWan === '' ? '' : dossier.amountWan + ' 万元'));
            facts.appendChild(factRow('项目类型', dossier.pocType));
        }
        else {
            var input2 = ws.input;
            facts.appendChild(factRow('客户', input2.company));
            facts.appendChild(factRow('项目负责人', input2.owner));
        }
        head.appendChild(facts);
        head.appendChild(el('div', 'rp-hairline'));
        var guide = el('div', 'rp-guide');
        guide.appendChild(svgIcon('pen', 14));
        var gp = el('p', '');
        setText(gp, ws.isNew
            ? '这一页只填立项信息。填完保存，把文件发回即可。'
            : '这一页只填本轮进展。项目的完整背景在第二页，随时可翻回去看。');
        guide.appendChild(gp);
        if (dossier !== null) {
            var link = el('a', '');
            link.setAttribute('data-act', 'screen');
            link.setAttribute('data-n', '2');
            setText(link, '查看项目档案');
            link.appendChild(svgIcon('arrow', 13));
            guide.appendChild(link);
        }
        head.appendChild(guide);
        return head;
    }
    /** The segmented five-way status control. */
    function renderStatusField(ws, line) {
        var seg = el('div', 'rp-seg');
        seg.setAttribute('role', 'group');
        seg.setAttribute('aria-label', '完成情况');
        seg.setAttribute('data-line', line.key);
        for (var i = 0; i < enums.status.length; i += 1) {
            var value = at(enums.status, i);
            var button = el('button', '');
            button.type = 'button';
            button.setAttribute('data-role', 'line-status');
            button.setAttribute('data-value', value);
            button.setAttribute('data-line', line.key);
            button.setAttribute('aria-pressed', line.status === value ? 'true' : 'false');
            setText(button, value);
            seg.appendChild(button);
        }
        return seg;
    }
    function renderEvidenceRow(ws, line, ev) {
        var row = el('div', 'rp-evrow');
        row.setAttribute('data-ev', ev.key);
        row.appendChild(svgIcon('file', 13));
        var title = mkInput(ev.title, '证据名称，如「客户签字版清单」', 500);
        title.setAttribute('data-role', 'ev-title');
        title.setAttribute('data-line', line.key);
        title.setAttribute('data-ev', ev.key);
        row.appendChild(title);
        var type = el('select', 'rp-evtype');
        type.setAttribute('data-role', 'ev-type');
        type.setAttribute('data-line', line.key);
        type.setAttribute('data-ev', ev.key);
        type.setAttribute('aria-label', '证据类型');
        var blank = el('option', '');
        blank.value = '';
        blank.textContent = '类型';
        type.appendChild(blank);
        for (var i = 0; i < enums.evidence.length; i += 1) {
            var option = el('option', '');
            option.value = at(enums.evidence, i);
            option.textContent = at(enums.evidence, i);
            if (ev.type === at(enums.evidence, i))
                option.selected = true;
            type.appendChild(option);
        }
        row.appendChild(type);
        var link = mkInput(ev.link, '链接（选填）', 1000);
        link.style.display = 'none';
        link.setAttribute('data-role', 'ev-link');
        link.setAttribute('data-line', line.key);
        link.setAttribute('data-ev', ev.key);
        row.appendChild(link);
        var del = el('button', 'rp-icobtn');
        del.type = 'button';
        del.setAttribute('data-act', 'ev-del');
        del.setAttribute('data-line', line.key);
        del.setAttribute('data-ev', ev.key);
        del.setAttribute('aria-label', '删除这条证据');
        del.appendChild(svgIcon('x', 12));
        row.appendChild(del);
        return row;
    }
    function renderEvidenceSection(ws, line) {
        var wrap = el('div', 'rp-f');
        var lab = el('div', 'rp-label');
        setText(lab, '证据');
        var hint = el('span', 'rp-hint');
        setText(hint, '每条单独记，不借用别项');
        lab.appendChild(hint);
        wrap.appendChild(lab);
        for (var i = 0; i < line.evidence.length; i += 1) {
            wrap.appendChild(renderEvidenceRow(ws, line, at(line.evidence, i)));
        }
        wrap.appendChild(renderAddEvidence(line.key));
        return wrap;
    }
    function renderAddEvidence(lineKey) {
        var add = el('button', 'rp-addline');
        add.type = 'button';
        add.setAttribute('data-act', 'ev-add');
        add.setAttribute('data-line', lineKey);
        add.appendChild(svgIcon('plus', 12));
        addText(add, '加一条证据');
        return add;
    }
    function renderIdChecks(ws, line) {
        var input = ws.input;
        var wrap = el('div', 'rp-f');
        var lab = el('div', 'rp-label');
        setText(lab, '推进了哪些场景 / 验证了哪些指标');
        wrap.appendChild(lab);
        var chips = el('div', 'rp-chips');
        function addChip(kind, id, selected) {
            var chip = el('button', 'rp-chip');
            chip.type = 'button';
            chip.setAttribute('data-act', 'pick');
            chip.setAttribute('data-kind', kind);
            chip.setAttribute('data-id', id);
            chip.setAttribute('data-line', line.key);
            chip.setAttribute('aria-pressed', selected ? 'true' : 'false');
            chip.setAttribute('title', kind === 'scn' ? '场景 ' + id : '指标 ' + id);
            chip.appendChild(svgIcon(selected ? 'check' : 'square', 11));
            addText(chip, id);
            chips.appendChild(chip);
        }
        for (var s = 0; s < input.scenarios.length; s += 1) {
            var scn = at(input.scenarios, s);
            if (scn.id === '')
                continue;
            addChip('scn', scn.id, line.scenarioIds.indexOf(scn.id) >= 0);
        }
        for (var c = 0; c < input.criteria.length; c += 1) {
            var cri = at(input.criteria, c);
            if (cri.id === '')
                continue;
            addChip('cri', cri.id, line.criteriaIds.indexOf(cri.id) >= 0);
        }
        if (!chips.childNodes.length) {
            var none = el('p', 'rp-hint');
            setText(none, '这个项目的方案里还没有场景或指标，无可勾选。');
            chips.appendChild(none);
        }
        wrap.appendChild(chips);
        return wrap;
    }
    function renderCustomerFields(ws, line) {
        var wrap = el('div', 'rp-f');
        var lab = el('div', 'rp-label');
        setText(lab, '客户反馈');
        var hint = el('span', 'rp-hint');
        setText(hint, '和谁同步、客户说了什么');
        lab.appendChild(hint);
        wrap.appendChild(lab);
        var synced = mkInput(line.customerSynced, '与谁同步', 500);
        synced.setAttribute('data-role', 'customer-synced');
        synced.setAttribute('data-line', line.key);
        var syncedBox = el('div', 'rp-box');
        syncedBox.style.marginBottom = '8px';
        syncedBox.appendChild(synced);
        wrap.appendChild(syncedBox);
        var feedback = mkArea(line.customerFeedback, '客户的原话，别转述成「客户认可」', 2);
        feedback.setAttribute('data-role', 'customer-feedback');
        feedback.setAttribute('data-line', line.key);
        var fbBox = el('div', 'rp-box');
        fbBox.appendChild(feedback);
        wrap.appendChild(fbBox);
        return wrap;
    }
    function renderLineTitleField(ws, line) {
        var title = mkInput(line.title, '例：受邀参加客户年度安全峰会', 500);
        title.setAttribute('data-role', 'line-title');
        title.setAttribute('data-line', line.key);
        return fieldWrap('line:' + line.key + ':title', '做了什么（自拟标题）', true, title, '', '');
    }
    function renderActualField(line, rows) {
        var area = mkArea(line.actual, '写清楚做到哪一步、结果是什么、还差什么…', rows);
        area.setAttribute('data-role', 'line-actual');
        area.setAttribute('data-line', line.key);
        return fieldWrap('line:' + line.key + ':actual', '实际做了什么', true, area, '', '');
    }
    /** The readable head of a plan id: `plan-7f2a` rather than the whole UUID. */
    function shortPlanId(id) {
        var text = trim(id);
        if (text.indexOf('plan-') === 0)
            text = text.slice(5);
        if (text.indexOf('legacy-') === 0)
            return text;
        var cut = text.indexOf('-');
        return 'plan-' + (cut > 0 ? text.slice(0, cut) : text).slice(0, 4);
    }
    /** One work item.
     *
     * Collapsed is the default and is not a dead end: the collapsed row carries a
     * single-line `actual` input, so the common case — three plans, three
     * outcomes — is filled without opening anything. Expanding is for the extras
     * only: evidence, customer feedback, scenario/criteria picks.
     */
    function renderLineCard(ws, line, position, extra) {
        var open = ws.openLines[line.key] === true;
        // An untouched plan-external row is not a work item yet: it is the empty field
        // waiting for one. It gets a label and an input, and nothing that looks like
        // a filled row (no "（未命名）" title, no status control, no chips).
        if (extra && !open && !lineHasContent(line)) {
            var blank = el('div', 'rp-plan');
            blank.setAttribute('data-line', line.key);
            blank.className += ' rp-item';
            var titleField = mkInput(line.title, '例：受邀参加客户年度安全峰会，做了 20 分钟专题分享', 500);
            titleField.setAttribute('data-role', 'line-title');
            titleField.setAttribute('data-line', line.key);
            blank.appendChild(fieldWrap('line:' + line.key + ':title', '做了什么（自拟标题）', false, titleField, '', 'is-quiet'));
            return blank;
        }
        var wrap = el('div', 'rp-plan' + (open ? ' is-open' : ''));
        wrap.setAttribute('data-line', line.key);
        wrap.className += ' rp-item';
        var head = el('div', 'rp-planhead');
        if (line.planId !== '') {
            var idNode = el('span', 'rp-planid');
            // `plan-<uuid>` is 41 characters and would push the goal off the row. The
            // first segment is enough to tell two plans apart on screen, and the title
            // attribute carries the full id for anyone who needs to quote it.
            setText(idNode, shortPlanId(line.planId));
            idNode.setAttribute('title', line.planId);
            head.appendChild(idNode);
        }
        var goal = el('span', 'rp-plangoal');
        setText(goal, line.title === '' ? '（未命名）' : line.title);
        head.appendChild(goal);
        head.appendChild(renderStatusField(ws, line));
        wrap.appendChild(head);
        if (!open) {
            var row = el('div', 'rp-collapsed' + (extra && !lineHasContent(line) ? ' is-blank' : ''));
            // A previous plan already has its title from the ledger, so the row asks for
            // the outcome. A plan-external item has no title yet, so the row asks for
            // that first — the design's "做了什么（自拟标题）".
            var first = null;
            if (extra) {
                first = mkInput(line.title, '例：受邀参加客户年度安全峰会，做了 20 分钟专题分享', 500);
                first.setAttribute('data-role', 'line-title');
            }
            else {
                first = mkInput(line.actual, '填写实际结果…', 5000);
                first.setAttribute('data-role', 'line-actual');
            }
            first.setAttribute('data-line', line.key);
            var box = el('div', 'rp-box is-quiet');
            box.appendChild(first);
            row.appendChild(box);
            var counts = [
                ['evidence', 'file', '证据', line.evidence.length, line.evidence.length > 0],
                ['customer', 'chat', '反馈', 0, trim(line.customerSynced) !== '' || trim(line.customerFeedback) !== ''],
                ['ids', 'list', '场景', 0, line.scenarioIds.length + line.criteriaIds.length > 0],
            ];
            var showChips = !extra || lineHasContent(line);
            for (var i = 0; i < counts.length && showChips; i += 1) {
                var spec = at(counts, i);
                var button = el('button', 'rp-mini');
                button.type = 'button';
                button.setAttribute('data-act', 'open-line');
                button.setAttribute('data-part', at(spec, 0));
                button.setAttribute('data-line', line.key);
                button.setAttribute('data-n', at(spec, 4) ? '1' : '0');
                button.appendChild(svgIcon(at(spec, 1), 11));
                addText(button, at(spec, 2) + (at(spec, 3) > 0 ? ' ' + at(spec, 3) : ''));
                row.appendChild(button);
            }
            wrap.appendChild(row);
            return wrap;
        }
        var body = el('div', 'rp-planbody');
        if (extra)
            body.appendChild(renderLineTitleField(ws, line));
        body.appendChild(renderActualField(line, 2));
        body.appendChild(renderEvidenceSection(ws, line));
        var two = el('div', 'rp-two');
        two.appendChild(renderCustomerFields(ws, line));
        two.appendChild(renderIdChecks(ws, line));
        body.appendChild(two);
        var close = el('button', 'rp-addline');
        close.type = 'button';
        close.setAttribute('data-act', 'close-line');
        close.setAttribute('data-line', line.key);
        close.style.paddingTop = '14px';
        close.style.color = 'var(--ink3)';
        close.appendChild(svgIcon('chevronUp', 12));
        addText(close, '收起这一项');
        body.appendChild(close);
        if (extra) {
            var del = el('button', 'rp-addline');
            del.type = 'button';
            del.setAttribute('data-act', 'line-del');
            del.setAttribute('data-line', line.key);
            del.style.paddingLeft = '14px';
            del.style.color = 'var(--ink3)';
            del.appendChild(svgIcon('x', 12));
            addText(del, '删除这条');
            body.appendChild(del);
        }
        wrap.appendChild(body);
        return wrap;
    }
    /**
     * The "nothing happened this round" option.
     *
     * It is a statement about the whole round, not a chip belonging to one row, so
     * it takes the full width and carries its own type scale. The previous version
     * was an inline mini-button: in a project whose last round set no plans it
     * wrapped onto three lines inside a 174px bordered box, which made the one
     * control the reader most needs the least legible thing on the page.
     */
    function renderNoProgressChoice(ws) {
        var label = el('label', 'rp-noop');
        if (ws.noProgress)
            label.setAttribute('data-n', '1');
        var checkbox = el('input', '');
        checkbox.type = 'checkbox';
        checkbox.setAttribute('data-role', 'no-progress');
        checkbox.checked = ws.noProgress;
        label.appendChild(checkbox);
        var body = el('span', '');
        var title = el('span', 'rp-noop-t');
        setText(title, '本轮无实质进展');
        body.appendChild(title);
        var sub = el('span', 'rp-noop-s');
        setText(sub, '勾选后本轮不用再填进展项，台账里会明确记成「无实质进展」。');
        body.appendChild(sub);
        label.appendChild(body);
        return label;
    }
    function renderProgressSection(ws) {
        var input = ws.input;
        var sec = worksheetSection(false);
        var planned = input.previousPlans.length;
        var done = 0;
        for (var i = 0; i < ws.lines.length; i += 1) {
            if (at(ws.lines, i).status === '已完成')
                done += 1;
        }
        sec.appendChild(sectionShell('1', '上次定的计划，做到什么程度了', '逐项反馈。没做完就写没做完，比写成「推进中」有用。', planned ? planned + ' 项 · 已完成 ' + done : '无计划', 'pill'));
        var general = el('p', 'rp-err rp-err-general');
        general.id = 'rp-round-error';
        sec.appendChild(general);
        registerRef('round:missing', general);
        if (!planned) {
            var note = el('p', 'rp-hint');
            setText(note, '上一轮没有约定计划，所以没有需要逐项对照的承诺。可以登记这轮实际做的事，或勾选下面的「本轮无实质进展」。');
            sec.appendChild(note);
            sec.appendChild(el('div', 'rp-noop-spacer'));
            sec.appendChild(renderNoProgressChoice(ws));
        }
        var list = el('div', '');
        for (var i = 0; i < ws.lines.length; i += 1) {
            var line = at(ws.lines, i);
            // Plan-external rows belong to section 3; rendering them here would show
            // every extra twice.
            if (line.editableTitle)
                continue;
            list.appendChild(renderLineCard(ws, line, i + 1, false));
        }
        sec.appendChild(list);
        var add = el('button', 'rp-addline');
        add.type = 'button';
        add.setAttribute('data-act', 'add-line');
        // The no-plan row is a full-width block, so the link under it needs the same
        // breathing room the design gives it there; under a list of plan cards the
        // tighter spacing still reads as belonging to the last card.
        add.style.paddingTop = planned ? '10px' : '18px';
        add.appendChild(svgIcon('plus', 12));
        addText(add, planned ? '添加一条计划外的进展' : '添加一条进展');
        sec.appendChild(add);
        return sec;
    }
    function renderPlansSection(ws, num = '4') {
        var sec = worksheetSection(true);
        sec.appendChild(sectionShell(num, '下一轮打算做什么', '这里写的，下次就是对照项。', '必选其一'));
        // No error styling on first paint: an unanswered radio group is the normal
        // starting state, not a mistake. `applyIssues` marks it after a save attempt.
        var choice = el('div', 'rp-choice');
        choice.setAttribute('role', 'group');
        choice.setAttribute('aria-label', '下轮计划');
        var options = [
            ['has', '安排下一步计划'],
            ['none', '明确暂无下一步'],
        ];
        for (var i = 0; i < options.length; i += 1) {
            var value = at(at(options, i), 0);
            var button = el('button', '');
            button.type = 'button';
            button.setAttribute('data-role', 'plans-choice');
            button.setAttribute('data-value', value);
            button.setAttribute('aria-pressed', ws.plansChoice === value ? 'true' : 'false');
            button.appendChild(svgIcon(ws.plansChoice === value ? 'target' : 'circle', 13));
            addText(button, at(at(options, i), 1));
            choice.appendChild(button);
        }
        registerRef('plans:choice', choice);
        sec.appendChild(choice);
        var list = el('div', '');
        list.id = 'rp-plans';
        list.hidden = ws.plansChoice !== 'has';
        for (var p = 0; p < ws.plans.length; p += 1) {
            list.appendChild(renderPlanRow(ws, at(ws.plans, p)));
        }
        if (!ws.plans.length && ws.plansChoice === 'has') {
            var empty = el('p', 'rp-hint');
            setText(empty, '还没有计划。点下面的「加一条下轮计划」。');
            list.appendChild(empty);
        }
        sec.appendChild(list);
        var noneNote = el('p', 'rp-hint');
        noneNote.id = 'rp-plans-none';
        noneNote.hidden = ws.plansChoice !== 'none';
        noneNote.style.paddingBottom = '12px';
        setText(noneNote, '已明确暂无下一步。下次不会拿计划对账。');
        sec.appendChild(noneNote);
        var addPlan = el('button', 'rp-addline');
        addPlan.type = 'button';
        addPlan.setAttribute('data-act', 'add-plan');
        addPlan.hidden = ws.plansChoice !== 'has';
        addPlan.appendChild(svgIcon('plus', 12));
        addText(addPlan, '再加一条下轮计划');
        sec.appendChild(addPlan);
        return sec;
    }
    function renderPlanRow(ws, plan) {
        var row = el('div', 'rp-prow');
        row.setAttribute('data-plan', plan.key);
        var goal = mkInput(plan.goal, '下一轮要达成什么', 500);
        goal.setAttribute('data-role', 'plan-goal');
        goal.setAttribute('data-plan', plan.key);
        var goalField = fieldWrap('plan:' + plan.key + ':goal', '要做什么', true, goal, '', 'is-quiet');
        goalField.className += ' rp-grow';
        row.appendChild(goalField);
        var owner = mkInput(plan.owner, '负责人', 120);
        owner.setAttribute('data-role', 'plan-owner');
        owner.setAttribute('data-plan', plan.key);
        var ownerField = fieldWrap('plan:' + plan.key + ':owner', '负责人', true, owner, '', 'is-quiet');
        ownerField.className += ' rp-w180';
        row.appendChild(ownerField);
        var deadline = mkDate(plan.deadline);
        deadline.setAttribute('data-role', 'plan-deadline');
        deadline.setAttribute('data-plan', plan.key);
        var deadlineField = fieldWrap('plan:' + plan.key + ':deadline', '截止日期', true, deadline, '', 'is-quiet');
        deadlineField.className += ' rp-w160';
        row.appendChild(deadlineField);
        if (ws.plans.length > 1) {
            var del = el('button', 'rp-delbtn');
            del.type = 'button';
            del.setAttribute('data-act', 'plan-remove');
            del.setAttribute('data-plan', plan.key);
            del.setAttribute('aria-label', '删除这条计划');
            del.appendChild(svgIcon('x', 13));
            row.appendChild(del);
        }
        return row;
    }
    /** The round's own metadata: date, type, what changed. */
    function renderRoundStrip(ws, num = '2') {
        var sec = worksheetSection(true);
        sec.appendChild(sectionShell(num, '这一轮本身', '日期、类型、以及和上一轮相比什么变了', '三项都必填'));
        var grid = el('div', 'rp-three');
        var date = mkDate(ws.roundDate);
        date.setAttribute('data-role', 'round');
        date.setAttribute('data-field', 'date');
        grid.appendChild(fieldWrap('round:date', '本轮日期', true, date, '', 'is-quiet'));
        var type = mkSelect(enums.type, ws.roundType, '— 未选 —');
        type.setAttribute('data-role', 'round');
        type.setAttribute('data-field', 'type');
        grid.appendChild(fieldWrap('round:type', '类型', true, type, '', 'is-quiet'));
        var change = mkSelect(enums.change, ws.noProgress ? '无实质进展' : ws.roundChange, '— 未选 —');
        change.setAttribute('data-role', 'round');
        change.setAttribute('data-field', 'change');
        if (ws.noProgress)
            change.disabled = true;
        grid.appendChild(fieldWrap('round:change', '这一次什么变了', true, change, '', 'is-quiet'));
        sec.appendChild(grid);
        return sec;
    }
    function renderExtraSection(ws) {
        var sec = worksheetSection(true);
        sec.appendChild(sectionShell('3', '计划之外还做了什么', '临时插入的事也算进展，别让它只活在聊天记录里。', '没有就留空'));
        var list = el('div', '');
        list.id = 'rp-extras';
        for (var i = 0; i < ws.lines.length; i += 1) {
            var line = at(ws.lines, i);
            if (!line.editableTitle)
                continue;
            list.appendChild(renderLineCard(ws, line, i + 1, true));
        }
        sec.appendChild(list);
        // The plan_id note only matters once there is something to explain; above an
        // empty section it would be a second line of small print next to the first.
        if (list.childNodes.length) {
            var note = el('div', 'rp-bullets');
            var item = el('div', 'rp-bullet');
            item.appendChild(svgIcon('info', 12));
            var text = el('span', '');
            setText(text, '计划外条目没有 plan_id，导入时不与任何上轮承诺对账。');
            item.appendChild(text);
            note.appendChild(item);
            sec.appendChild(note);
        }
        if (!list.childNodes.length) {
            var emptyNote = el('p', 'rp-hint');
            emptyNote.style.padding = '2px 0 6px';
            setText(emptyNote, '这一轮没有计划之外的事，留空即可。');
            sec.appendChild(emptyNote);
        }
        var add = el('button', 'rp-addline');
        add.type = 'button';
        add.setAttribute('data-act', 'add-line');
        add.style.paddingTop = '14px';
        add.appendChild(svgIcon('plus', 12));
        addText(add, '再加一条计划外进展');
        sec.appendChild(add);
        return sec;
    }
    /**
     * The optional other-stage facts.
     *
     * Four stage tabs, each with its own text, held separately so switching tabs
     * never moves one stage's words into another's. The panel spells out that this
     * text does not change the stage and does not write a Gate verdict, because the
     * colleague is otherwise being asked for material that gets reviewed.
     */
    function renderStageNotes(ws) {
        var acc = el('div', 'rp-acc' + (ws.stageOpen ? '' : ' is-closed'));
        acc.setAttribute('data-open', ws.stageOpen ? '1' : '0');
        acc.id = 'rp-stage-acc';
        var head = el('button', 'rp-acchead');
        head.type = 'button';
        head.setAttribute('data-act', 'stage-toggle');
        head.setAttribute('aria-expanded', ws.stageOpen ? 'true' : 'false');
        var left = el('span', 'rp-accl');
        left.appendChild(svgIcon('chevron', 15));
        // The title and its one-line explanation stack: inline they run together
        // into one unreadable sentence.
        var titles = el('span', '');
        titles.style.display = 'flex';
        titles.style.flexDirection = 'column';
        titles.style.minWidth = '0';
        var t = el('span', 'rp-acctitle');
        setText(t, '其他阶段的补充事实');
        titles.appendChild(t);
        var s = el('span', 'rp-accsub');
        setText(s, '只记录事实，作为待审补充；不改变项目阶段，也不写 Gate 判定');
        titles.appendChild(s);
        left.appendChild(titles);
        head.appendChild(left);
        var opt = el('span', 'rp-accopt');
        setText(opt, '选填');
        head.appendChild(opt);
        acc.appendChild(head);
        var body = el('div', 'rp-accbody');
        var tabs = el('div', 'rp-stagetabs');
        tabs.setAttribute('role', 'tablist');
        for (var i = 0; i < STAGES.length; i += 1) {
            var stage = at(STAGES, i);
            var tab = el('button', '');
            tab.type = 'button';
            tab.setAttribute('role', 'tab');
            tab.setAttribute('data-act', 'stage-tab');
            tab.setAttribute('data-stage', stage);
            tab.setAttribute('aria-selected', ws.stageTab === stage ? 'true' : 'false');
            var code = el('span', 'rp-code');
            setText(code, stage);
            tab.appendChild(code);
            addText(tab, ' ' + at(STAGE_LABELS, stage).replace(stage + ' · ', ''));
            var hasFacts = trim(ws.stageNotes[stage]) !== '';
            if (hasFacts)
                tab.appendChild(el('i', 'rp-pip'));
            tabs.appendChild(tab);
        }
        body.appendChild(tabs);
        var panel = el('div', 'rp-panel');
        var top = el('div', 'rp-panelhead');
        var l = el('div', 'rp-l');
        var code2 = el('span', 'rp-stagecode');
        setText(code2, at(STAGE_LABELS, ws.stageTab));
        l.appendChild(code2);
        var note = el('span', 'rp-note');
        setText(note, '补的是事实，不是评价');
        l.appendChild(note);
        top.appendChild(l);
        var count = el('span', 'rp-count');
        count.id = 'rp-stage-count';
        setText(count, ws.stageNotes[ws.stageTab].length + ' / 2000 字');
        top.appendChild(count);
        panel.appendChild(top);
        var area = mkArea(ws.stageNotes[ws.stageTab], stagePlaceholder(ws.stageTab), 3);
        area.setAttribute('data-role', 'stage');
        area.setAttribute('data-stage', ws.stageTab);
        area.setAttribute('maxlength', '2000');
        area.setAttribute('aria-label', at(STAGE_LABELS, ws.stageTab) + '的补充事实');
        var box = el('div', 'rp-box');
        box.appendChild(area);
        panel.appendChild(box);
        var bullets = el('div', 'rp-bullets');
        var lines = [
            '不会改变项目阶段——阶段推进走 Gate 评审',
            '不会写入 Gate 判定，只作为待审补充材料',
            '留空表示这一阶段没有要补的事实',
        ];
        for (var b = 0; b < lines.length; b += 1) {
            var row = el('div', 'rp-bullet');
            row.appendChild(svgIcon('minus', 11));
            var span = el('span', '');
            setText(span, at(lines, b));
            row.appendChild(span);
            bullets.appendChild(row);
        }
        panel.appendChild(bullets);
        body.appendChild(panel);
        acc.appendChild(body);
        return acc;
    }
    function stagePlaceholder(stage) {
        if (stage === 'G0')
            return '客户痛点、决策链、预算、竞争等事实。写清楚是谁说的、什么时候说的——评审时要能追溯到来源。';
        if (stage === 'G1')
            return '方案范围、指标口径、验证场景、风险等事实。';
        if (stage === 'G2')
            return '验证环境、前置条件、准备情况等事实。';
        return '客户结论、后续动作、里程碑等事实。';
    }
    /** The new-project worksheet: identity + Gate 0, no round required. */
    function renderNewProject(ws) {
        var wrap = el('div', '');
        var identity = worksheetSection(false);
        identity.appendChild(sectionShell('1', '项目身份', '谁、哪家、谁负责。阶段和状态由台账维护。', '带 * 必填'));
        var grid = el('div', 'rp-two');
        var col1 = el('div', 'rp-f');
        var col2 = el('div', 'rp-f');
        function addInput(field, label, placeholder, required, value, max, target) {
            var control = mkInput(value, placeholder, max);
            control.setAttribute('data-role', 'identity');
            control.setAttribute('data-field', field);
            target.appendChild(fieldWrap('identity:' + field, label, required, control, '', ''));
        }
        addInput('pocId', '项目编号', '如 POC-2026-007', true, ws.identity.pocId, 64, col1);
        addInput('name', '项目名称', '项目名称', true, ws.identity.name, 500, col1);
        addInput('owner', '负责人（我方）', '我方负责人', true, ws.identity.owner, 120, col1);
        addInput('company', '客户公司', '客户公司', true, ws.identity.company, 200, col2);
        // `tech_owner` is one of the five G0 prerequisites even though it lives in
        // the identity block of the schema, so it carries the gate0 role: that is
        // what the G0 validation and its error path expect.
        var techOwner = mkInput(ws.identity.techOwner, '客户侧能推动技术验证的人', 120);
        techOwner.setAttribute('data-role', 'gate0');
        techOwner.setAttribute('data-field', 'techOwner');
        col2.appendChild(fieldWrap('gate0:techOwner', '客户技术责任人', true, techOwner, 'G0 五项之一', ''));
        var amount = mkNumber(ws.identity.amountWan);
        amount.setAttribute('data-role', 'identity');
        amount.setAttribute('data-field', 'amountWan');
        amount.placeholder = '只填数字，如 120';
        col2.appendChild(fieldWrap('identity:amountWan', '预计金额（万元）', false, amount, '', ''));
        grid.appendChild(col1);
        grid.appendChild(col2);
        identity.appendChild(grid);
        var optional = el('details', '');
        optional.style.paddingTop = '16px';
        var summary = el('summary', '');
        summary.style.cursor = 'pointer';
        summary.style.fontSize = '11.5px';
        summary.style.color = 'var(--ink3)';
        setText(summary, '更多项目信息（选填）');
        optional.appendChild(summary);
        var grid2 = el('div', 'rp-two');
        grid2.style.paddingTop = '12px';
        var c3 = el('div', 'rp-f');
        var c4 = el('div', 'rp-f');
        var system = mkSelect(enums.system, ws.identity.system, '— 未选 —');
        system.setAttribute('data-role', 'identity');
        system.setAttribute('data-field', 'system');
        c3.appendChild(fieldWrap('identity:system', '体系', false, system, '', ''));
        var dept = mkInput(ws.identity.department, '客户部门', 200);
        dept.setAttribute('data-role', 'identity');
        dept.setAttribute('data-field', 'department');
        c3.appendChild(fieldWrap('identity:department', '部门', false, dept, '', ''));
        var sales = mkInput(ws.identity.sales, '销售', 120);
        sales.setAttribute('data-role', 'identity');
        sales.setAttribute('data-field', 'sales');
        c4.appendChild(fieldWrap('identity:sales', '销售', false, sales, '', ''));
        var pocType = mkSelect(enums.poc_type, ws.identity.pocType, '— 未选 —');
        pocType.setAttribute('data-role', 'identity');
        pocType.setAttribute('data-field', 'pocType');
        c4.appendChild(fieldWrap('identity:pocType', '项目类型', false, pocType, '', ''));
        var sponsor = mkInput(ws.identity.execSponsor, '客户业务决策人', 120);
        sponsor.setAttribute('data-role', 'identity');
        sponsor.setAttribute('data-field', 'execSponsor');
        c4.appendChild(fieldWrap('identity:execSponsor', '客户业务决策人', false, sponsor, '', ''));
        grid2.appendChild(c3);
        grid2.appendChild(c4);
        optional.appendChild(grid2);
        identity.appendChild(optional);
        wrap.appendChild(identity);
        var gate = worksheetSection(true);
        gate.appendChild(sectionShell('2', 'Gate 0 · 值不值得做', '这五项齐了，G0 评审才有意义。评审结论不在这里填。', '五项必填'));
        var areas = [
            ['whyCustomer', '客户为什么要测', ws.gate0.whyCustomer, '客户自己的痛点与压力，不是我们的卖点'],
            ['whyUs', '我们为什么测', ws.gate0.whyUs, '对我们的价值：突破点、可复制的样板、后续生意'],
            ['decisionChain', '项目流程 / 决策链', ws.gate0.decisionChain, '谁提需求、谁评审、谁签字、按什么流程走'],
            ['postPocDecision', '测完之后客户会做什么决定', ws.gate0.postPocDecision, '采购、扩容、试点转正，还是就此结束'],
        ];
        for (var a = 0; a < areas.length; a += 1) {
            var spec = at(areas, a);
            var area = mkArea(at(spec, 2), at(spec, 3), 3);
            area.setAttribute('data-role', 'gate0');
            area.setAttribute('data-field', at(spec, 0));
            gate.appendChild(fieldWrap('gate0:' + at(spec, 0), at(spec, 1), true, area, '', ''));
        }
        var competitor = mkInput(ws.gate0.competitor, '主要竞争对手', 500);
        competitor.setAttribute('data-role', 'gate0');
        competitor.setAttribute('data-field', 'competitor');
        gate.appendChild(fieldWrap('gate0:competitor', '主要竞争对手', false, competitor, '选填', ''));
        wrap.appendChild(gate);
        // Section 3 owns the whole optional first round, in the order the facts are
        // asked for: the round's own metadata, then what was done, then next steps.
        var extra = worksheetSection(true);
        extra.appendChild(sectionShell('3', '第一轮进展与下一步计划', '不填也能保存。填了就是第一轮记录。', '选填'));
        extra.appendChild(renderRoundStrip(ws, ''));
        var list = el('div', '');
        for (var i = 0; i < ws.lines.length; i += 1) {
            list.appendChild(renderLineCard(ws, at(ws.lines, i), i + 1, at(ws.lines, i).editableTitle));
        }
        extra.appendChild(list);
        var add = el('button', 'rp-addline');
        add.type = 'button';
        add.setAttribute('data-act', 'add-line');
        add.style.paddingTop = '10px';
        add.style.paddingBottom = '18px';
        add.appendChild(svgIcon('plus', 12));
        addText(add, '添加第一轮的进展');
        extra.appendChild(add);
        extra.appendChild(renderPlansSection(ws, ''));
        wrap.appendChild(extra);
        wrap.appendChild(renderStageNotes(ws));
        return wrap;
    }
    // -------------------------------------------------------------------------
    // Screen 2: the read-only dossier
    // -------------------------------------------------------------------------
    function dossierHead() {
        var d = dossier;
        var head = el('div', '');
        var when = exportedAt === '' ? '整份档案为导出时刻的快照' : '整份档案截至 ' + exportedAt + ' 导出时刻';
        head.appendChild(eyebrowLine('项目档案', when, '02 / 02'));
        var h1 = el('h1', 'rp-h1');
        setText(h1, d.name || d.pocId);
        head.appendChild(h1);
        var lead = el('p', 'rp-lead');
        setText(lead, '这一页是台账的完整快照，用于对照第一页要填的内容。这里没有任何可编辑的格子——所有修改都发生在第一页。');
        head.appendChild(lead);
        var stats = el('dl', 'rp-stats');
        var achieved = 0;
        for (var c = 0; c < d.plan.criteria.length; c += 1) {
            if (at(d.plan.criteria, c).status === '已达成')
                achieved += 1;
        }
        var evidenceTotal = 0;
        for (var r = 0; r < d.rounds.length; r += 1)
            evidenceTotal += at(d.rounds, r).evidenceCount;
        var cells = [
            ['进展轮次', d.roundTotal + ' 轮'],
            ['验证场景', d.plan.scenarios.length + ' 个'],
            ['成功指标', d.plan.criteria.length + ' 条'],
            ['已挂证据', evidenceTotal + ' 条'],
            ['阶段停留', d.daysInStage === null ? '未知' : d.daysInStage + ' 天'],
        ];
        for (var i = 0; i < cells.length; i += 1) {
            var cell = el('div', 'rp-stat');
            var dt = el('dt', '');
            setText(dt, at(at(cells, i), 0));
            var dd = el('dd', '');
            setText(dd, at(at(cells, i), 1));
            cell.appendChild(dt);
            cell.appendChild(dd);
            stats.appendChild(cell);
        }
        head.appendChild(stats);
        head.appendChild(el('div', 'rp-hairline2'));
        return head;
    }
    function dossierSectionHead(num, title, note) {
        var head = el('div', 'rp-dsechead');
        var left = el('div', 'rp-dsecl');
        var n = el('span', 'rp-dsecnum');
        setText(n, num);
        left.appendChild(n);
        var t = el('h2', 'rp-dsectitle');
        setText(t, title);
        left.appendChild(t);
        head.appendChild(left);
        var noteNode = el('span', 'rp-dsecnote');
        setText(noteNode, note);
        head.appendChild(noteNode);
        return head;
    }
    /** One Gate 0 argument; an empty one says so instead of vanishing. */
    function dossierArg(label, value) {
        var row = el('div', 'rp-arg');
        var dt = el('dt', '');
        setText(dt, label);
        var dd = el('dd', value === '' ? 'is-empty' : '');
        setText(dd, value === '' ? '台账未填写' : value);
        row.appendChild(dt);
        row.appendChild(dd);
        return row;
    }
    function renderDossierG0() {
        var d = dossier;
        var sec = el('section', '');
        sec.appendChild(dossierSectionHead('01', '这个项目为什么做', d.g0Complete ? 'Gate 0 · 已完整' : 'Gate 0 · 立项论证'));
        var dl = el('dl', '');
        dl.appendChild(dossierArg('客户为什么要测', d.gate0.whyCustomer));
        dl.appendChild(dossierArg('我们为什么测', d.gate0.whyUs));
        dl.appendChild(dossierArg('项目流程 / 决策链', d.gate0.decisionChain));
        dl.appendChild(dossierArg('测完之后客户会做什么决定', d.gate0.postPocDecision));
        if (d.gate0.competitor !== '')
            dl.appendChild(dossierArg('主要竞争对手', d.gate0.competitor));
        sec.appendChild(dl);
        var missing = d.gate0.missing.length;
        if (missing) {
            var warn = el('div', 'rp-warn');
            warn.appendChild(svgIcon('warn', 13));
            var text = el('span', '');
            setText(text, '立项论证缺 ' + missing + ' 项。这些由项目负责人在台账里补，不在导出表单里填。');
            warn.appendChild(text);
            sec.appendChild(warn);
        }
        return sec;
    }
    function renderDossierPlan() {
        var d = dossier;
        var sec = el('section', '');
        sec.appendChild(dossierSectionHead('02', '打算怎么验证', 'Gate 1 · 方案设计与验证口径'));
        var cols = el('dl', 'rp-cols');
        var specs = [
            ['客户痛点', d.plan.customerPain],
            ['我们的优势', d.plan.ourEdge],
            ['预期认可', d.plan.expectedRecognition],
            ['时间线', [d.plan.timelineStart, d.plan.timelineEnd].filter(function (part) { return part !== ''; }).join(' → ')],
        ];
        for (var i = 0; i < specs.length; i += 1) {
            var value = at(at(specs, i), 1);
            if (value === '')
                continue;
            var col = el('div', 'rp-col');
            var dt = el('dt', '');
            setText(dt, at(at(specs, i), 0));
            var dd = el('dd', '');
            setText(dd, value);
            col.appendChild(dt);
            col.appendChild(dd);
            cols.appendChild(col);
        }
        if (cols.childNodes.length)
            sec.appendChild(cols);
        if (d.plan.criteria.length) {
            var hrow = el('div', 'rp-hrow');
            var b = el('b', '');
            setText(b, '成功指标');
            hrow.appendChild(b);
            var note = el('span', '');
            setText(note, '状态由台账派生，不能在这里改');
            hrow.appendChild(note);
            sec.appendChild(hrow);
            for (var c = 0; c < d.plan.criteria.length; c += 1) {
                var cri = at(d.plan.criteria, c);
                var row = el('div', 'rp-row');
                var rid = el('span', 'rp-rid');
                setText(rid, cri.id);
                row.appendChild(rid);
                var rt = el('span', 'rp-rt');
                setText(rt, cri.name);
                row.appendChild(rt);
                var rd = el('span', 'rp-rd');
                setText(rd, cri.metric);
                row.appendChild(rd);
                var chip = el('span', 'rp-tagchip');
                if (cri.status === '已达成')
                    chip.className += ' is-ok';
                else if (cri.status === '部分达成')
                    chip.className += ' is-warn';
                else
                    chip.className += ' is-mute';
                setText(chip, cri.status === '' ? '未验证' : cri.status);
                row.appendChild(chip);
                sec.appendChild(row);
            }
        }
        if (d.plan.scenarios.length) {
            var hrow2 = el('div', 'rp-hrow');
            hrow2.style.paddingTop = '20px';
            var b2 = el('b', '');
            setText(b2, '验证场景');
            hrow2.appendChild(b2);
            var note2 = el('span', '');
            setText(note2, '证据按 id 挂靠，第一页勾选的就是这些');
            hrow2.appendChild(note2);
            sec.appendChild(hrow2);
            for (var s = 0; s < d.plan.scenarios.length; s += 1) {
                var scn = at(d.plan.scenarios, s);
                var r2 = el('div', 'rp-row');
                var sid = el('span', 'rp-rid');
                setText(sid, scn.id);
                r2.appendChild(sid);
                var mid = el('div', 'rp-rw');
                var sn = el('div', '');
                setText(sn, scn.name);
                mid.appendChild(sn);
                if (scn.goal !== '') {
                    var sg = el('div', 'rp-rsub');
                    setText(sg, scn.goal);
                    mid.appendChild(sg);
                }
                r2.appendChild(mid);
                var right = el('div', 'rp-rright');
                var st = el('div', 'rp-st');
                setText(st, scn.status === '' ? '未开始' : scn.status);
                if (scn.status === '待客户确认')
                    st.style.color = 'var(--flag)';
                else if (scn.status === '无证据')
                    st.style.color = 'var(--ink3)';
                right.appendChild(st);
                var ev = el('div', 'rp-ev');
                setText(ev, scn.evidenceCount + ' 条证据');
                right.appendChild(ev);
                r2.appendChild(right);
                sec.appendChild(r2);
            }
        }
        if (d.plan.risks.length) {
            var hrow3 = el('div', 'rp-hrow');
            hrow3.style.paddingTop = '20px';
            var b3 = el('b', '');
            setText(b3, '最大风险');
            hrow3.appendChild(b3);
            sec.appendChild(hrow3);
            for (var k = 0; k < d.plan.risks.length; k += 1) {
                var risk = at(d.plan.risks, k);
                var rr = el('div', 'rp-row');
                var rn = el('span', 'rp-rt');
                rn.style.width = 'auto';
                setText(rn, risk.name);
                rr.appendChild(rn);
                var rd2 = el('span', 'rp-rd');
                setText(rd2, risk.mitigation === '' ? '未写应对' : risk.mitigation);
                rr.appendChild(rd2);
                if (risk.level !== '') {
                    var lv = el('span', 'rp-tagchip is-mute');
                    setText(lv, risk.level === 'high' ? '高' : risk.level === 'medium' ? '中' : risk.level === 'low' ? '低' : risk.level);
                    rr.appendChild(lv);
                }
                sec.appendChild(rr);
            }
        }
        return sec;
    }
    function renderDossierRounds() {
        var d = dossier;
        var sec = el('section', '');
        var note = d.roundTotal > d.rounds.length
            ? '最近 ' + d.rounds.length + ' 轮 · 共 ' + d.roundTotal + ' 轮'
            : '共 ' + d.roundTotal + ' 轮';
        sec.appendChild(dossierSectionHead('03', '已经发生过什么', note));
        if (!d.rounds.length) {
            sec.appendChild(emptyBox('还没有任何进展记录', '这一轮是第一轮。填完之后，下次导出会在这里看到它。'));
            return sec;
        }
        for (var i = 0; i < d.rounds.length; i += 1) {
            var round = at(d.rounds, i);
            var row = el('div', 'rp-round');
            var gut = el('div', 'rp-roundgut');
            var seq = el('div', 'rp-seq');
            setText(seq, round.seq === '' ? '—' : '#' + round.seq);
            gut.appendChild(seq);
            if (round.date !== '') {
                var date = el('div', 'rp-date');
                setText(date, round.date);
                gut.appendChild(date);
            }
            row.appendChild(gut);
            var content = el('div', 'rp-roundc');
            var tagrow = el('div', 'rp-tagrow');
            if (round.type !== '') {
                var t = el('span', 'rp-tag');
                setText(t, round.type);
                tagrow.appendChild(t);
            }
            if (round.change !== '') {
                var c = el('span', 'rp-tag is-acc');
                setText(c, round.change);
                tagrow.appendChild(c);
            }
            tagrow.appendChild(el('i', 'rp-fill'));
            if (round.completion !== '') {
                var pct = el('span', 'rp-pct');
                setText(pct, '完成度 ' + round.completion);
                tagrow.appendChild(pct);
            }
            content.appendChild(tagrow);
            if (round.actual !== '') {
                var p = el('p', '');
                setText(p, round.actual);
                content.appendChild(p);
            }
            var foot = el('div', 'rp-roundf');
            var bits = [];
            if (round.ids !== '')
                bits.push(['ids', round.ids]);
            if (round.evidenceCount > 0)
                bits.push(['', '证据 ' + round.evidenceCount + ' 条']);
            if (round.customer !== '')
                bits.push(['', round.customer]);
            for (var b = 0; b < bits.length; b += 1) {
                if (b > 0)
                    foot.appendChild(el('i', ''));
                var node = el('span', at(bits, b)[0] === 'ids' ? 'rp-ids' : '');
                setText(node, at(bits, b)[1]);
                foot.appendChild(node);
            }
            if (foot.childNodes.length)
                content.appendChild(foot);
            row.appendChild(content);
            sec.appendChild(row);
        }
        return sec;
    }
    function renderDossierGaps() {
        var d = dossier;
        var sec = el('section', '');
        sec.appendChild(dossierSectionHead('04', '现在卡在哪', '台账派生 · 只读'));
        var row = el('div', 'rp-cards4');
        var gaps = d.gaps;
        var skills = [
            ['阶段停留', gaps.stalledDays === null ? '—' : String(gaps.stalledDays), '天', gaps.stalled ? '超过 14 天提醒线' : '正常', gaps.stalled ? 'rp-t-flag' : 'rp-t-mute'],
            ['立项缺口', String(gaps.g0Missing), '项', gaps.g0Missing ? 'G0 论证还有空项' : '五项已齐', gaps.g0Missing ? 'rp-t-flag' : 'rp-t-mute'],
            ['未验证指标', String(gaps.unverifiedCriteria), '条', gaps.unverifiedCriteria ? '尚无证据支撑' : '全部已有结论', gaps.unverifiedCriteria ? 'rp-t-stop' : 'rp-t-mute'],
            ['下轮计划', String(gaps.pendingPlans), '条', gaps.pendingPlans ? '下次会逐项对照' : '暂无待办', 'rp-t-mute'],
        ];
        for (var i = 0; i < skills.length; i += 1) {
            var spec = at(skills, i);
            var card = el('div', 'rp-card4');
            var dt = el('dt', '');
            setText(dt, at(spec, 0));
            card.appendChild(dt);
            var v = el('div', 'rp-v');
            var b = el('b', at(spec, 4));
            setText(b, at(spec, 1));
            v.appendChild(b);
            var unit = el('span', '');
            setText(unit, at(spec, 2));
            v.appendChild(unit);
            card.appendChild(v);
            var n = el('div', 'rp-n');
            setText(n, at(spec, 3));
            card.appendChild(n);
            row.appendChild(card);
        }
        sec.appendChild(row);
        return sec;
    }
    function renderDossierOutcome() {
        var d = dossier;
        var sec = el('section', '');
        var entered = d.outcome.achievement !== '' || d.outcome.overall !== '' || d.outcome.proved !== '';
        sec.appendChild(dossierSectionHead('05', '结果与结论', entered ? 'G4 · 已记录' : 'G4 · 尚未进入'));
        if (!entered) {
            sec.appendChild(emptyBox('项目尚未进入结果转化阶段', '证明了什么、客户认可什么、下一步生意动作，都在 G4 才产生。'));
            return sec;
        }
        var dl = el('dl', '');
        dl.appendChild(dossierArg('我们证明了什么', d.outcome.proved));
        dl.appendChild(dossierArg('客户认可什么', d.outcome.recognized));
        dl.appendChild(dossierArg('下一步生意动作', d.outcome.nextBusiness));
        dl.appendChild(dossierArg('整体结论', d.outcome.overall === '' ? d.outcome.achievement : d.outcome.overall));
        sec.appendChild(dl);
        return sec;
    }
    function emptyBox(title, sub) {
        var box = el('div', 'rp-emptybox');
        box.appendChild(svgIcon('target', 20));
        var b = el('b', '');
        setText(b, title);
        box.appendChild(b);
        var s = el('span', '');
        setText(s, sub);
        box.appendChild(s);
        return box;
    }
    function renderDossier() {
        var wrap = el('div', '');
        wrap.appendChild(dossierHead());
        wrap.appendChild(renderDossierG0());
        wrap.appendChild(renderDossierPlan());
        wrap.appendChild(renderDossierRounds());
        wrap.appendChild(renderDossierGaps());
        wrap.appendChild(renderDossierOutcome());
        var foot = el('p', 'rp-pfoot');
        setText(foot, '档案是快照，不会随你的填写改变。要修改项目事实，请回第一页填写，或在台账里补。');
        wrap.appendChild(foot);
        return wrap;
    }
    // -------------------------------------------------------------------------
    // Footer bar
    // -------------------------------------------------------------------------
    function renderBar() {
        var bar = el('footer', 'rp-bar');
        var left = el('div', 'rp-bar-l');
        var ring = el('div', 'rp-ring');
        ring.id = 'rp-ring';
        var num = el('i', '');
        num.id = 'rp-ringnum';
        ring.appendChild(num);
        left.appendChild(ring);
        var texts = el('div', 'rp-bartxt');
        var main = el('div', 'rp-barmain');
        main.id = 'rp-barmain';
        texts.appendChild(main);
        var sub = el('div', 'rp-barsub');
        sub.id = 'rp-barsub';
        texts.appendChild(sub);
        left.appendChild(texts);
        bar.appendChild(left);
        var right = el('div', 'rp-bar-r');
        var back = el('button', 'rp-btn is-ghost');
        back.type = 'button';
        back.setAttribute('data-act', 'screen');
        back.setAttribute('data-n', '1');
        back.id = 'rp-back';
        back.hidden = true;
        setText(back, '回到第 1 页填写');
        right.appendChild(back);
        var preview = el('button', 'rp-btn is-ghost');
        preview.type = 'button';
        preview.setAttribute('data-act', 'preview');
        preview.id = 'rp-preview-btn';
        setText(preview, '预览');
        right.appendChild(preview);
        var save = el('button', 'rp-btn is-solid');
        save.type = 'button';
        save.setAttribute('data-act', 'save');
        save.id = 'rp-save-btn';
        setText(save, '保存这份文件');
        right.appendChild(save);
        bar.appendChild(right);
        return bar;
    }
    function renderPage() {
        if (!app)
            return;
        clearNode(app);
        fieldRefs = {};
        noticesRendered = {};
        var ws = activeWorkspace();
        app.appendChild(renderTopBar(ws));
        // Notices sit under the chrome, above the sheet: a restored-draft banner is
        // news about the document, not a third bar stacked on top of the window.
        if (notices.length)
            app.appendChild(renderNoticesBox());
        var worksheet = el('main', 'rp-screen' + (state.screen === 1 ? ' is-on' : ''));
        worksheet.id = 'rp-screen-1';
        var paper1 = el('div', 'rp-paper');
        paper1.appendChild(renderWorksheetHead(ws));
        if (ws.isNew)
            paper1.appendChild(renderNewProject(ws));
        else {
            paper1.appendChild(renderProgressSection(ws));
            paper1.appendChild(renderRoundStrip(ws));
            paper1.appendChild(renderExtraSection(ws));
            paper1.appendChild(renderPlansSection(ws, '4'));
            paper1.appendChild(renderStageNotes(ws));
        }
        worksheet.appendChild(paper1);
        app.appendChild(worksheet);
        var dossierScreen = el('main', 'rp-screen' + (state.screen === 2 ? ' is-on' : ''));
        dossierScreen.id = 'rp-screen-2';
        if (dossier !== null) {
            var paper2 = el('div', 'rp-paper');
            paper2.appendChild(renderDossier());
            dossierScreen.appendChild(paper2);
        }
        app.appendChild(dossierScreen);
        app.appendChild(renderBar());
        updateBar();
    }
    function setScreen(next) {
        if (next === state.screen)
            return;
        if (next === 2 && dossier === null)
            return;
        state.screen = next;
        var s1 = app.querySelector('#rp-screen-1');
        var s2 = app.querySelector('#rp-screen-2');
        if (s1)
            s1.className = 'rp-screen' + (next === 1 ? ' is-on' : '');
        if (s2)
            s2.className = 'rp-screen' + (next === 2 ? ' is-on' : '');
        var tabs = app.querySelectorAll('[data-act="screen"][role="tab"]');
        for (var i = 0; i < tabs.length; i += 1) {
            at(tabs, i).setAttribute('aria-selected', String(Number(at(tabs, i).getAttribute('data-n')) === next));
        }
        var act = app.querySelector('.rp-act');
        var ws = activeWorkspace();
        setText(act, next === 1 ? (ws.isNew ? '登记立项' : '记录进展') : '项目档案');
        updateBar();
        if (typeof win.scrollTo === 'function') {
            try {
                win.scrollTo({ top: 0, behavior: 'smooth' });
            }
            catch (error) {
                win.scrollTo(0, 0);
            }
        }
    }
    // -------------------------------------------------------------------------
    // Bar state
    // -------------------------------------------------------------------------
    function updateBar() {
        var ring = app ? app.querySelector('#rp-ring') : null;
        var main = app ? app.querySelector('#rp-barmain') : null;
        var sub = app ? app.querySelector('#rp-barsub') : null;
        if (!ring || !main || !sub)
            return;
        var ws = activeWorkspace();
        var onDossier = state.screen === 2;
        var back = app.querySelector('#rp-back');
        var previewBtn = app.querySelector('#rp-preview-btn');
        var saveBtn = app.querySelector('#rp-save-btn');
        if (back)
            back.hidden = !onDossier;
        if (previewBtn)
            previewBtn.hidden = onDossier;
        if (saveBtn)
            saveBtn.hidden = onDossier;
        var issues = validateWorkspace(ws);
        // `validateWorkspace` returns no issues for an untouched progress form: it
        // has nothing to complain about yet. That is right for validation and wrong
        // for the ring, which would then read 100% on an empty page. An untouched
        // form counts as zero progress.
        var untouched = intent === 'progress' && !ws.isNew && !touched(ws);
        var total = requiredCount(ws);
        var filled = untouched ? 0 : Math.max(0, total - issues.length);
        var complete = total > 0 ? filled >= total : true;
        var pct = untouched || total === 0 ? (untouched ? 0 : 100) : Math.round((filled / total) * 100);
        ring.style.setProperty('--p', String(pct));
        ring.className = 'rp-ring' + (complete && !untouched ? ' is-done' : '');
        var num = app.querySelector('#rp-ringnum');
        setText(num, complete && !untouched ? '✓' : String(filled));
        if (onDossier) {
            setText(main, '正在查看项目档案（只读）');
            main.style.color = 'var(--ink)';
            setText(sub, '所有修改都在第 1 页；这一页的内容不会随填写改变');
            return;
        }
        // An untouched progress form is valid but empty: saying "可以保存了" there
        // would be true of the validator and false of the situation.
        if (untouched) {
            setText(main, '请先填写本轮进展');
            main.style.color = 'var(--ink)';
            setText(sub, '至少填一条实际结果；什么也没发生就勾选「本轮无实质进展」');
            return;
        }
        if (issues.length === 0) {
            setText(main, '可以保存了');
            main.style.color = 'var(--mint)';
            setText(sub, justExported ? '已保存；把这份文件发回即可' : '保存后这份文件就带着本轮内容，发回即可');
            return;
        }
        setText(main, '还差 ' + issues.length + ' 项才能保存');
        main.style.color = 'var(--ink)';
        var parts = [];
        for (var i = 0; i < issues.length && parts.length < 2; i += 1)
            parts.push(at(issues, i).message);
        setText(sub, parts.join(' · ') + (issues.length > 2 ? ' 等' : ''));
    }
    /**
     * How many required facts this workspace has.
     *
     * Used only for the progress ring. It mirrors `validateWorkspace`: the ring is
     * "how much of what must be filled is filled", so it counts the same fields the
     * validator checks rather than every input on the page.
     */
    function requiredCount(ws) {
        // The denominator has to be the number of facts the validator will demand, or
        // the ring and the "还差 N 项" message disagree. Every term here has exactly
        // one matching issue in `validateWorkspace`.
        if (ws.isNew) {
            var n = 4; // pocId, name, owner, company
            n += 1; // techOwner, one of the five G0 prerequisites
            var g0 = ['whyCustomer', 'whyUs', 'decisionChain', 'postPocDecision'];
            for (var i = 0; i < g0.length; i += 1)
                n += 1;
            if (newRoundPresent(ws)) {
                n += 3; // date, type, change
                n += 1; // the plan choice
                if (ws.plansChoice === 'has')
                    n += ws.plans.length * 3;
            }
            return Math.max(n, 1);
        }
        // One line per previous plan, plus date / type / change, plus the choice. The
        // blank plan-external row is only counted once it has content.
        var counted = 0;
        for (var i = 0; i < ws.lines.length; i += 1) {
            var line = at(ws.lines, i);
            if (!line.editableTitle || lineHasContent(line))
                counted += 1;
        }
        var total = counted + 3 + 1;
        if (ws.plansChoice === 'has')
            total += ws.plans.length * 3;
        return Math.max(total, 1);
    }
    function updateBarSoon() {
        if (barTimer)
            win.clearTimeout(barTimer);
        barTimer = win.setTimeout(updateBar, 120);
    }
    // -------------------------------------------------------------------------
    // Error marking
    // -------------------------------------------------------------------------
    /** Clear one field's error state, by the wrapper the issue path registered. */
    function clearFieldError(target) {
        if (!target)
            return;
        var node = target;
        while (node && node !== app) {
            var cls = String(node.className || '');
            if (cls.indexOf('rp-f') >= 0 || cls.indexOf('rp-box') >= 0 || cls.indexOf('rp-select') >= 0) {
                node.className = cls.replace(/\s*is-error\b/g, '');
                var invalid = node.querySelectorAll('input,textarea,select');
                for (var i = 0; i < invalid.length; i += 1)
                    at(invalid, i).removeAttribute('aria-invalid');
                var err = node.querySelector('.rp-err');
                if (err)
                    err.textContent = '';
                return;
            }
            node = node.parentNode;
        }
    }
    function clearAllErrors() {
        if (!app)
            return;
        var marked = app.querySelectorAll('.is-error');
        for (var i = 0; i < marked.length; i += 1) {
            var node = at(marked, i);
            node.className = String(node.className).replace(/\s*is-error\b/g, '').trim();
        }
        var invalid = app.querySelectorAll('[aria-invalid]');
        for (var j = 0; j < invalid.length; j += 1)
            at(invalid, j).removeAttribute('aria-invalid');
        var errors = app.querySelectorAll('.rp-err');
        for (var k = 0; k < errors.length; k += 1)
            at(errors, k).textContent = '';
    }
    /** Paint one issue onto its field, opening whatever hides it. */
    function markIssue(issue) {
        var ref = at(fieldRefs, issue.path);
        if (!ref)
            return;
        var cls = String(ref.className || '');
        var box = ref.querySelector('.rp-box') || ref;
        if (cls.indexOf('rp-choice') >= 0) {
            ref.className = String(ref.className) + ' is-error';
            return;
        }
        if (cls.indexOf('rp-select') >= 0) {
            box.className = String(box.className) + ' is-error';
        }
        else if (box !== ref) {
            box.className = String(box.className) + ' is-error';
        }
        else {
            ref.className = String(ref.className) + ' is-error';
        }
        var inputs = ref.querySelectorAll('input,textarea,select');
        for (var i = 0; i < inputs.length; i += 1)
            at(inputs, i).setAttribute('aria-invalid', 'true');
        var err = ref.querySelector('.rp-err');
        if (err)
            err.textContent = issue.message;
    }
    /**
     * Mark every issue, open the accordions that hide them, and scroll to the first.
     *
     * A collapsed line hides its own `actual` field, so a failure there would be
     * reported on a field the colleague cannot see. Expanding the container is part
     * of showing the error, not a nicety.
     */
    function applyIssues(issues) {
        clearAllErrors();
        var ws = activeWorkspace();
        var expanded = false;
        for (var i = 0; i < issues.length; i += 1) {
            var path = at(issues, i).path;
            if (path.indexOf('line:') === 0) {
                var pieces = path.split(':');
                var key = at(pieces, 1);
                if (key && ws.openLines[key] !== true) {
                    ws.openLines[key] = true;
                    expanded = true;
                }
            }
            markIssue(at(issues, i));
        }
        if (expanded) {
            renderPage();
            for (var j = 0; j < issues.length; j += 1)
                markIssue(at(issues, j));
        }
        var first = app.querySelector('.is-error');
        if (first) {
            if (typeof first.scrollIntoView === 'function') {
                try {
                    first.scrollIntoView({ behavior: 'smooth', block: 'center' });
                }
                catch (error) {
                    first.scrollIntoView();
                }
            }
            var focusable = first.querySelector('input,textarea,select,button');
            if (focusable && typeof focusable.focus === 'function')
                focusable.focus();
        }
    }
    // -------------------------------------------------------------------------
    // Validation
    // -------------------------------------------------------------------------
    function validateIdentity(ws, issues) {
        var required = [
            ['pocId', '项目编号'],
            ['name', '项目名称'],
            ['owner', '负责人'],
            ['company', '客户公司'],
        ];
        for (var i = 0; i < required.length; i += 1) {
            var field = at(required, i)[0];
            if (trim(ws.identity[field]) === '') {
                issues.push({ path: 'identity:' + field, message: '请填写' + at(required, i)[1] });
            }
        }
        var id = trim(ws.identity.pocId);
        if (id !== '' && !/^POC-[A-Z0-9]+(?:-[A-Z0-9]+)*$/.test(id))
            issues.push({ path: 'identity:pocId', message: '项目编号须形如 POC-001 或 POC-2026-001' });
        var amount = trim(ws.identity.amountWan);
        if (amount !== '' && (!/^\d+(\.\d+)?$/.test(amount) || !Number.isFinite(Number(amount)))) {
            issues.push({ path: 'identity:amountWan', message: '预计金额请填数字（万元）' });
        }
    }
    function validateGate0(ws, issues) {
        var required = [
            ['whyCustomer', '客户为什么要测'],
            ['whyUs', '我们为什么测'],
            ['decisionChain', '项目流程 / 决策链'],
            ['postPocDecision', '测完之后客户会做什么决定'],
        ];
        for (var i = 0; i < required.length; i += 1) {
            var field = at(required, i)[0];
            if (trim(ws.gate0[field]) === '') {
                issues.push({ path: 'gate0:' + field, message: '请填写「' + at(required, i)[1] + '」' });
            }
        }
        if (trim(ws.identity.techOwner) === '') {
            issues.push({ path: 'gate0:techOwner', message: '请填写客户技术责任人' });
        }
    }
    function validateLines(ws, issues) {
        for (var i = 0; i < ws.lines.length; i += 1) {
            var line = at(ws.lines, i);
            // The blank plan-external row starts empty on purpose; only a row the
            // colleague has touched becomes a fact that needs answering.
            if (line.editableTitle && !lineHasContent(line))
                continue;
            // Name the item by its own goal rather than by an array position: the
            // screen shows a plan's title, not "第 2 项", so an index would send the
            // reader counting rows to find the field the message is about.
            var label = trim(line.title) === '' ? '这条计划外进展' : '「' + trim(line.title) + '」';
            if (line.editableTitle && trim(line.title) === '') {
                issues.push({ path: 'line:' + line.key + ':title', message: '计划外进展：请填写它做了什么' });
            }
            if (trim(line.status) === '') {
                issues.push({ path: 'line:' + line.key + ':status', message: label + '：请选择完成情况' });
            }
            if (trim(line.actual) === '') {
                issues.push({ path: 'line:' + line.key + ':actual', message: label + '：请填写实际做到什么' });
            }
            for (var e = 0; e < line.evidence.length; e += 1) {
                var ev = at(line.evidence, e);
                if (evidenceHasContent(ev) && trim(ev.title) === '') {
                    issues.push({
                        path: 'line:' + line.key + ':evidence:' + ev.key + ':title',
                        message: label + '：第 ' + (e + 1) + ' 条证据还没填名称',
                    });
                }
            }
        }
    }
    function validatePlans(ws, issues) {
        if (ws.plansChoice === '') {
            issues.push({ path: 'plans:choice', message: '请选择下一步计划，或明确「暂无下一步」' });
            return;
        }
        if (ws.plansChoice === 'none')
            return;
        if (!ws.plans.length) {
            issues.push({ path: 'plans:choice', message: '已选择安排计划，请至少填写一条' });
            return;
        }
        for (var i = 0; i < ws.plans.length; i += 1) {
            var plan = at(ws.plans, i);
            var goal = trim(plan.goal);
            var name = goal === '' ? '下轮计划第 ' + (i + 1) + ' 条' : '「' + goal + '」';
            if (goal === '') {
                issues.push({ path: 'plan:' + plan.key + ':goal', message: '下轮计划第 ' + (i + 1) + ' 条：请填写要做什么' });
            }
            else if (goal.length > 500) {
                issues.push({ path: 'plan:' + plan.key + ':goal', message: '下轮计划目标不能超过 500 字' });
            }
            if (trim(plan.owner) === '') {
                issues.push({ path: 'plan:' + plan.key + ':owner', message: name + '：请填写负责人' });
            }
            if (trim(plan.deadline) === '') {
                issues.push({ path: 'plan:' + plan.key + ':deadline', message: name + '：请选择截止日期' });
            }
            else if (!isCalendarDate(trim(plan.deadline))) {
                issues.push({ path: 'plan:' + plan.key + ':deadline', message: name + '：截止日期格式不对' });
            }
        }
    }
    function validateRound(ws, issues) {
        if (!isCalendarDate(trim(ws.roundDate))) {
            issues.push({
                path: 'round:date',
                message: trim(ws.roundDate) === '' ? '请选择本轮日期' : '本轮日期格式不对，应为 YYYY-MM-DD',
            });
        }
        if (!ws.lines.length && ws.plansChoice !== 'has' && !ws.noProgress && ws.roundChange !== '无实质进展') {
            issues.push({ path: 'round:change', message: '请填写一个工作项或计划；都没有时请选择「无实质进展」。' });
        }
        if (trim(ws.roundType) === '')
            issues.push({ path: 'round:type', message: '请选择本轮类型' });
        if (!ws.noProgress && trim(ws.roundChange) === '')
            issues.push({ path: 'round:change', message: '请选择「这一次什么变了」' });
        validateLines(ws, issues);
    }
    function validateWorkspace(ws) {
        var issues = [];
        if (ws.isNew) {
            validateIdentity(ws, issues);
            validateGate0(ws, issues);
            if (!newRoundPresent(ws) && stageNotesPresent(ws))
                issues.push({ path: 'round:date', message: '阶段备注随首轮进展或计划回传；请填写首轮，或清除备注。' });
            if (newRoundPresent(ws)) {
                validateRound(ws, issues);
                validatePlans(ws, issues);
            }
            return issues;
        }
        if (!touched(ws))
            return issues;
        if (!progressRoundPresent(ws)) {
            issues.push({
                path: 'round:missing',
                message: '记录进展需要一轮事实：先填写工作项，或在上一轮没有计划时勾选「本轮无实质进展」',
            });
            return issues;
        }
        validateRound(ws, issues);
        validatePlans(ws, issues);
        return issues;
    }
    // -------------------------------------------------------------------------
    // Payload
    // -------------------------------------------------------------------------
    function stageNotesArray(ws) {
        var notes = [];
        for (var i = 0; i < STAGES.length; i += 1) {
            var stage = at(STAGES, i);
            var text = trim(at(ws.stageNotes, stage));
            if (text !== '')
                notes.push({ stage: stage, text: text });
        }
        return notes;
    }
    function roundChangeOf(ws) {
        if (ws.noProgress)
            return '无实质进展';
        return trim(ws.roundChange);
    }
    function buildRound(ws) {
        if (!ws.submissionId)
            ws.submissionId = uuid();
        var round = {
            submission_id: ws.submissionId,
            date: trim(ws.roundDate),
        };
        var type = trim(ws.roundType);
        if (type !== '')
            round.type = type;
        var change = roundChangeOf(ws);
        if (change !== '')
            round.change = change;
        var lines = [];
        for (var i = 0; i < ws.lines.length; i += 1) {
            var line = at(ws.lines, i);
            if (line.editableTitle && !lineHasContent(line))
                continue;
            var item = {};
            if (line.planId !== '')
                item.plan_id = line.planId;
            item.title = trim(line.title);
            item.status = trim(line.status);
            item.actual = trim(line.actual);
            var evidence = [];
            for (var e = 0; e < line.evidence.length; e += 1) {
                var ev = at(line.evidence, e);
                if (trim(ev.title) === '')
                    continue;
                var evItem = { title: trim(ev.title) };
                if (trim(ev.link) !== '')
                    evItem.link = trim(ev.link);
                if (trim(ev.type) !== '')
                    evItem.type = trim(ev.type);
                evidence.push(evItem);
            }
            if (evidence.length)
                item.evidence = evidence;
            var customer = {};
            if (trim(line.customerSynced) !== '')
                customer.synced_with = trim(line.customerSynced);
            if (trim(line.customerFeedback) !== '')
                customer.feedback = trim(line.customerFeedback);
            if (customer.synced_with || customer.feedback)
                item.customer = customer;
            if (line.scenarioIds.length)
                item.scenario_ids = line.scenarioIds.slice();
            if (line.criteriaIds.length)
                item.criteria_ids = line.criteriaIds.slice();
            if (trim(line.completion) !== '')
                item.completion = trim(line.completion);
            lines.push(item);
        }
        round.lines = lines;
        var plans = [];
        if (ws.plansChoice === 'has') {
            for (var p = 0; p < ws.plans.length; p += 1) {
                var plan = at(ws.plans, p);
                if (!plan.id)
                    plan.id = 'plan-' + uuid();
                plans.push({ id: plan.id, goal: trim(plan.goal), owner: trim(plan.owner), deadline: trim(plan.deadline) });
            }
        }
        round.next_plans = plans;
        return round;
    }
    function buildChange(ws) {
        var change = { poc_id: ws.isNew ? trim(ws.identity.pocId) : ws.input.pocId };
        if (ws.isNew) {
            var identity = {
                name: trim(ws.identity.name),
                owner: trim(ws.identity.owner),
                company: trim(ws.identity.company),
            };
            if (trim(ws.identity.system) !== '')
                identity.system = trim(ws.identity.system);
            if (trim(ws.identity.department) !== '')
                identity.department = trim(ws.identity.department);
            if (trim(ws.identity.sales) !== '')
                identity.sales = trim(ws.identity.sales);
            if (trim(ws.identity.amountWan) !== '')
                identity.amount_wan = Number(trim(ws.identity.amountWan));
            if (trim(ws.identity.pocType) !== '')
                identity.poc_type = trim(ws.identity.pocType);
            if (trim(ws.identity.techOwner) !== '')
                identity.tech_owner = trim(ws.identity.techOwner);
            if (trim(ws.identity.execSponsor) !== '')
                identity.exec_sponsor = trim(ws.identity.execSponsor);
            change.identity = identity;
            var gate0 = {
                why_customer: trim(ws.gate0.whyCustomer),
                why_us: trim(ws.gate0.whyUs),
                decision_chain: trim(ws.gate0.decisionChain),
                post_poc_decision: trim(ws.gate0.postPocDecision),
            };
            if (trim(ws.gate0.competitor) !== '')
                gate0.competitor = trim(ws.gate0.competitor);
            change.gate0 = gate0;
        }
        else {
            change.base = ws.input.base;
        }
        var notes = stageNotesArray(ws);
        if (notes.length)
            change.stage_notes = notes;
        var hasRound = ws.isNew ? newRoundPresent(ws) : progressRoundPresent(ws);
        if (hasRound)
            change.round = buildRound(ws);
        return change;
    }
    function buildPayload(included) {
        var changes = [];
        for (var i = 0; i < included.length; i += 1)
            changes.push(buildChange(at(included, i)));
        return {
            format: 'poc-report/1',
            ledger_version: '3.2',
            intent: intent,
            changes: changes,
        };
    }
    // -------------------------------------------------------------------------
    // Content signature / id rotation
    // -------------------------------------------------------------------------
    function signatureOf(ws) {
        var content = {};
        if (ws.isNew) {
            content.identity = {
                pocId: trim(ws.identity.pocId),
                name: trim(ws.identity.name),
                owner: trim(ws.identity.owner),
                company: trim(ws.identity.company),
                system: trim(ws.identity.system),
                department: trim(ws.identity.department),
                sales: trim(ws.identity.sales),
                amountWan: trim(ws.identity.amountWan),
                pocType: trim(ws.identity.pocType),
                techOwner: trim(ws.identity.techOwner),
                execSponsor: trim(ws.identity.execSponsor),
            };
            content.gate0 = {
                whyCustomer: trim(ws.gate0.whyCustomer),
                whyUs: trim(ws.gate0.whyUs),
                decisionChain: trim(ws.gate0.decisionChain),
                postPocDecision: trim(ws.gate0.postPocDecision),
                competitor: trim(ws.gate0.competitor),
            };
        }
        content.roundDate = trim(ws.roundDate);
        content.roundType = trim(ws.roundType);
        content.roundChange = roundChangeOf(ws);
        content.noProgress = ws.noProgress;
        var lines = [];
        for (var i = 0; i < ws.lines.length; i += 1) {
            var line = at(ws.lines, i);
            var evidence = [];
            for (var e = 0; e < line.evidence.length; e += 1) {
                evidence.push([trim(at(line.evidence, e).title), trim(at(line.evidence, e).link), trim(at(line.evidence, e).type)]);
            }
            lines.push([
                line.planId,
                line.editableTitle ? trim(line.title) : '',
                trim(line.status),
                trim(line.actual),
                evidence,
                trim(line.customerSynced),
                trim(line.customerFeedback),
                line.scenarioIds,
                line.criteriaIds,
                trim(line.completion),
            ]);
        }
        content.lines = lines;
        content.plansChoice = ws.plansChoice;
        var plans = [];
        for (var p = 0; p < ws.plans.length; p += 1) {
            plans.push([trim(at(ws.plans, p).goal), trim(at(ws.plans, p).owner), trim(at(ws.plans, p).deadline)]);
        }
        content.plans = plans;
        var notes = [];
        for (var s = 0; s < STAGES.length; s += 1)
            notes.push(trim(ws.stageNotes[at(STAGES, s)]));
        content.stageNotes = notes;
        return JSON.stringify(content);
    }
    function rotateIdsIfChanged(ws) {
        var signature = signatureOf(ws);
        if (ws.lastSignature && ws.lastSignature !== signature) {
            ws.submissionId = '';
            for (var i = 0; i < ws.plans.length; i += 1)
                at(ws.plans, i).id = 'plan-' + uuid();
        }
        ws.lastSignature = signature;
        if (!ws.submissionId)
            ws.submissionId = uuid();
        for (var j = 0; j < ws.plans.length; j += 1) {
            if (!at(ws.plans, j).id)
                at(ws.plans, j).id = 'plan-' + uuid();
        }
    }
    // -------------------------------------------------------------------------
    // Download + receipt
    // -------------------------------------------------------------------------
    function triggerDownload(filename, href) {
        var anchor = doc.createElement('a');
        anchor.href = href;
        anchor.download = filename;
        anchor.rel = 'noopener';
        anchor.style.display = 'none';
        doc.body.appendChild(anchor);
        anchor.click();
        doc.body.removeChild(anchor);
    }
    function downloadFile(filename, content, mime) {
        var BlobCtor = win.Blob;
        var URLCtor = win.URL || win.webkitURL;
        if (BlobCtor && URLCtor && typeof URLCtor.createObjectURL === 'function') {
            var blob = new BlobCtor([content], { type: mime });
            var url = URLCtor.createObjectURL(blob);
            triggerDownload(filename, url);
            win.setTimeout(function () {
                try {
                    URLCtor.revokeObjectURL(url);
                }
                catch (error) { }
            }, 4000);
            return;
        }
        triggerDownload(filename, 'data:' + mime + ';charset=utf-8,' + encodeURIComponent(content));
    }
    function collectCss() {
        var css = '';
        var styles = doc.querySelectorAll('style');
        for (var i = 0; i < styles.length; i += 1)
            css += txt(at(styles, i).textContent);
        return css;
    }
    // -------------------------------------------------------------------------
    // Export flow
    // -------------------------------------------------------------------------
    function setExporting(active) {
        exporting = active;
        var button = app ? app.querySelector('[data-act="save"]') : null;
        if (!button)
            return;
        button.disabled = active;
        setText(button, active ? '保存中…' : '保存');
    }
    /** A readable file-name part; Chinese names are kept, path characters are not. */
    function safeFilePart(value) {
        var part = trim(value)
            .replace(/[\u0000-\u001f\u007f\\/:*?"<>|]/g, ' ')
            .replace(/\s+/g, ' ')
            .trim()
            .replace(/^\.+/, '')
            .trim()
            .slice(0, 32);
        return part;
    }
    /** 项目名称_负责人: the part the recipient reads in a chat list of files. */
    function fileSubject(ws) {
        var name = trim(ws.isNew ? ws.identity.name : (ws.input ? ws.input.name : ''));
        var owner = trim(ws.isNew ? ws.identity.owner : (ws.input ? ws.input.owner : ''));
        var pocId = trim(ws.isNew ? ws.identity.pocId : (ws.input ? ws.input.pocId : ''));
        var subjectName = safeFilePart(name) || safeFilePart(pocId) || '未命名项目';
        var subjectOwner = safeFilePart(owner) || '未填负责人';
        return subjectName + '_' + subjectOwner;
    }
    function savedFileName(ws) {
        var label = intent === 'new' ? '新建项目' : '记录进展';
        return fileSubject(ws) + '_' + label + '_' + today + '.html';
    }
    /**
     * The closing script tag, built from a char code on purpose.
     *
     * Bundlers constant-fold adjacent string literals, which would put a literal
     * closing tag in THIS script and end the Host's own script element early.
     */
    var CLOSE_SCRIPT_TAG = '<' + String.fromCharCode(47) + 'script>';
    /**
     * The file handed back, which is the SAME form filled in.
     *
     * It carries three things: the stylesheet and the page script (so it opens as
     * an editable form again), the display input plus a `draft` snapshot (so the
     * colleague's own answers come back), and the inert `poc-return-data` block
     * the submission skill reads. One file replaces the earlier form + receipt
     * pair: forwarding a saved form is the whole workflow.
     */
    function buildSavedFormHtml(payload) {
        var css = collectCss();
        var scriptNode = doc.getElementById('poc-form-script');
        var source = scriptNode ? txt(scriptNode.textContent) : '';
        if (trim(source) === '')
            throw new Error('页面里缺少表单脚本，无法保存；请重新导出表单。');
        var subject = state.workspaces.length === 1 ? fileSubject(activeWorkspace()) : '';
        var title = subject === '' ? (intent === 'new' ? '新建项目' : '记录进展') : subject;
        var input = {
            intent: intent,
            today: today,
            form_id: formId,
            exported_at: exportedAt,
            projects: inputRaw && Array.isArray(inputRaw.projects) ? inputRaw.projects : [],
            // The dossier travels with the saved file. Without it, re-opening a saved
            // form would show an empty second page — the colleague would lose the
            // project context exactly when they are correcting what they wrote.
            dossier: dossier,
            enums: inputRaw && inputRaw.enums ? inputRaw.enums : enums,
            draft: serializeState(),
        };
        var parts = [];
        parts.push('<!DOCTYPE html>');
        parts.push('<html lang="zh-CN">');
        parts.push('<head>');
        parts.push('<meta charset="UTF-8">');
        parts.push('<meta name="viewport" content="width=device-width, initial-scale=1">');
        parts.push('<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; script-src \'unsafe-inline\'; style-src \'unsafe-inline\'; form-action \'none\'; base-uri \'none\'">');
        parts.push('<title>' + escapeHtml(title) + '</title>');
        parts.push('<style>' + css + '</style>');
        parts.push('</head>');
        parts.push('<body>');
        parts.push('<main id="app" class="rp-app"></main>');
        parts.push('<noscript>请用启用了 JavaScript 的浏览器打开这份文件。无需联网。</noscript>');
        parts.push('<script type="application/json" id="poc-report-input">' + scriptSafe(JSON.stringify(input)) + CLOSE_SCRIPT_TAG);
        parts.push('<' + 'script id="poc-form-script">' + source.split('</' + 'script').join('<\\/' + 'script') + CLOSE_SCRIPT_TAG);
        parts.push('<' + 'script type="application/json" id="poc-return-data">' + scriptSafe(JSON.stringify(payload)) + CLOSE_SCRIPT_TAG);
        parts.push('</body>');
        parts.push('</html>');
        return parts.join('\n');
    }
    function doExport(included, skipped) {
        if (exporting)
            return;
        setExporting(true);
        justExported = false;
        for (var i = 0; i < included.length; i += 1)
            rotateIdsIfChanged(at(included, i));
        var payload = buildPayload(included);
        var html = buildSavedFormHtml(payload);
        var target = included.length === 1 ? at(included, 0) : activeWorkspace();
        var name = included.length === 1 ? savedFileName(target) : '记录进展_' + included.length + '个项目_' + today + '.html';
        downloadFile(name, html, 'text/html');
        toast('已保存到表单文件；把这份文件发回即可。');
        saveDraftNow();
        justExported = true;
        updateBar();
        win.setTimeout(function () {
            setExporting(false);
            justExported = false;
            updateBar();
        }, 900);
    }
    function runExport() {
        if (exporting)
            return;
        var included = [];
        var skipped = [];
        for (var i = 0; i < state.workspaces.length; i += 1) {
            if (intent === 'new' || touched(at(state.workspaces, i)))
                included.push(at(state.workspaces, i));
            else
                skipped.push(at(state.workspaces, i));
        }
        if (!included.length) {
            toast('还没有填写任何内容，先填写后再保存。');
            return;
        }
        var invalid = null;
        for (var j = 0; j < included.length; j += 1) {
            var issues = validateWorkspace(at(included, j));
            if (issues.length) {
                invalid = { ws: at(included, j), issues: issues };
                break;
            }
        }
        if (invalid) {
            // Jump to the first gap instead of showing the preview: a modal would cover
            // the field the colleague has to fill in.
            if (invalid.ws.index !== state.active) {
                state.active = invalid.ws.index;
                renderPage();
            }
            applyIssues(invalid.issues);
            updateBar();
            toast('还差 ' + invalid.issues.length + ' 项：' + at(invalid.issues, 0).message);
            return;
        }
        if (skipped.length) {
            openModal('confirm-skip', null, skipped, function (confirmed) {
                doExport(included, confirmed);
            });
            return;
        }
        doExport(included, []);
    }
    /**
     * The pre-save check: what this round will write, in words.
     *
     * The colleague is about to forward a file that becomes ledger facts, so the
     * last thing before saving is a readback rather than another form.
     */
    function openPreview() {
        var ws = activeWorkspace();
        if (!ws)
            return;
        var body = el('div', '');
        function heading(text) {
            var h = el('h3', '');
            setText(h, text);
            body.appendChild(h);
        }
        function list(rows) {
            var ul = el('ul', '');
            for (var i = 0; i < rows.length; i += 1) {
                var li = el('li', '');
                var k = el('span', 'rp-k');
                setText(k, at(rows, i)[0]);
                var v = el('span', 'rp-v');
                setText(v, at(rows, i)[1]);
                li.appendChild(k);
                li.appendChild(v);
                ul.appendChild(li);
            }
            body.appendChild(ul);
        }
        heading('本轮概况');
        list([
            ['日期', trim(ws.roundDate) || '—'],
            ['类型', trim(ws.roundType) || '—'],
            ['这一次什么变了', roundChangeOf(ws) || '—'],
        ]);
        heading(ws.isNew ? '立项信息' : '上轮计划反馈');
        if (ws.isNew) {
            list([
                ['项目编号', trim(ws.identity.pocId) || '—'],
                ['项目名称', trim(ws.identity.name) || '—'],
                ['客户公司', trim(ws.identity.company) || '—'],
                ['负责人', trim(ws.identity.owner) || '—'],
            ]);
        }
        else {
            var rows2 = [];
            for (var i = 0; i < ws.lines.length; i += 1) {
                var line = at(ws.lines, i);
                var detail = trim(line.actual) === '' ? '（未填实际结果）' : trim(line.actual);
                rows2.push([line.planId || '计划外', (line.title || '（未命名）') + ' — ' + (trim(line.status) || '未选状态') + '\n' + detail]);
            }
            if (!rows2.length)
                rows2.push(['—', '（还没有填写任何工作项）']);
            list(rows2);
        }
        heading('下一轮计划');
        if (ws.plansChoice === 'none')
            list([['—', '已明确：暂无下一步']]);
        else if (!ws.plans.length)
            list([['—', '（还没有安排计划）']]);
        else {
            var rows3 = [];
            for (var p = 0; p < ws.plans.length; p += 1) {
                var plan = at(ws.plans, p);
                rows3.push([trim(plan.owner) || '—', (trim(plan.goal) || '（未填）') + ' · 截止 ' + (trim(plan.deadline) || '—')]);
            }
            list(rows3);
        }
        var notes = [];
        for (var s = 0; s < STAGES.length; s += 1) {
            var stage = at(STAGES, s);
            var value = trim(ws.stageNotes[stage]);
            if (value !== '')
                notes.push([stage, value.slice(0, 80) + (value.length > 80 ? '…' : '')]);
        }
        if (notes.length) {
            heading('其他阶段补充事实');
            list(notes);
        }
        openModal('preview', body, [], null);
    }
    function removePlan(ws, key) {
        for (var i = 0; i < ws.plans.length; i += 1) {
            if (at(ws.plans, i).key === key) {
                ws.plans.splice(i, 1);
                return;
            }
        }
    }
    // -------------------------------------------------------------------------
    // Event handling
    // -------------------------------------------------------------------------
    function onEdit(event) {
        var target = event.target;
        if (!target || !target.getAttribute)
            return;
        var role = dataOf(target, 'role');
        if (!role)
            return;
        var ws = activeWorkspace();
        if (!ws)
            return;
        var lineKey = dataOf(target, 'line');
        var planKey = dataOf(target, 'plan');
        if (role === 'identity') {
            var identityField = dataOf(target, 'field');
            ws.identity[identityField] = target.value;
        }
        else if (role === 'gate0') {
            var gateField = dataOf(target, 'field');
            if (gateField === 'techOwner')
                ws.identity.techOwner = target.value;
            else
                ws.gate0[gateField] = target.value;
        }
        else if (role === 'round') {
            var roundField = dataOf(target, 'field');
            if (roundField === 'date')
                ws.roundDate = target.value;
            else if (roundField === 'type')
                ws.roundType = target.value;
            else if (roundField === 'change')
                ws.roundChange = target.value;
        }
        else if (role === 'stage') {
            var stage = dataOf(target, 'stage');
            if (stage === 'G0' || stage === 'G1' || stage === 'G2' || stage === 'G4') {
                ;
                ws.stageNotes[stage] = target.value;
                var counter = app.querySelector('#rp-stage-count');
                setText(counter, target.value.length + ' / 2000 字');
                autosizeBox(target);
            }
        }
        else if (role === 'line-title') {
            var titleLine = findLine(ws, lineKey);
            if (titleLine)
                titleLine.title = target.value;
        }
        else if (role === 'line-actual') {
            var actualLine = findLine(ws, lineKey);
            if (actualLine)
                actualLine.actual = target.value;
            autosizeBox(target);
        }
        else if (role === 'customer-synced') {
            var syncedLine = findLine(ws, lineKey);
            if (syncedLine)
                syncedLine.customerSynced = target.value;
        }
        else if (role === 'customer-feedback') {
            var feedbackLine = findLine(ws, lineKey);
            if (feedbackLine)
                feedbackLine.customerFeedback = target.value;
            autosizeBox(target);
        }
        else if (role === 'ev-title') {
            var evLine = findLine(ws, lineKey);
            if (evLine) {
                var ev = findEvidence(evLine, dataOf(target, 'ev'));
                if (ev)
                    ev.title = target.value;
            }
        }
        else if (role === 'ev-link') {
            var linkLine = findLine(ws, lineKey);
            if (linkLine) {
                var linkEv = findEvidence(linkLine, dataOf(target, 'ev'));
                if (linkEv)
                    linkEv.link = target.value;
            }
        }
        else if (role === 'ev-type') {
            var typeLine = findLine(ws, lineKey);
            if (typeLine) {
                var typeEv = findEvidence(typeLine, dataOf(target, 'ev'));
                if (typeEv)
                    typeEv.type = target.value;
            }
        }
        else if (role === 'plan-goal' || role === 'plan-owner' || role === 'plan-deadline') {
            var plan = findPlan(ws, planKey);
            if (plan) {
                if (role === 'plan-goal')
                    plan.goal = target.value;
                else if (role === 'plan-owner')
                    plan.owner = target.value;
                else
                    plan.deadline = target.value;
            }
        }
        else if (role === 'no-progress') {
            ws.noProgress = target.checked === true;
            var noop = target.parentNode;
            if (noop && noop.setAttribute) {
                if (ws.noProgress)
                    noop.setAttribute('data-n', '1');
                else
                    noop.removeAttribute('data-n');
            }
            var change = app.querySelector('[data-role="round"][data-field="change"]');
            if (change) {
                change.disabled = ws.noProgress;
                change.value = ws.noProgress ? '无实质进展' : ws.roundChange;
            }
        }
        else {
            return;
        }
        var box = target;
        while (box && box !== app) {
            var cls = String(box.className || '');
            if (cls.indexOf('rp-f') >= 0 || cls.indexOf('rp-box') >= 0 || cls.indexOf('rp-select') >= 0)
                break;
            box = box.parentNode;
        }
        clearFieldError(box);
        scheduleSave();
        updateBarSoon();
    }
    /** Grow a textarea to its content; the page never scrolls inside one. */
    function autosizeBox(target) {
        if (!target || target.tagName !== 'TEXTAREA')
            return;
        target.style.height = 'auto';
        target.style.height = Math.max(24, target.scrollHeight) + 'px';
    }
    function autosizeAll() {
        var areas = app.querySelectorAll('textarea');
        for (var i = 0; i < areas.length; i += 1)
            autosizeBox(at(areas, i));
    }
    function onClick(event) {
        var actionNode = event.target;
        while (actionNode && actionNode !== app) {
            if (actionNode.nodeType === 1 && actionNode.getAttribute) {
                var act = actionNode.getAttribute('data-act');
                if (act)
                    break;
                var role = actionNode.getAttribute('data-role');
                if (role === 'line-status' || role === 'plans-choice' || role === 'no-progress')
                    break;
            }
            actionNode = actionNode.parentNode;
        }
        if (!actionNode || actionNode === app)
            return;
        var ws = activeWorkspace();
        if (!ws)
            return;
        var actRole = dataOf(actionNode, 'role');
        if (actRole === 'line-status') {
            event.preventDefault();
            var statusLine = findLine(ws, dataOf(actionNode, 'line'));
            if (!statusLine)
                return;
            statusLine.status = dataOf(actionNode, 'value');
            var seg = actionNode.parentNode;
            if (seg) {
                var siblings = seg.querySelectorAll('button');
                for (var i = 0; i < siblings.length; i += 1) {
                    at(siblings, i).setAttribute('aria-pressed', dataOf(at(siblings, i), 'value') === statusLine.status ? 'true' : 'false');
                }
            }
            clearFieldError(seg);
            scheduleSave();
            updateBarSoon();
            return;
        }
        if (actRole === 'plans-choice') {
            event.preventDefault();
            var choice = dataOf(actionNode, 'value');
            var nextChoice = choice === 'has' ? 'has' : 'none';
            // Re-clicking the active choice must not add a row: the buttons are a
            // radio group, and a stray extra plan would arrive as a required field the
            // colleague never asked for.
            if (ws.plansChoice === nextChoice)
                return;
            ws.plansChoice = nextChoice;
            if (nextChoice === 'has' && ws.plans.length === 0)
                ws.plans.push(makePlan(ws));
            renderPage();
            scheduleSave();
            return;
        }
        if (actRole === 'no-progress') {
            // The change event handles the checkbox itself.
            return;
        }
        var action = dataOf(actionNode, 'act');
        if (action === 'screen') {
            event.preventDefault();
            var target = Number(dataOf(actionNode, 'n'));
            if (target === 1 || target === 2)
                setScreen(target);
            return;
        }
        if (action === 'stage-toggle') {
            event.preventDefault();
            ws.stageOpen = !ws.stageOpen;
            var acc = app.querySelector('#rp-stage-acc');
            if (acc) {
                acc.setAttribute('data-open', ws.stageOpen ? '1' : '0');
                actionNode.setAttribute('aria-expanded', ws.stageOpen ? 'true' : 'false');
            }
            scheduleSave();
            return;
        }
        if (action === 'stage-tab') {
            event.preventDefault();
            var next = dataOf(actionNode, 'stage');
            if (next !== 'G0' && next !== 'G1' && next !== 'G2' && next !== 'G4')
                return;
            ws.stageTab = next;
            renderPage();
            scheduleSave();
            return;
        }
        if (action === 'open-line') {
            event.preventDefault();
            var openKey = dataOf(actionNode, 'line');
            ws.openLines[openKey] = true;
            var openLine = findLine(ws, openKey);
            // Opening a line with no evidence row yet gives it one, so the first input
            // the colleague sees is a place to type rather than an empty list.
            if (openLine && dataOf(actionNode, 'part') === 'evidence' && !openLine.evidence.length) {
                openLine.evidence.push(makeEvidence(ws));
            }
            renderPage();
            var focusTarget = app.querySelector('[data-line="' + openKey + '"] textarea');
            if (focusTarget && typeof focusTarget.focus === 'function')
                focusTarget.focus();
            scheduleSave();
            return;
        }
        if (action === 'close-line') {
            event.preventDefault();
            ws.openLines[dataOf(actionNode, 'line')] = false;
            renderPage();
            scheduleSave();
            return;
        }
        if (action === 'add-line') {
            event.preventDefault();
            var extra = makeExtraLine(ws);
            ws.openLines[extra.key] = true;
            ws.lines.push(extra);
            renderPage();
            var areas = app.querySelectorAll('[data-line="' + extra.key + '"] textarea');
            if (areas.length) {
                var first = at(areas, 0);
                if (typeof first.scrollIntoView === 'function')
                    first.scrollIntoView({ behavior: 'smooth', block: 'center' });
                if (typeof first.focus === 'function')
                    first.focus();
            }
            scheduleSave();
            return;
        }
        if (action === 'line-del') {
            event.preventDefault();
            var delKey = dataOf(actionNode, 'line');
            for (var i = 0; i < ws.lines.length; i += 1) {
                if (at(ws.lines, i).key === delKey && at(ws.lines, i).editableTitle) {
                    ws.lines.splice(i, 1);
                    break;
                }
            }
            delete ws.openLines[delKey];
            renderPage();
            scheduleSave();
            return;
        }
        if (action === 'ev-add') {
            event.preventDefault();
            var evLine2 = findLine(ws, dataOf(actionNode, 'line'));
            if (!evLine2)
                return;
            evLine2.evidence.push(makeEvidence(ws));
            renderPage();
            var inputs = app.querySelectorAll('[data-line="' + evLine2.key + '"] .rp-evrow input');
            if (inputs.length) {
                var last = at(inputs, inputs.length - 1);
                if (typeof last.focus === 'function')
                    last.focus();
            }
            scheduleSave();
            return;
        }
        if (action === 'ev-del') {
            event.preventDefault();
            var evLine3 = findLine(ws, dataOf(actionNode, 'line'));
            if (!evLine3)
                return;
            var evKey = dataOf(actionNode, 'ev');
            for (var j = 0; j < evLine3.evidence.length; j += 1) {
                if (at(evLine3.evidence, j).key === evKey) {
                    evLine3.evidence.splice(j, 1);
                    break;
                }
            }
            if (!evLine3.evidence.length)
                evLine3.evidence.push(makeEvidence(ws));
            renderPage();
            scheduleSave();
            return;
        }
        if (action === 'pick') {
            event.preventDefault();
            var pickLine = findLine(ws, dataOf(actionNode, 'line'));
            if (!pickLine)
                return;
            var kind = dataOf(actionNode, 'kind');
            var id = dataOf(actionNode, 'id');
            var list = kind === 'scn' ? pickLine.scenarioIds : pickLine.criteriaIds;
            var position = list.indexOf(id);
            if (position >= 0)
                list.splice(position, 1);
            else
                list.push(id);
            actionNode.setAttribute('aria-pressed', position >= 0 ? 'false' : 'true');
            var chosen = position < 0;
            var kids = actionNode.childNodes;
            for (var k = 0; k < kids.length; k += 1) {
                if (kids[k].nodeType === 1 && kids[k].tagName === 'svg') {
                    actionNode.replaceChild(svgIcon(chosen ? 'check' : 'square', 11), kids[k]);
                    break;
                }
            }
            var mini = app.querySelector('[data-line="' + pickLine.key + '"] .rp-mini');
            scheduleSave();
            updateBarSoon();
            return;
        }
        if (action === 'add-plan') {
            event.preventDefault();
            ws.plans.push(makePlan(ws));
            renderPage();
            var goals = app.querySelectorAll('[data-role="plan-goal"]');
            if (goals.length) {
                var lastGoal = at(goals, goals.length - 1);
                if (typeof lastGoal.focus === 'function')
                    lastGoal.focus();
            }
            scheduleSave();
            return;
        }
        if (action === 'plan-remove') {
            event.preventDefault();
            removePlan(ws, dataOf(actionNode, 'plan'));
            renderPage();
            scheduleSave();
            return;
        }
        if (action === 'preview') {
            event.preventDefault();
            openPreview();
            return;
        }
        if (action === 'save') {
            event.preventDefault();
            runExport();
            return;
        }
        if (action === 'reset-draft') {
            event.preventDefault();
            resetDraft();
            return;
        }
        if (action === 'dismiss-notice') {
            event.preventDefault();
            var id2 = dataOf(actionNode, 'id');
            var kept = [];
            for (var m = 0; m < notices.length; m += 1) {
                if (at(notices, m).id !== id2)
                    kept.push(at(notices, m));
            }
            notices = kept;
            renderNotices();
            return;
        }
    }
    function onKeydown(event) {
        if (modalNode && !modalNode.hidden) {
            if (event.key === 'Escape') {
                closeModal();
                event.preventDefault();
                return;
            }
            if (event.key === 'Tab') {
                var focusables = modalNode.querySelectorAll('button');
                if (!focusables.length)
                    return;
                var first = at(focusables, 0);
                var last = at(focusables, focusables.length - 1);
                if (event.shiftKey && doc.activeElement === first) {
                    last.focus();
                    event.preventDefault();
                }
                else if (!event.shiftKey && doc.activeElement === last) {
                    first.focus();
                    event.preventDefault();
                }
                return;
            }
        }
        var tab = closestAttr(event.target, 'data-tab');
        if (!tab)
            return;
        if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight')
            return;
        var active = Number(dataOf(tab, 'tab'));
        var next = event.key === 'ArrowRight' ? active + 1 : active - 1;
        if (next < 0)
            next = state.workspaces.length - 1;
        if (next >= state.workspaces.length)
            next = 0;
        var nextTab = app.querySelector('[data-tab="' + next + '"]');
        if (nextTab && typeof nextTab.focus === 'function')
            nextTab.focus();
        event.preventDefault();
    }
    // -------------------------------------------------------------------------
    // Boot
    // -------------------------------------------------------------------------
    function renderFatal(message) {
        if (!app) {
            app = doc.getElementById('app');
            if (!app)
                return;
        }
        clearNode(app);
        var box = el('div', 'rp-fatal');
        addText(box, '表单无法显示：' + message);
        app.appendChild(box);
    }
    function attachListeners() {
        app.addEventListener('click', onClick);
        app.addEventListener('input', onEdit);
        app.addEventListener('change', onEdit);
        doc.addEventListener('keydown', onKeydown);
        // A colleague may close the tab or switch apps right after typing. Flush the
        // draft on the last reliable moments so the debounce cannot lose the work.
        doc.addEventListener('visibilitychange', function () {
            if (doc.visibilityState === 'hidden')
                saveDraftNow();
        });
        win.addEventListener('pagehide', saveDraftNow);
        win.addEventListener('beforeunload', saveDraftNow);
    }
    function boot() {
        app = doc.getElementById('app');
        if (!app) {
            renderFatal('页面缺少 <main id="app"> 容器。');
            return;
        }
        var raw = parseInput();
        inputRaw = raw;
        normalizeData(raw);
        state.workspaces = makeWorkspaces();
        storageOk = probeStorage();
        if (storageOk)
            storageKey = 'poc-report-draft:' + formId.replace(/[^A-Za-z0-9_.:-]/g, '_');
        var restored = loadDraft();
        if (!restored && raw.draft)
            restored = loadSavedDraft(raw.draft);
        if (restored)
            pushNotice('restored', '已恢复这份文件里上次填写的内容，可以继续修改后保存。', false);
        if (!storageOk)
            pushNotice('storage', '浏览器没有可用的本地存储，草稿不会自动保存；请填完后及时点「保存」。', true);
        ensureChrome();
        attachListeners();
        renderPage();
        autosizeAll();
    }
    function start() {
        if (booted)
            return;
        booted = true;
        try {
            boot();
        }
        catch (error) {
            renderFatal(messageOf(error));
        }
    }
    if (doc.getElementById('app'))
        start();
    else if (doc.readyState === 'loading')
        doc.addEventListener('DOMContentLoaded', start);
    else
        start();
}
/**
 * The page script, ready to embed inside a script element.
 *
 * `reportPage` is serialised rather than hand-written as a string so that
 * TypeScript checks the browser code and a typo cannot silently ship as a blank
 * page. The wrapper is an IIFE: the embedded script gets no globals, and the
 * function's own `'use strict'` keeps accidental globals out.
 */
export const REPORT_PAGE_SCRIPT = '(' + reportPage.toString() + ')()';
