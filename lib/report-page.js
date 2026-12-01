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
    var state = { active: 0, workspaces: [] };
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
    function normalizeData(raw) {
        intent = raw.intent === 'progress' ? 'progress' : 'new';
        today = isCalendarDate(txt(raw.today)) ? txt(raw.today) : localToday();
        formId = trim(raw.form_id) || 'draft-' + today;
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
            pushNotice('storage', '浏览器没有可用的本地存储，草稿无法自动保存；请填完后及时生成回传文件。', true);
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
        for (var k = 0; k < extras.length && k < 100; k += 1) {
            var extra = makeExtraLine(ws);
            applyLineFields(ws, extra, at(extras, k));
            ws.lines.push(extra);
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
        app.insertBefore(box, app.firstChild);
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
    function ensureChrome() {
        toastNode = el('div', 'rp-toast');
        toastNode.hidden = true;
        toastNode.setAttribute('role', 'status');
        toastNode.setAttribute('aria-live', 'polite');
        doc.body.appendChild(toastNode);
        modalNode = el('div', 'rp-modal');
        modalNode.hidden = true;
        var card = el('div', 'rp-modal-card');
        card.setAttribute('role', 'dialog');
        card.setAttribute('aria-modal', 'true');
        card.setAttribute('aria-labelledby', 'rp-modal-title');
        var title = el('h2', '');
        title.id = 'rp-modal-title';
        setText(title, '还有项目没有填写');
        var body = el('p', '');
        setText(body, '下面这些项目本次没有任何填写，不会包含在回传文件里。你可以返回补填，或确认跳过。');
        modalList = el('ul', 'rp-modal-list');
        var actions = el('div', 'rp-modal-actions');
        modalCancel = el('button', 'rp-btn');
        modalCancel.type = 'button';
        setText(modalCancel, '返回填写');
        modalConfirm = el('button', 'rp-btn rp-btn-primary');
        modalConfirm.type = 'button';
        setText(modalConfirm, '跳过这些项目，继续');
        actions.appendChild(modalCancel);
        actions.appendChild(modalConfirm);
        card.appendChild(title);
        card.appendChild(body);
        card.appendChild(modalList);
        card.appendChild(actions);
        modalNode.appendChild(card);
        doc.body.appendChild(modalNode);
        modalCancel.addEventListener('click', function () {
            var skipped = pendingConfirm ? pendingConfirm.skipped : [];
            closeModal();
            if (skipped.length) {
                state.active = at(skipped, 0).index;
                renderPage();
                toast('已切换到未填写的项目。');
            }
        });
        modalConfirm.addEventListener('click', function () {
            var run = pendingConfirm ? pendingConfirm.run : null;
            closeModal();
            if (typeof run === 'function')
                run();
        });
    }
    function openModal(skipped, run) {
        if (!modalNode)
            return;
        clearNode(modalList);
        for (var i = 0; i < skipped.length; i += 1) {
            var item = el('li', '');
            var skippedWs = at(skipped, i);
            var skippedInput = skippedWs.input;
            var name = skippedInput ? (skippedInput.name || skippedInput.pocId) : '';
            setText(item, name || '未命名项目');
            modalList.appendChild(item);
        }
        pendingConfirm = { skipped: skipped, run: run };
        lastFocus = doc.activeElement;
        modalNode.hidden = false;
        modalCancel.focus();
    }
    function closeModal() {
        if (!modalNode)
            return;
        modalNode.hidden = true;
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
    function sectionShell(num, title, count) {
        var sec = el('section', 'rp-sec');
        var head = el('div', 'rp-sec-head');
        if (num !== '') {
            var badge = el('span', 'rp-sec-num');
            setText(badge, num);
            head.appendChild(badge);
        }
        var heading = el('h2', 'rp-sec-title');
        setText(heading, title);
        head.appendChild(heading);
        if (count) {
            var counter = el('span', 'rp-sec-count');
            setText(counter, count);
            head.appendChild(counter);
        }
        sec.appendChild(head);
        return sec;
    }
    function sectionNote(sec, text) {
        var note = el('p', 'rp-sec-note');
        addText(note, text);
        sec.appendChild(note);
    }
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
        }
        return box;
    }
    function renderHeader(ws) {
        var head = el('header', 'rp-head');
        var main = el('div', 'rp-head-main');
        var eyebrow = el('div', 'rp-eyebrow');
        var title = el('h1', 'rp-title');
        var meta = el('div', 'rp-meta');
        var round = el('div', 'rp-head-round');
        var big = el('div', 'rp-big');
        var small = el('div', 'rp-small');
        if (ws.isNew) {
            setText(eyebrow, '新建项目');
            setText(title, '登记一个 POC 项目');
            var metaToday = el('span', '');
            addText(metaToday, '今天 ');
            var metaDate = el('b', '');
            setText(metaDate, today);
            metaToday.appendChild(metaDate);
            var metaHint = el('span', '');
            setText(metaHint, '带 * 的为立项必填');
            meta.appendChild(metaToday);
            meta.appendChild(metaHint);
            setText(big, 'G0');
            setText(small, '立项登记');
        }
        else {
            var input = ws.input;
            setText(eyebrow, '记录进展');
            setText(title, input.name || input.pocId || '未命名项目');
            var metaId = el('span', '');
            var idNode = el('b', '');
            setText(idNode, input.pocId || '—');
            metaId.appendChild(idNode);
            meta.appendChild(metaId);
            if (input.company) {
                var metaCompany = el('span', '');
                setText(metaCompany, input.company);
                meta.appendChild(metaCompany);
            }
            var metaStage = el('span', '');
            var stageNode = el('b', '');
            setText(stageNode, input.stage || '阶段未填');
            metaStage.appendChild(stageNode);
            addText(metaStage, ' · ' + (input.status || '状态未填'));
            meta.appendChild(metaStage);
            var metaOwner = el('span', '');
            addText(metaOwner, '负责人 ');
            var ownerNode = el('b', '');
            setText(ownerNode, input.owner || '—');
            metaOwner.appendChild(ownerNode);
            meta.appendChild(metaOwner);
            if (input.previousDate) {
                var metaPrev = el('span', '');
                setText(metaPrev, '上次进展 ' + input.previousDate);
                meta.appendChild(metaPrev);
            }
            var nextRound = (Number.isFinite(input.roundCount) ? input.roundCount : 0) + 1;
            setText(big, String(nextRound));
            setText(small, '第几次进展');
        }
        main.appendChild(eyebrow);
        main.appendChild(title);
        main.appendChild(meta);
        round.appendChild(big);
        round.appendChild(small);
        head.appendChild(main);
        head.appendChild(round);
        return head;
    }
    function renderTabs() {
        var nav = el('nav', 'rp-tabs');
        nav.setAttribute('role', 'tablist');
        nav.setAttribute('aria-label', '选择要填写的项目');
        for (var i = 0; i < state.workspaces.length; i += 1) {
            var ws = at(state.workspaces, i);
            var button = el('button', 'rp-tab');
            button.type = 'button';
            button.setAttribute('role', 'tab');
            button.setAttribute('data-tab', String(i));
            button.setAttribute('aria-selected', i === state.active ? 'true' : 'false');
            button.id = 'rp-tab-' + i;
            var name = el('span', '');
            var input = ws.input;
            setText(name, input.name || input.pocId || '未命名');
            var idNode = el('span', 'rp-tab-id');
            setText(idNode, input.pocId || '');
            var dot = el('span', 'rp-tab-dot');
            dot.setAttribute('data-filled', touched(ws) ? 'true' : 'false');
            button.appendChild(dot);
            button.appendChild(name);
            button.appendChild(idNode);
            nav.appendChild(button);
        }
        return nav;
    }
    function renderRoundStrip(ws) {
        var box = el('div', 'rp-roundbar');
        var grid = el('div', 'rp-grid-3');
        var dateInput = mkDate(ws.roundDate);
        dateInput.setAttribute('data-role', 'round');
        dateInput.setAttribute('data-field', 'date');
        grid.appendChild(wrapField('round:date', '本轮日期', true, dateInput, ''));
        var typeSelect = mkSelect(enums.type, ws.roundType, '— 未选 —');
        typeSelect.setAttribute('data-role', 'round');
        typeSelect.setAttribute('data-field', 'type');
        grid.appendChild(wrapField('round:type', '类型', true, typeSelect, ''));
        var changeSelect = mkSelect(enums.change, ws.noProgress ? '无实质进展' : ws.roundChange, '— 未选 —');
        changeSelect.setAttribute('data-role', 'round');
        changeSelect.setAttribute('data-field', 'change');
        if (ws.noProgress)
            changeSelect.disabled = true;
        grid.appendChild(wrapField('round:change', '这一次什么变了', true, changeSelect, ''));
        box.appendChild(grid);
        return box;
    }
    function renderStatusField(ws, line, visibleLabel) {
        var wrap = el('div', 'rp-f rp-statusf');
        var id = idFor('line:' + line.key + ':status');
        var label = el('span', visibleLabel ? 'rp-mini-label' : 'rp-sr');
        label.id = id + '-label';
        addText(label, '完成情况');
        if (visibleLabel) {
            var req = el('span', 'rp-req');
            setText(req, '*');
            label.appendChild(req);
        }
        var seg = el('div', 'rp-seg');
        seg.setAttribute('role', 'group');
        seg.setAttribute('aria-labelledby', id + '-label');
        seg.setAttribute('aria-describedby', id + '-err');
        for (var i = 0; i < enums.status.length; i += 1) {
            var value = at(enums.status, i);
            var button = el('button', '');
            button.type = 'button';
            button.setAttribute('data-role', 'line-status');
            button.setAttribute('data-line', line.key);
            button.setAttribute('data-value', value);
            button.setAttribute('data-k', statusTone(value));
            button.setAttribute('aria-pressed', line.status === value ? 'true' : 'false');
            setText(button, value);
            seg.appendChild(button);
        }
        wrap.appendChild(label);
        wrap.appendChild(seg);
        var err = el('p', 'rp-err');
        err.id = id + '-err';
        wrap.appendChild(err);
        registerRef('line:' + line.key + ':status', wrap);
        return wrap;
    }
    function renderEvidenceRow(ws, line, ev) {
        var field = el('div', 'rp-f rp-ev-field');
        var row = el('div', 'rp-ev-row');
        var title = mkInput(ev.title, '证据名称，如「压测报告」', 500);
        title.setAttribute('data-role', 'ev-title');
        title.setAttribute('data-line', line.key);
        title.setAttribute('data-ev', ev.key);
        title.setAttribute('aria-label', '证据名称');
        row.appendChild(title);
        var link = mkInput(ev.link, '链接（可空）', 1000);
        link.setAttribute('data-role', 'ev-link');
        link.setAttribute('data-line', line.key);
        link.setAttribute('data-ev', ev.key);
        link.setAttribute('aria-label', '证据链接（可空）');
        row.appendChild(link);
        var type = mkSelect(enums.evidence, ev.type, '类型');
        type.className = 'rp-select rp-ev-type';
        type.setAttribute('data-role', 'ev-type');
        type.setAttribute('data-line', line.key);
        type.setAttribute('data-ev', ev.key);
        type.setAttribute('aria-label', '证据类型（可空）');
        row.appendChild(type);
        var remove = el('button', 'rp-del');
        remove.type = 'button';
        remove.setAttribute('data-act', 'ev-remove');
        remove.setAttribute('data-line', line.key);
        remove.setAttribute('data-ev', ev.key);
        remove.setAttribute('aria-label', '删除这条证据');
        setText(remove, '×');
        row.appendChild(remove);
        field.appendChild(row);
        var err = el('p', 'rp-err');
        err.id = idFor('line:' + line.key + ':evidence:' + ev.key + ':title') + '-err';
        field.appendChild(err);
        registerRef('line:' + line.key + ':evidence:' + ev.key + ':title', field);
        return field;
    }
    function renderEvidenceSection(ws, line) {
        var box = el('div', 'rp-ev');
        var bar = el('div', 'rp-ev-bar');
        var count = el('span', 'rp-ev-count');
        count.setAttribute('data-ev-count', '');
        bar.appendChild(count);
        var toggle = el('button', 'rp-ev-toggle');
        toggle.type = 'button';
        toggle.setAttribute('data-act', 'ev-toggle');
        toggle.setAttribute('data-line', line.key);
        toggle.setAttribute('aria-expanded', 'false');
        bar.appendChild(toggle);
        box.appendChild(bar);
        var list = el('div', 'rp-ev-list');
        list.setAttribute('data-open', 'false');
        list.setAttribute('data-ev-list', '');
        for (var i = 0; i < line.evidence.length; i += 1) {
            list.appendChild(renderEvidenceRow(ws, line, at(line.evidence, i)));
        }
        var add = el('button', 'rp-ev-add');
        add.type = 'button';
        add.setAttribute('data-act', 'ev-add');
        add.setAttribute('data-line', line.key);
        setText(add, '＋ 再加一条证据');
        list.appendChild(add);
        box.appendChild(list);
        updateEvidenceUI(line, box);
        return box;
    }
    function updateEvidenceUI(line, box) {
        if (!box)
            return;
        var count = box.querySelector('[data-ev-count]');
        var toggle = box.querySelector('[data-act="ev-toggle"]');
        var filled = 0;
        for (var i = 0; i < line.evidence.length; i += 1) {
            if (evidenceHasContent(at(line.evidence, i)))
                filled += 1;
        }
        if (count) {
            setText(count, filled ? '证据 ' + filled + ' 条' : '还没有证据');
            count.className = 'rp-ev-count' + (filled ? ' has' : '');
        }
        if (toggle)
            setText(toggle, filled ? '查看 / 编辑' : '＋ 添加证据');
    }
    function renderLineExtras(ws, line) {
        var details = el('details', 'rp-more');
        var summary = el('summary', '');
        setText(summary, '可选：客户反馈 / 场景与指标 / 完成度');
        details.appendChild(summary);
        var body = el('div', 'rp-more-body');
        var grid = el('div', 'rp-grid-2');
        var synced = mkInput(line.customerSynced, '和谁同步的', 500);
        synced.setAttribute('data-role', 'line-customer');
        synced.setAttribute('data-field', 'synced');
        synced.setAttribute('data-line', line.key);
        grid.appendChild(wrapField('line:' + line.key + ':customerSynced', '同步对象', false, synced, ''));
        var completion = mkSelect(enums.completion, line.completion, '— 未填 —');
        completion.setAttribute('data-role', 'line-completion');
        completion.setAttribute('data-line', line.key);
        grid.appendChild(wrapField('line:' + line.key + ':completion', '完成度', false, completion, ''));
        body.appendChild(grid);
        var feedback = mkArea(line.customerFeedback, '照原样记，不要替他判断认可不认可', 2);
        feedback.setAttribute('data-role', 'line-customer');
        feedback.setAttribute('data-field', 'feedback');
        feedback.setAttribute('data-line', line.key);
        body.appendChild(wrapField('line:' + line.key + ':customerFeedback', '客户原话 / 反馈', false, feedback, ''));
        if (ws.input && ws.input.scenarios.length) {
            body.appendChild(renderIdChecks('推进了哪些场景', 'line-scenario', line.key, ws.input.scenarios, line.scenarioIds, '勾选这一轮实际验证过的场景。'));
        }
        if (ws.input && ws.input.criteria.length) {
            body.appendChild(renderIdChecks('验证了哪些指标', 'line-criteria', line.key, ws.input.criteria, line.criteriaIds, '与场景相互独立：一条指标可以被验证而没有推进任何场景。'));
        }
        details.appendChild(body);
        return details;
    }
    function renderIdChecks(title, role, lineKey, values, selected, help) {
        var wrap = el('div', 'rp-f');
        var label = el('span', 'rp-mini-label');
        addText(label, title);
        wrap.appendChild(label);
        if (help) {
            var hint = el('p', 'rp-help');
            addText(hint, help);
            wrap.appendChild(hint);
        }
        var box = el('div', 'rp-checks');
        for (var i = 0; i < values.length; i += 1) {
            var value = at(values, i);
            var item = el('label', 'rp-check');
            var input = el('input', '');
            input.type = 'checkbox';
            input.setAttribute('data-role', role);
            input.setAttribute('data-line', lineKey);
            input.setAttribute('data-id', value.id);
            input.checked = selected.indexOf(value.id) >= 0;
            if (input.checked)
                item.className = 'rp-check is-on';
            item.appendChild(input);
            var text = el('span', '');
            addText(text, value.name || value.id);
            item.appendChild(text);
            if (value.id) {
                var idNode = el('span', 'rp-check-id');
                setText(idNode, value.id);
                item.appendChild(idNode);
            }
            box.appendChild(item);
        }
        wrap.appendChild(box);
        return wrap;
    }
    function updateLineIndexes() {
        var ws = activeWorkspace();
        var nodes = app.querySelectorAll('[data-idx]');
        for (var i = 0; i < nodes.length; i += 1) {
            var number = i + 1;
            setText(at(nodes, i), (number < 10 ? '0' : '') + number);
        }
    }
    function renderLineTitleField(ws, line) {
        var wrap = el('div', 'rp-f');
        var label = el('label', 'rp-sr');
        var id = idFor('line:' + line.key + ':title');
        label.setAttribute('for', id);
        label.id = id + '-label';
        addText(label, '计划外的工作');
        wrap.appendChild(label);
        var input = mkInput(line.title, '计划外做了什么，如「临时支持客户压测」', 500);
        input.id = id;
        input.setAttribute('data-role', 'line-title');
        input.setAttribute('data-line', line.key);
        input.setAttribute('aria-describedby', id + '-err');
        wrap.appendChild(input);
        var err = el('p', 'rp-err');
        err.id = id + '-err';
        wrap.appendChild(err);
        registerRef('line:' + line.key + ':title', wrap);
        return wrap;
    }
    function renderLineCard(ws, line, position, extra) {
        var article = el('article', 'rp-item');
        article.setAttribute('data-line', line.key);
        article.setAttribute('data-status', statusTone(line.status));
        var top = el('div', 'rp-item-top');
        var index = el('span', 'rp-idx');
        index.setAttribute('data-idx', '');
        setText(index, (position < 10 ? '0' : '') + position);
        top.appendChild(index);
        var titleBlock = el('div', 'rp-item-title');
        if (extra) {
            titleBlock.appendChild(renderLineTitleField(ws, line));
            var remove = el('button', 'rp-del');
            remove.type = 'button';
            remove.setAttribute('data-act', 'line-remove');
            remove.setAttribute('data-line', line.key);
            remove.setAttribute('aria-label', '删除这条计划外的工作');
            setText(remove, '×');
            top.appendChild(titleBlock);
            top.appendChild(remove);
        }
        else {
            var planText = el('div', 'rp-plan-text');
            addText(planText, line.title);
            var tag = el('span', 'rp-tag rp-tag-plan');
            setText(tag, '上轮计划');
            planText.appendChild(tag);
            titleBlock.appendChild(planText);
            var sub = el('div', 'rp-item-sub');
            var input = ws.input;
            var owner = '';
            var deadline = '';
            for (var i = 0; i < input.previousPlans.length; i += 1) {
                if (at(input.previousPlans, i).id === line.planId) {
                    owner = at(input.previousPlans, i).owner;
                    deadline = at(input.previousPlans, i).deadline;
                    break;
                }
            }
            if (owner)
                addText(sub, owner + ' · ');
            else
                addText(sub, '负责人未填 · ');
            addText(sub, '截止 ');
            var deadlineNode = el('b', '');
            setText(deadlineNode, deadline || '未填');
            sub.appendChild(deadlineNode);
            titleBlock.appendChild(sub);
            top.appendChild(titleBlock);
            top.appendChild(renderStatusField(ws, line, false));
        }
        article.appendChild(top);
        var body = el('div', 'rp-item-body');
        if (extra) {
            body.appendChild(renderStatusField(ws, line, true));
        }
        var actual = mkArea(line.actual, '做到了哪一步，卡在哪；没做完就写没做完。', 3);
        actual.setAttribute('data-role', 'line-actual');
        actual.setAttribute('data-line', line.key);
        body.appendChild(wrapField('line:' + line.key + ':actual', '实际做到什么', true, actual, ''));
        body.appendChild(renderEvidenceSection(ws, line));
        body.appendChild(renderLineExtras(ws, line));
        article.appendChild(body);
        return article;
    }
    function renderAddLineButton(label) {
        var button = el('button', 'rp-add');
        button.type = 'button';
        button.setAttribute('data-act', 'add-line');
        button.setAttribute('data-add-line', '');
        setText(button, label);
        return button;
    }
    function renderNoPlansBlock(ws) {
        var box = el('div', 'rp-roundbar');
        var note = el('p', 'rp-help');
        addText(note, '上一轮没有约定计划，所以没有需要逐项对照的承诺。可以登记这轮实际做的事，或勾选下面的「本轮无实质进展」。');
        box.appendChild(note);
        var label = el('label', 'rp-check');
        var input = el('input', '');
        input.type = 'checkbox';
        input.setAttribute('data-role', 'no-progress');
        input.checked = ws.noProgress;
        if (ws.noProgress)
            label.className = 'rp-check is-on';
        label.appendChild(input);
        var text = el('span', '');
        setText(text, '本轮无实质进展（明确记录）');
        label.appendChild(text);
        box.appendChild(label);
        return box;
    }
    function renderLinesBlock(ws, addLabel) {
        var box = el('div', '');
        var list = el('div', '');
        list.id = 'rp-lines';
        for (var i = 0; i < ws.lines.length; i += 1) {
            var line = at(ws.lines, i);
            list.appendChild(renderLineCard(ws, line, i + 1, line.editableTitle));
        }
        box.appendChild(list);
        box.appendChild(renderAddLineButton(addLabel));
        return box;
    }
    function renderProgressSection(ws) {
        var input = ws.input;
        var sec = sectionShell('1', '上次定的计划，做到什么程度了', input.previousPlans.length ? input.previousPlans.length + ' 项' : '无计划');
        sectionNote(sec, '逐项对照。没做完就写没做完，比写成「推进中」有用。');
        var general = el('p', 'rp-err rp-err-general');
        general.id = 'rp-round-error';
        sec.appendChild(general);
        registerRef('round:missing', general);
        sec.appendChild(renderRoundStrip(ws));
        if (!input.previousPlans.length)
            sec.appendChild(renderNoPlansBlock(ws));
        sec.appendChild(renderLinesBlock(ws, input.previousPlans.length ? '＋ 添加一条计划外的进展' : '＋ 添加一条进展'));
        return sec;
    }
    function renderPlanRow(ws, plan) {
        var row = el('div', 'rp-plan-row');
        var goal = mkInput(plan.goal, '要做什么', 500);
        goal.className = 'rp-input rp-plan-goal';
        goal.setAttribute('data-role', 'plan-goal');
        goal.setAttribute('data-plan', plan.key);
        row.appendChild(wrapField('plan:' + plan.key + ':goal', '要做什么', true, goal, ''));
        var owner = mkInput(plan.owner, '负责人', 120);
        owner.setAttribute('data-role', 'plan-owner');
        owner.setAttribute('data-plan', plan.key);
        row.appendChild(wrapField('plan:' + plan.key + ':owner', '负责人', true, owner, ''));
        var deadline = mkDate(plan.deadline);
        deadline.setAttribute('data-role', 'plan-deadline');
        deadline.setAttribute('data-plan', plan.key);
        row.appendChild(wrapField('plan:' + plan.key + ':deadline', '截止日期', true, deadline, ''));
        var remove = el('button', 'rp-del');
        remove.type = 'button';
        remove.setAttribute('data-act', 'plan-remove');
        remove.setAttribute('data-plan', plan.key);
        remove.setAttribute('aria-label', '删除这条计划');
        setText(remove, '×');
        row.appendChild(remove);
        return row;
    }
    function renderPlansSection(ws, asSubsection) {
        var sec = sectionShell(asSubsection ? '' : '2', '下一步计划', '会成为下次的对照项');
        sectionNote(sec, '写清楚要做什么、谁负责、什么时候交。下次会原样成为对照项。');
        var choice = el('div', 'rp-choice');
        choice.setAttribute('role', 'radiogroup');
        var options = [
            { value: 'has', title: '安排下一步计划', hint: '写清楚做什么、谁负责、什么时候交' },
            { value: 'none', title: '明确暂无下一步', hint: '不写计划也可以，下次不会拿计划对账' },
        ];
        for (var i = 0; i < options.length; i += 1) {
            var opt = at(options, i);
            var label = el('label', 'rp-choice-opt' + (ws.plansChoice === opt.value ? ' is-on' : ''));
            var input = el('input', '');
            input.type = 'radio';
            input.name = 'rp-plans-' + ws.index;
            input.value = opt.value;
            input.setAttribute('data-role', 'plans-choice');
            input.checked = ws.plansChoice === opt.value;
            label.appendChild(input);
            var title = el('span', 'rp-choice-title');
            setText(title, opt.title);
            label.appendChild(title);
            var hint = el('span', 'rp-choice-hint');
            setText(hint, opt.hint);
            label.appendChild(hint);
            choice.appendChild(label);
        }
        sec.appendChild(wrapGroup('plans:choice', '下一步计划（必选一项）', true, choice, ''));
        var list = el('div', 'rp-plan-list');
        list.id = 'rp-plans';
        for (var j = 0; j < ws.plans.length; j += 1) {
            list.appendChild(renderPlanRow(ws, at(ws.plans, j)));
        }
        sec.appendChild(list);
        var empty = el('p', 'rp-plans-empty');
        empty.setAttribute('data-plans-empty', '');
        setText(empty, '还没有计划，点下面的按钮添加一条。');
        sec.appendChild(empty);
        var add = el('button', 'rp-add');
        add.type = 'button';
        add.setAttribute('data-act', 'add-plan');
        setText(add, '＋ 再加一条计划');
        sec.appendChild(add);
        var noneNote = el('p', 'rp-help');
        noneNote.setAttribute('data-plans-none', '');
        setText(noneNote, '已明确：本次不安排下一步计划。');
        sec.appendChild(noneNote);
        var hasChoice = ws.plansChoice === 'has';
        list.hidden = !hasChoice;
        add.hidden = !hasChoice;
        empty.hidden = !hasChoice || ws.plans.length > 0;
        noneNote.hidden = ws.plansChoice !== 'none';
        return sec;
    }
    function renderStageNotes(ws) {
        var details = el('details', 'rp-opt');
        var summary = el('summary', '');
        setText(summary, '其他阶段的补充事实（选填）');
        details.appendChild(summary);
        var note = el('p', 'rp-opt-note');
        addText(note, '只记录事实，作为待审补充；不改变项目阶段，也不写 Gate 判定。所有阶段都可以按需展开。');
        details.appendChild(note);
        var body = el('div', 'rp-opt-body');
        var current = ws.input ? ws.input.stage : 'G0';
        for (var i = 0; i < STAGES.length; i += 1) {
            var stage = at(STAGES, i);
            var stageBox = el('details', 'rp-stage');
            var stageSummary = el('summary', '');
            addText(stageSummary, at(STAGE_LABELS, stage));
            if (current && current.indexOf(stage) === 0) {
                var badge = el('span', 'rp-stage-badge');
                setText(badge, '当前阶段');
                stageSummary.appendChild(badge);
            }
            stageBox.appendChild(stageSummary);
            var stageBody = el('div', 'rp-stage-body');
            var area = mkArea(at(ws.stageNotes, stage), stagePlaceholder(stage), 3);
            area.setAttribute('data-role', 'stage');
            area.setAttribute('data-stage', stage);
            area.setAttribute('aria-label', at(STAGE_LABELS, stage) + '的补充事实');
            stageBody.appendChild(area);
            stageBox.appendChild(stageBody);
            body.appendChild(stageBox);
        }
        details.appendChild(body);
        return details;
    }
    function stagePlaceholder(stage) {
        if (stage === 'G0')
            return '客户痛点、决策链、预算、竞争等事实';
        if (stage === 'G1')
            return '方案范围、指标口径、验证场景、风险等事实';
        if (stage === 'G2')
            return '验证环境、前置条件、准备情况等事实';
        return '客户结论、后续动作、里程碑等事实';
    }
    function renderOptionalRound(ws) {
        var details = el('details', 'rp-opt');
        var summary = el('summary', '');
        setText(summary, '可选：第一轮进展与下一步计划（不填也能提交）');
        details.appendChild(summary);
        var note = el('p', 'rp-opt-note');
        addText(note, '已经有客户动作就登记首轮事实；如果只是先定计划，只填下面的「下一步计划」也可以。');
        details.appendChild(note);
        var body = el('div', 'rp-opt-body');
        body.appendChild(renderRoundStrip(ws));
        body.appendChild(renderLinesBlock(ws, '＋ 添加一条工作记录'));
        body.appendChild(renderPlansSection(ws, true));
        details.appendChild(body);
        return details;
    }
    function renderIdentitySection(ws) {
        var sec = sectionShell('1', '项目身份', '');
        sectionNote(sec, '请填写立项基本信息。阶段和状态由台账维护。');
        var grid = el('div', 'rp-grid-2');
        var pocId = mkInput(ws.identity.pocId, '如 POC-2026-007', 64);
        pocId.setAttribute('data-role', 'identity');
        pocId.setAttribute('data-field', 'pocId');
        grid.appendChild(wrapField('identity:pocId', '项目编号', true, pocId, ''));
        var name = mkInput(ws.identity.name, '项目名称', 500);
        name.setAttribute('data-role', 'identity');
        name.setAttribute('data-field', 'name');
        grid.appendChild(wrapField('identity:name', '项目名称', true, name, ''));
        var owner = mkInput(ws.identity.owner, '我方负责人', 120);
        owner.setAttribute('data-role', 'identity');
        owner.setAttribute('data-field', 'owner');
        grid.appendChild(wrapField('identity:owner', '负责人（我方）', true, owner, ''));
        var company = mkInput(ws.identity.company, '客户公司', 200);
        company.setAttribute('data-role', 'identity');
        company.setAttribute('data-field', 'company');
        grid.appendChild(wrapField('identity:company', '客户公司', true, company, ''));
        var optional = el('details', 'rp-opt');
        var summary = el('summary', '');
        setText(summary, '更多项目信息（选填）');
        optional.appendChild(summary);
        sec.appendChild(grid);
        grid = el('div', 'rp-grid-2');
        var system = mkSelect(enums.system, ws.identity.system, '— 未选 —');
        system.setAttribute('data-role', 'identity');
        system.setAttribute('data-field', 'system');
        grid.appendChild(wrapField('identity:system', '体系', false, system, ''));
        var department = mkInput(ws.identity.department, '客户部门', 200);
        department.setAttribute('data-role', 'identity');
        department.setAttribute('data-field', 'department');
        grid.appendChild(wrapField('identity:department', '部门', false, department, ''));
        var sales = mkInput(ws.identity.sales, '销售', 120);
        sales.setAttribute('data-role', 'identity');
        sales.setAttribute('data-field', 'sales');
        grid.appendChild(wrapField('identity:sales', '销售', false, sales, ''));
        var amount = mkNumber(ws.identity.amountWan);
        amount.setAttribute('data-role', 'identity');
        amount.setAttribute('data-field', 'amountWan');
        amount.placeholder = '预计金额';
        grid.appendChild(wrapField('identity:amountWan', '预计金额（万元）', false, amount, '只填数字，如 120'));
        var pocType = mkSelect(enums.poc_type, ws.identity.pocType, '— 未选 —');
        pocType.setAttribute('data-role', 'identity');
        pocType.setAttribute('data-field', 'pocType');
        grid.appendChild(wrapField('identity:pocType', '项目类型', false, pocType, ''));
        var execSponsor = mkInput(ws.identity.execSponsor, '客户业务决策人', 120);
        execSponsor.setAttribute('data-role', 'identity');
        execSponsor.setAttribute('data-field', 'execSponsor');
        grid.appendChild(wrapField('identity:execSponsor', '客户业务决策人', false, execSponsor, ''));
        optional.appendChild(grid);
        sec.appendChild(optional);
        return sec;
    }
    function renderGate0Section(ws) {
        var sec = sectionShell('2', 'Gate 0 · 值不值得做', '五项必填');
        sectionNote(sec, '这五项齐了，G0 评审才有意义。评审结论不在这里填。');
        var grid = el('div', 'rp-grid-2');
        function addArea(field, label, value, placeholder) {
            var area = mkArea(value, placeholder, 3);
            area.setAttribute('data-role', 'gate0');
            area.setAttribute('data-field', field);
            grid.appendChild(wrapField('gate0:' + field, label, true, area, ''));
        }
        addArea('whyCustomer', '客户为什么要测', ws.gate0.whyCustomer, '客户自己的痛点与压力，不是我们的卖点');
        addArea('whyUs', '我们为什么测', ws.gate0.whyUs, '对我们的价值：突破点、可复制的样板、后续生意');
        addArea('decisionChain', '项目流程 / 决策链', ws.gate0.decisionChain, '谁提需求、谁评审、谁签字、按什么流程走');
        addArea('postPocDecision', '测完之后客户会做什么决定', ws.gate0.postPocDecision, '采购、扩容、试点转正，还是就此结束');
        sec.appendChild(grid);
        var second = el('div', 'rp-grid-2');
        var techOwner = mkInput(ws.identity.techOwner, '客户技术责任人', 120);
        techOwner.setAttribute('data-role', 'gate0');
        techOwner.setAttribute('data-field', 'techOwner');
        second.appendChild(wrapField('gate0:techOwner', '客户技术责任人', true, techOwner, 'G0 五项之一：客户侧能推动技术验证的人'));
        var competitor = mkInput(ws.gate0.competitor, '主要竞争对手', 500);
        competitor.setAttribute('data-role', 'gate0');
        competitor.setAttribute('data-field', 'competitor');
        second.appendChild(wrapField('gate0:competitor', '主要竞争对手', false, competitor, ''));
        sec.appendChild(second);
        return sec;
    }
    function renderWorkspace(ws) {
        var container = el('div', '');
        container.id = 'rp-project';
        if (ws.isNew) {
            container.appendChild(renderIdentitySection(ws));
            container.appendChild(renderGate0Section(ws));
            container.appendChild(renderOptionalRound(ws));
        }
        else {
            container.appendChild(renderProgressSection(ws));
            container.appendChild(renderPlansSection(ws, false));
        }
        container.appendChild(renderStageNotes(ws));
        return container;
    }
    function renderPreview() {
        var details = el('details', 'rp-preview');
        details.id = 'rp-preview';
        var summary = el('summary', '');
        setText(summary, '预览本次回传内容');
        details.appendChild(summary);
        var body = el('div', 'rp-preview-body');
        body.id = 'rp-preview-body';
        details.appendChild(body);
        details.addEventListener('toggle', function () {
            if (details.open)
                buildPreview();
        });
        return details;
    }
    function buildPreview() {
        var body = app.querySelector('#rp-preview-body');
        if (!body)
            return;
        clearNode(body);
        var included = [];
        var skipped = [];
        for (var i = 0; i < state.workspaces.length; i += 1) {
            if (intent === 'new' || touched(at(state.workspaces, i)))
                included.push(at(state.workspaces, i));
            else
                skipped.push(at(state.workspaces, i));
        }
        var heading = el('h3', '');
        setText(heading, intent === 'new' ? '新建项目' : '记录进展 · 会包含 ' + included.length + ' 个项目');
        body.appendChild(heading);
        var list = el('ul', 'rp-preview-list');
        for (var j = 0; j < included.length; j += 1) {
            var ws = at(included, j);
            var item = el('li', '');
            var label = el('b', '');
            if (ws.isNew)
                setText(label, ws.identity.name || ws.identity.pocId || '新建项目');
            else
                setText(label, ws.input.name || ws.input.pocId);
            item.appendChild(label);
            var bits = [];
            if (intent === 'new') {
                bits.push(ws.identity.pocId || '编号未填');
                bits.push(ws.gate0.whyCustomer ? 'G0 已填' : 'G0 未填');
                if (newRoundPresent(ws))
                    bits.push('含第一轮进展');
            }
            else {
                var roundLines = 0;
                for (var k = 0; k < ws.lines.length; k += 1)
                    if (lineHasContent(at(ws.lines, k)))
                        roundLines += 1;
                bits.push(ws.noProgress ? '本轮无实质进展' : '工作项 ' + roundLines + ' 条');
                bits.push(ws.plansChoice === 'none' ? '已明确暂无下一步' : '计划 ' + ws.plans.length + ' 条');
            }
            var dim = el('span', 'rp-preview-dim');
            addText(dim, '  ' + bits.join(' · '));
            item.appendChild(dim);
            list.appendChild(item);
        }
        if (!included.length) {
            var none = el('li', '');
            setText(none, '还没有填写任何项目。');
            list.appendChild(none);
        }
        body.appendChild(list);
        if (skipped.length) {
            var skipHeading = el('h3', '');
            setText(skipHeading, '未填写、不会包含');
            body.appendChild(skipHeading);
            var skipList = el('ul', 'rp-preview-list');
            for (var s = 0; s < skipped.length; s += 1) {
                var skipItem = el('li', '');
                var skipName = at(skipped, s).input ? (at(skipped, s).input.name || at(skipped, s).input.pocId) : '未命名项目';
                setText(skipItem, skipName || '未命名项目');
                skipList.appendChild(skipItem);
            }
            body.appendChild(skipList);
        }
        var noteHeading = el('h3', '');
        setText(noteHeading, '怎么交回');
        var note = el('p', 'rp-preview-dim');
        addText(note, '点「生成回传文件」下载一个只读 HTML，通过企业微信发给发起人。文件里的数据只用于 DSH 校验后合并，不会执行任何代码。');
        body.appendChild(noteHeading);
        body.appendChild(note);
    }
    function renderBar() {
        var bar = el('footer', 'rp-bar');
        var inner = el('div', 'rp-bar-in');
        var status = el('span', 'rp-state');
        status.id = 'rp-state';
        status.setAttribute('role', 'status');
        status.setAttribute('aria-live', 'polite');
        inner.appendChild(status);
        var actions = el('div', 'rp-bar-actions');
        var preview = el('button', 'rp-btn');
        preview.type = 'button';
        preview.setAttribute('data-act', 'preview');
        setText(preview, '预览');
        var json = el('button', 'rp-linkbtn');
        json.type = 'button';
        json.setAttribute('data-act', 'json');
        setText(json, '下载 JSON（备用）');
        var primary = el('button', 'rp-btn rp-btn-primary');
        primary.type = 'button';
        primary.setAttribute('data-act', 'export');
        setText(primary, '生成回传文件');
        actions.appendChild(preview);
        actions.appendChild(json);
        actions.appendChild(primary);
        inner.appendChild(actions);
        bar.appendChild(inner);
        app.appendChild(bar);
    }
    function renderPage() {
        if (!app)
            return;
        clearNode(app);
        fieldRefs = {};
        noticesRendered = {};
        if (notices.length)
            app.appendChild(renderNoticesBox());
        var ws = activeWorkspace();
        app.appendChild(renderHeader(ws));
        if (state.workspaces.length > 1)
            app.appendChild(renderTabs());
        app.appendChild(renderWorkspace(ws));
        app.appendChild(renderPreview());
        renderBar();
        syncPlansUI(ws);
        syncNoProgressUI(ws);
        updateBar();
    }
    // -------------------------------------------------------------------------
    // UI sync helpers
    // -------------------------------------------------------------------------
    function syncPlansUI(ws) {
        var list = app.querySelector('#rp-plans');
        var addButton = app.querySelector('[data-act="add-plan"]');
        var empty = app.querySelector('[data-plans-empty]');
        var noneNote = app.querySelector('[data-plans-none]');
        var radios = app.querySelectorAll('[data-role="plans-choice"]');
        for (var i = 0; i < radios.length; i += 1) {
            at(radios, i).checked = at(radios, i).value === ws.plansChoice;
            var label = at(radios, i).parentNode;
            if (label) {
                if (at(radios, i).value === ws.plansChoice)
                    label.className = 'rp-choice-opt is-on';
                else
                    label.className = 'rp-choice-opt';
            }
        }
        var has = ws.plansChoice === 'has';
        var none = ws.plansChoice === 'none';
        if (list)
            list.hidden = !has;
        if (addButton)
            addButton.hidden = !has;
        if (empty)
            empty.hidden = !has || ws.plans.length > 0;
        if (noneNote)
            noneNote.hidden = !none;
    }
    function syncNoProgressUI(ws) {
        var checkbox = app.querySelector('[data-role="no-progress"]');
        if (checkbox) {
            checkbox.checked = ws.noProgress;
            var label = checkbox.parentNode;
            if (label)
                label.className = ws.noProgress ? 'rp-check is-on' : 'rp-check';
        }
        var change = app.querySelector('[data-role="round"][data-field="change"]');
        if (change) {
            change.disabled = ws.noProgress;
            change.value = ws.noProgress ? '无实质进展' : ws.roundChange;
        }
    }
    function updateTabsUI() {
        for (var i = 0; i < state.workspaces.length; i += 1) {
            var tab = app.querySelector('[data-tab="' + i + '"]');
            if (!tab)
                continue;
            var dot = tab.querySelector('.rp-tab-dot');
            if (dot)
                dot.setAttribute('data-filled', touched(at(state.workspaces, i)) ? 'true' : 'false');
        }
    }
    function barMessage() {
        var ws = activeWorkspace();
        if (!ws)
            return { count: 0, first: '', special: 'empty' };
        if (intent === 'progress' && !touched(ws))
            return { count: 0, first: '', special: 'empty' };
        var issues = validateWorkspace(ws);
        if (issues.length)
            return { count: issues.length, first: at(issues, 0).message, special: '' };
        return { count: 0, first: '', special: 'ready' };
    }
    function updateBar() {
        var node = app ? app.querySelector('#rp-state') : null;
        if (!node)
            return;
        clearNode(node);
        var ready = barMessage();
        if (justExported) {
            var ok = el('span', 'rp-ok');
            setText(ok, '已生成回传文件；再次下载内容相同');
            node.appendChild(ok);
            return;
        }
        if (ready.special === 'empty') {
            setText(node, '请先填写本轮事实，或明确标记本轮无实质进展。');
            return;
        }
        if (ready.count) {
            var strong = el('b', '');
            setText(strong, ready.count + ' 项待补');
            node.appendChild(strong);
            addText(node, '：' + ready.first);
            return;
        }
        var okNode = el('span', 'rp-ok');
        setText(okNode, intent === 'new' ? '必填项已齐，可以生成回传文件（第一轮进展为选填）' : '可以生成回传文件');
        node.appendChild(okNode);
    }
    function updateBarSoon() {
        if (barTimer)
            win.clearTimeout(barTimer);
        barTimer = win.setTimeout(updateBar, 120);
    }
    function clearFieldError(target) {
        var field = target;
        while (field && field !== app) {
            if (field.nodeType === 1 && field.className && String(field.className).indexOf('rp-f') >= 0) {
                field.className = String(field.className).replace(/\s*is-error\b/g, '');
                var invalid = field.querySelectorAll('input,textarea,select');
                for (var i = 0; i < invalid.length; i += 1)
                    at(invalid, i).removeAttribute('aria-invalid');
                var err = field.querySelector('.rp-err');
                if (err)
                    err.textContent = '';
                break;
            }
            field = field.parentNode;
        }
    }
    function clearAllErrors() {
        if (!app)
            return;
        var marked = app.querySelectorAll('.is-error');
        for (var i = 0; i < marked.length; i += 1) {
            var node = at(marked, i);
            node.className = String(node.className).replace(/\s*is-error\b/g, '');
            if (node.className === '')
                node.removeAttribute('class');
        }
        var invalid = app.querySelectorAll('[aria-invalid]');
        for (var j = 0; j < invalid.length; j += 1)
            at(invalid, j).removeAttribute('aria-invalid');
        var errors = app.querySelectorAll('.rp-err');
        for (var k = 0; k < errors.length; k += 1)
            at(errors, k).textContent = '';
        var planList = app.querySelector('#rp-plans');
        if (planList)
            planList.className = 'rp-plan-list';
    }
    function markIssue(issue) {
        var ref = at(fieldRefs, issue.path);
        if (!ref)
            return;
        var isField = ref.className && String(ref.className).indexOf('rp-f') >= 0;
        if (isField) {
            ref.className = String(ref.className) + ' is-error';
            var inputs = ref.querySelectorAll('input,textarea,select');
            for (var i = 0; i < inputs.length; i += 1)
                at(inputs, i).setAttribute('aria-invalid', 'true');
            var err = ref.querySelector('.rp-err');
            if (err)
                err.textContent = issue.message;
            var details = ref.parentNode;
            while (details && details !== app) {
                if (details.tagName === 'DETAILS') {
                    details.open = true;
                    break;
                }
                details = details.parentNode;
            }
            var evList = ref.parentNode && ref.parentNode.className && String(ref.parentNode.className).indexOf('rp-ev-list') >= 0 ? ref.parentNode : null;
            if (evList) {
                evList.setAttribute('data-open', 'true');
                var evToggle = evList.previousSibling ? evList.previousSibling.querySelector('[data-act="ev-toggle"]') : null;
                if (evToggle)
                    evToggle.setAttribute('aria-expanded', 'true');
            }
        }
        else {
            ref.className = String(ref.className) + ' is-error';
            ref.textContent = issue.message;
        }
    }
    function applyIssues(issues) {
        clearAllErrors();
        for (var i = 0; i < issues.length; i += 1)
            markIssue(at(issues, i));
        var first = app.querySelector('.rp-f.is-error') || app.querySelector('.rp-err.is-error');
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
            var number = i + 1;
            if (line.editableTitle && trim(line.title) === '') {
                issues.push({ path: 'line:' + line.key + ':title', message: '第 ' + number + ' 项：请填写计划外工作的名称' });
            }
            if (trim(line.status) === '') {
                issues.push({ path: 'line:' + line.key + ':status', message: '第 ' + number + ' 项：请选择完成情况' });
            }
            if (trim(line.actual) === '') {
                issues.push({ path: 'line:' + line.key + ':actual', message: '第 ' + number + ' 项：请填写实际做到什么' });
            }
            for (var e = 0; e < line.evidence.length; e += 1) {
                var ev = at(line.evidence, e);
                if (evidenceHasContent(ev) && trim(ev.title) === '') {
                    issues.push({
                        path: 'line:' + line.key + ':evidence:' + ev.key + ':title',
                        message: '第 ' + number + ' 项第 ' + (e + 1) + ' 条证据：请填写证据名称',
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
            var number = i + 1;
            if (trim(plan.goal) === '') {
                issues.push({ path: 'plan:' + plan.key + ':goal', message: '第 ' + number + ' 条计划：请填写要做什么' });
            }
            else if (trim(plan.goal).length > 500) {
                issues.push({ path: 'plan:' + plan.key + ':goal', message: '第 ' + number + ' 条计划：目标不能超过 500 字' });
            }
            if (trim(plan.owner) === '') {
                issues.push({ path: 'plan:' + plan.key + ':owner', message: '第 ' + number + ' 条计划：请填写负责人' });
            }
            if (trim(plan.deadline) === '') {
                issues.push({ path: 'plan:' + plan.key + ':deadline', message: '第 ' + number + ' 条计划：请选择截止日期' });
            }
            else if (!isCalendarDate(trim(plan.deadline))) {
                issues.push({ path: 'plan:' + plan.key + ':deadline', message: '第 ' + number + ' 条计划：截止日期格式不对' });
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
    /** A tiny fallback so the receipt stays legible even if the page carried no stylesheet. */
    var FALLBACK_RECEIPT_CSS = 'body{font-family:-apple-system,"PingFang SC",sans-serif;line-height:1.6;margin:0;padding:24px;background:#f5f7fb;color:#192638}.rp-rec-shell{max-width:820px;margin:0 auto}.rp-rec-card{background:#fff;border:1px solid #e6ebf2;border-radius:10px;padding:18px 20px;margin:14px 0}.rp-rec-pair{display:grid;grid-template-columns:132px 1fr;gap:12px;padding:6px 0;border-top:1px dashed #e6ebf2}.rp-rec-pair dt{color:#7a8aa0}.rp-rec-pair dd{margin:0;white-space:pre-wrap}.rp-rec-note{background:#eef3ff;padding:10px 14px;border-radius:8px;margin-bottom:14px}.rp-rec-lines{list-style:none;padding:0}.rp-rec-lines>li{background:#f7f9fc;padding:9px 11px;border-radius:8px;margin:8px 0}.rp-rec-status{font-size:12px;background:#eef;padding:1px 7px;border-radius:4px;margin-left:8px}.rp-rec-plans{list-style:none;padding:0}.rp-rec-more,.rp-rec-dim{color:#7a8aa0;font-size:12px}';
    function rawFor(pocId) {
        for (var i = 0; i < projectInputs.length; i += 1) {
            if (at(projectInputs, i).pocId === pocId)
                return at(projectInputs, i);
        }
        return null;
    }
    function scenarioNames(raw, ids) {
        var names = [];
        for (var i = 0; i < ids.length; i += 1) {
            var found = '';
            if (raw) {
                for (var j = 0; j < raw.scenarios.length; j += 1) {
                    if (at(raw.scenarios, j).id === at(ids, i)) {
                        found = at(raw.scenarios, j).name;
                        break;
                    }
                }
            }
            names.push(found || at(ids, i));
        }
        return names.join('、');
    }
    function criteriaNames(raw, ids) {
        var names = [];
        for (var i = 0; i < ids.length; i += 1) {
            var found = '';
            if (raw) {
                for (var j = 0; j < raw.criteria.length; j += 1) {
                    if (at(raw.criteria, j).id === at(ids, i)) {
                        found = at(raw.criteria, j).name;
                        break;
                    }
                }
            }
            names.push(found || at(ids, i));
        }
        return names.join('、');
    }
    function recPairs(pairs) {
        var out = '';
        for (var i = 0; i < pairs.length; i += 1) {
            var label = at(pairs, i)[0];
            var value = at(pairs, i)[1];
            if (value === null || value === undefined || txt(value) === '')
                continue;
            out += '<div class="rp-rec-pair"><dt>' + escapeHtml(label) + '</dt><dd>' + escapeHtml(value) + '</dd></div>';
        }
        if (out === '')
            return '';
        return '<dl>' + out + '</dl>';
    }
    function recSection(title, pairs) {
        var body = recPairs(pairs);
        if (body === '')
            return '';
        return '<div class="rp-rec-sec"><h2>' + escapeHtml(title) + '</h2>' + body + '</div>';
    }
    function recRoundBlock(round, raw, heading, isNew) {
        if (!round)
            return '';
        var out = '';
        out += '<div class="rp-rec-sec rp-rec-new"><h2>' + escapeHtml(heading) + '<span class="rp-rec-tag">新</span></h2>';
        out += recPairs([
            ['日期', round.date],
            ['类型', round.type],
            ['这一次什么变了', round.change],
        ]);
        var lines = Array.isArray(round.lines) ? round.lines : [];
        if (lines.length) {
            out += '<h3>本轮工作项</h3><ul class="rp-rec-lines">';
            for (var i = 0; i < lines.length; i += 1) {
                var line = at(lines, i);
                out += '<li>';
                out += '<div class="rp-rec-line-head"><span class="rp-rec-line-title">' + escapeHtml(line.title) + '</span>';
                out += '<span class="rp-rec-status" data-status="' + escapeHtml(statusTone(txt(line.status))) + '">' + escapeHtml(line.status) + '</span></div>';
                out += '<p class="rp-rec-actual">' + escapeHtml(line.actual) + '</p>';
                var evidence = Array.isArray(line.evidence) ? line.evidence : [];
                if (evidence.length) {
                    var pieces = [];
                    for (var e = 0; e < evidence.length; e += 1) {
                        var piece = txt(at(evidence, e).title);
                        if (txt(at(evidence, e).type) !== '')
                            piece += '（' + txt(at(evidence, e).type) + '）';
                        if (txt(at(evidence, e).link) !== '')
                            piece += ' · ' + txt(at(evidence, e).link);
                        pieces.push(piece);
                    }
                    out += '<p class="rp-rec-more">证据：' + escapeHtml(pieces.join('；')) + '</p>';
                }
                var customer = line.customer || {};
                var customerBits = [];
                if (txt(customer.synced_with) !== '')
                    customerBits.push('同步对象：' + txt(customer.synced_with));
                if (txt(customer.feedback) !== '')
                    customerBits.push('客户反馈：' + txt(customer.feedback));
                if (customerBits.length)
                    out += '<p class="rp-rec-more">' + escapeHtml(customerBits.join('；')) + '</p>';
                var refBits = [];
                if (Array.isArray(line.scenario_ids) && line.scenario_ids.length)
                    refBits.push('场景：' + scenarioNames(raw, line.scenario_ids));
                if (Array.isArray(line.criteria_ids) && line.criteria_ids.length)
                    refBits.push('指标：' + criteriaNames(raw, line.criteria_ids));
                if (txt(line.completion) !== '')
                    refBits.push('完成度：' + txt(line.completion));
                if (refBits.length)
                    out += '<p class="rp-rec-more">' + escapeHtml(refBits.join(' · ')) + '</p>';
                out += '</li>';
            }
            out += '</ul>';
        }
        else if (txt(round.change) === '无实质进展') {
            out += '<p class="rp-rec-dim">本轮已明确：没有实质进展。</p>';
        }
        else {
            out += '<p class="rp-rec-dim">本轮只登记了下一步计划，没有逐项反馈的工作项。</p>';
        }
        var plans = Array.isArray(round.next_plans) ? round.next_plans : [];
        out += '<h3>下一步计划</h3>';
        if (plans.length) {
            out += '<ul class="rp-rec-plans">';
            for (var p = 0; p < plans.length; p += 1) {
                var plan = at(plans, p);
                var meta = [];
                if (txt(plan.owner) !== '')
                    meta.push(txt(plan.owner));
                if (txt(plan.deadline) !== '')
                    meta.push('截止 ' + txt(plan.deadline));
                out += '<li>' + escapeHtml(plan.goal);
                if (meta.length)
                    out += '<span>' + escapeHtml(meta.join(' · ')) + '</span>';
                out += '</li>';
            }
            out += '</ul>';
        }
        else {
            out += '<p class="rp-rec-dim">已明确：暂无下一步计划。</p>';
        }
        var notes = Array.isArray(round.stage_notes) ? round.stage_notes : [];
        if (notes.length) {
            out += '<h3>其他阶段的补充事实</h3>' + recPairs(stageNotePairs(notes));
        }
        out += '</div>';
        return out;
    }
    function stageNotePairs(notes) {
        var pairs = [];
        for (var i = 0; i < notes.length; i += 1) {
            var note = at(notes, i);
            pairs.push([at(STAGE_LABELS, txt(note.stage)) || txt(note.stage), note.text]);
        }
        return pairs;
    }
    function receiptChangeCard(change) {
        var raw = rawFor(txt(change.poc_id));
        var identity = change.identity || null;
        var title = identity ? (txt(identity.name) || txt(change.poc_id)) : raw ? (raw.name || raw.pocId) : txt(change.poc_id);
        var metaBits = [txt(change.poc_id)];
        if (identity) {
            if (txt(identity.company) !== '')
                metaBits.push(txt(identity.company));
            if (txt(identity.system) !== '')
                metaBits.push(txt(identity.system));
            if (txt(identity.owner) !== '')
                metaBits.push('负责人 ' + txt(identity.owner));
        }
        else if (raw) {
            if (raw.company !== '')
                metaBits.push(raw.company);
            if (raw.stage !== '')
                metaBits.push(raw.stage);
            if (raw.status !== '')
                metaBits.push(raw.status);
            if (raw.owner !== '')
                metaBits.push('负责人 ' + raw.owner);
        }
        var out = '<article class="rp-rec-card">';
        out += '<header class="rp-rec-head"><h1>' + escapeHtml(title) + '</h1>';
        out += '<div class="rp-rec-meta">' + escapeHtml(metaBits.filter(function (v) { return v !== ''; }).join(' · ')) + '</div></header>';
        if (identity) {
            out += recSection('项目身份', [
                ['项目名称', identity.name],
                ['负责人（我方）', identity.owner],
                ['体系', identity.system],
                ['客户公司', identity.company],
                ['部门', identity.department],
                ['销售', identity.sales],
                ['预计金额（万元）', identity.amount_wan],
                ['项目类型', identity.poc_type],
                ['客户技术责任人', identity.tech_owner],
                ['客户业务决策人', identity.exec_sponsor],
            ]);
            var gate0 = change.gate0 || {};
            out += recSection('Gate 0 · 值不值得做', [
                ['客户为什么要测', gate0.why_customer],
                ['我们为什么测', gate0.why_us],
                ['项目流程 / 决策链', gate0.decision_chain],
                ['测完之后客户会做什么决定', gate0.post_poc_decision],
                ['主要竞争对手', gate0.competitor],
            ]);
            if (change.round) {
                out += recRoundBlock(change.round, raw, '第一轮进展', true);
            }
            else {
                out += '<p class="rp-rec-dim">本次为新建登记，未填写第一轮进展。</p>';
            }
            if (!change.round && Array.isArray(change.stage_notes) && change.stage_notes.length) {
                out += '<div class="rp-rec-sec"><h2>其他阶段的补充事实</h2>' + recPairs(stageNotePairs(change.stage_notes)) + '</div>';
            }
        }
        else {
            if (change.round) {
                out += recRoundBlock(change.round, raw, '本轮事实', false);
            }
            if (Array.isArray(change.stage_notes) && change.stage_notes.length) {
                out += '<div class="rp-rec-sec"><h2>其他阶段的补充事实</h2>' + recPairs(stageNotePairs(change.stage_notes)) + '</div>';
            }
        }
        out += '</article>';
        return out;
    }
    /**
     * The closing script tag for the receipt's inert JSON block.
     *
     * Built from a char code on purpose: bundlers constant-fold adjacent string
     * literals, which would produce a literal closing script tag in THIS script and make
     * the Host's own script element terminate early. Splitting it at runtime keeps
     * the source of the embedded page safe no matter how the module is bundled.
     */
    var CLOSE_SCRIPT_TAG = '<' + String.fromCharCode(47) + 'script>';
    function buildReceiptHtml(payload, included, skipped) {
        var css = collectCss();
        if (trim(css) === '')
            css = FALLBACK_RECEIPT_CSS;
        var intentLabel = intent === 'new' ? '新建项目' : '记录进展';
        var cards = '';
        for (var i = 0; i < payload.changes.length; i += 1)
            cards += receiptChangeCard(at(payload.changes, i));
        var skippedNote = '';
        if (skipped.length) {
            var names = [];
            for (var s = 0; s < skipped.length; s += 1) {
                var ws = at(skipped, s);
                var name = ws.input ? (ws.input.name || ws.input.pocId) : '未命名项目';
                names.push(name);
            }
            skippedNote = '<p class="rp-rec-skip">本次未填写、未包含的项目：' + escapeHtml(names.join('、')) + '。</p>';
        }
        var json = scriptSafe(JSON.stringify(payload));
        var parts = [];
        parts.push('<!DOCTYPE html>');
        parts.push('<html lang="zh-CN">');
        parts.push('<head>');
        parts.push('<meta charset="UTF-8">');
        parts.push('<meta name="viewport" content="width=device-width, initial-scale=1">');
        parts.push('<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\'; base-uri \'none\'">');
        parts.push('<title>' + escapeHtml('POC 回传 · ' + intentLabel) + '</title>');
        parts.push('<style>' + css + '</style>');
        parts.push('</head>');
        parts.push('<body class="rp-rec-body">');
        parts.push('<div class="rp-rec-shell">');
        parts.push('<div class="rp-rec-note">这是组员填写的 POC 回传文件，内容只读。把整个文件（或附带的 .json）通过企业微信发给发起人，由 DSH 校验后合并进台账；文件里的数据只用于读取，不会执行任何代码。</div>');
        parts.push('<div class="rp-rec-bar"><span>' + escapeHtml(intentLabel + ' · ' + payload.changes.length + ' 个项目') + '</span><span class="rp-rec-dim">生成于 ' + escapeHtml(today) + '</span></div>');
        parts.push(cards);
        parts.push(skippedNote);
        parts.push('</div>');
        parts.push('<' + 'script type="application/json" id="poc-return-data">' + json + CLOSE_SCRIPT_TAG);
        parts.push('</body>');
        parts.push('</html>');
        return parts.join('\n');
    }
    // -------------------------------------------------------------------------
    // Export flow
    // -------------------------------------------------------------------------
    function setExporting(active) {
        exporting = active;
        var button = app ? app.querySelector('[data-act="export"]') : null;
        if (!button)
            return;
        button.disabled = active;
        setText(button, active ? '生成中…' : '生成回传文件');
    }
    function safeFilePart(value) {
        var part = trim(value).replace(/[^A-Za-z0-9._-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60);
        return part || 'poc';
    }
    function doExport(included, skipped, mode) {
        if (exporting)
            return;
        setExporting(true);
        justExported = false;
        for (var i = 0; i < included.length; i += 1)
            rotateIdsIfChanged(at(included, i));
        var payload = buildPayload(included);
        var stamp = today.replace(/-/g, '');
        var baseName = 'poc-report';
        if (included.length === 1) {
            var only = at(included, 0);
            var label = only.isNew ? only.identity.pocId : only.input.pocId;
            if (trim(label) !== '')
                baseName = 'poc-return-' + safeFilePart(label);
            else
                baseName = 'poc-return-new';
        }
        else {
            baseName = 'poc-return-' + included.length;
        }
        if (mode === 'json') {
            downloadFile('poc-report-' + included.length + '-' + stamp + '.json', JSON.stringify(payload, null, 2), 'application/json');
            toast('已下载 JSON（备用）；转发给发起人时优先用回传文件。');
        }
        else {
            var html = buildReceiptHtml(payload, included, skipped);
            downloadFile(baseName + '-' + stamp + '.html', html, 'text/html');
            toast('已生成回传文件，请通过企业微信发给发起人。');
        }
        saveDraftNow();
        justExported = true;
        updateBar();
        win.setTimeout(function () {
            setExporting(false);
            justExported = false;
            updateBar();
        }, 900);
    }
    function runExport(mode) {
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
            toast('还没有填写任何项目，先填写后再生成回传文件。');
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
            if (invalid.ws.index !== state.active) {
                state.active = invalid.ws.index;
                renderPage();
            }
            applyIssues(invalid.issues);
            updateBar();
            toast('还有 ' + invalid.issues.length + ' 项待补：' + at(invalid.issues, 0).message);
            return;
        }
        if (skipped.length) {
            openModal(skipped, function () {
                doExport(included, skipped, mode);
            });
            return;
        }
        doExport(included, [], mode);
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
        var handled = false;
        var lineKey = dataOf(target, 'line');
        var planKey = dataOf(target, 'plan');
        if (role === 'identity') {
            var identityField = dataOf(target, 'field');
            ws.identity[identityField] = target.value;
            handled = true;
        }
        else if (role === 'gate0') {
            var gateField = dataOf(target, 'field');
            if (gateField === 'techOwner')
                ws.identity.techOwner = target.value;
            else
                ws.gate0[gateField] = target.value;
            handled = true;
        }
        else if (role === 'round') {
            var roundField = dataOf(target, 'field');
            if (roundField === 'date')
                ws.roundDate = target.value;
            else if (roundField === 'type')
                ws.roundType = target.value;
            else if (roundField === 'change')
                ws.roundChange = target.value;
            handled = true;
        }
        else if (role === 'stage') {
            var stage = dataOf(target, 'stage');
            if (stage === 'G0' || stage === 'G1' || stage === 'G2' || stage === 'G4')
                ws.stageNotes[stage] = target.value;
            handled = true;
        }
        else if (role === 'line-title') {
            var titleLine = findLine(ws, lineKey);
            if (titleLine)
                titleLine.title = target.value;
            handled = true;
        }
        else if (role === 'line-actual') {
            var actualLine = findLine(ws, lineKey);
            if (actualLine)
                actualLine.actual = target.value;
            handled = true;
        }
        else if (role === 'line-customer') {
            var customerLine = findLine(ws, lineKey);
            if (customerLine) {
                if (dataOf(target, 'field') === 'feedback')
                    customerLine.customerFeedback = target.value;
                else
                    customerLine.customerSynced = target.value;
            }
            handled = true;
        }
        else if (role === 'line-completion') {
            var completionLine = findLine(ws, lineKey);
            if (completionLine)
                completionLine.completion = target.value;
            handled = true;
        }
        else if (role === 'line-scenario' || role === 'line-criteria') {
            var refLine = findLine(ws, lineKey);
            if (refLine) {
                var id = dataOf(target, 'id');
                var list = role === 'line-scenario' ? refLine.scenarioIds : refLine.criteriaIds;
                var position = list.indexOf(id);
                if (target.checked && position < 0)
                    list.push(id);
                if (!target.checked && position >= 0)
                    list.splice(position, 1);
                var label = target.parentNode;
                if (label && label.className && String(label.className).indexOf('rp-check') >= 0) {
                    label.className = target.checked ? 'rp-check is-on' : 'rp-check';
                }
            }
            handled = true;
        }
        else if (role === 'ev-title' || role === 'ev-link' || role === 'ev-type') {
            var evLine = findLine(ws, lineKey);
            if (evLine) {
                var ev = findEvidence(evLine, dataOf(target, 'ev'));
                if (ev) {
                    if (role === 'ev-title')
                        ev.title = target.value;
                    else if (role === 'ev-link')
                        ev.link = target.value;
                    else
                        ev.type = target.value;
                    var box = target;
                    while (box && box !== app && !(box.classList && box.classList.contains('rp-ev')))
                        box = box.parentNode;
                    updateEvidenceUI(evLine, box);
                }
            }
            handled = true;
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
            handled = true;
        }
        else if (role === 'plans-choice') {
            ws.plansChoice = target.value === 'has' ? 'has' : 'none';
            if (ws.plansChoice === 'has' && !ws.plans.length)
                addPlanRow(ws, false);
            syncPlansUI(ws);
            handled = true;
        }
        else if (role === 'no-progress') {
            if (target.checked) {
                var hasExtra = false;
                for (var i = 0; i < ws.lines.length; i += 1) {
                    if (lineHasContent(at(ws.lines, i)))
                        hasExtra = true;
                }
                if (hasExtra) {
                    target.checked = false;
                    toast('已经填写了工作项，不能同时标记「无实质进展」；请先清空工作项。');
                    return;
                }
                ws.noProgress = true;
            }
            else {
                ws.noProgress = false;
            }
            syncNoProgressUI(ws);
            handled = true;
        }
        if (!handled)
            return;
        justExported = false;
        clearFieldError(target);
        updateBarSoon();
        updateTabsUI();
        scheduleSave();
    }
    function addPlanRow(ws, focus) {
        var plan = makePlan(ws);
        ws.plans.push(plan);
        var list = app.querySelector('#rp-plans');
        if (list)
            list.appendChild(renderPlanRow(ws, plan));
        syncPlansUI(ws);
        if (focus) {
            var input = app.querySelector('[data-plan="' + plan.key + '"]');
            if (input && typeof input.focus === 'function')
                input.focus();
        }
    }
    function addLine(ws) {
        if (ws.noProgress) {
            ws.noProgress = false;
            syncNoProgressUI(ws);
        }
        var line = makeExtraLine(ws);
        ws.lines.push(line);
        var list = app.querySelector('#rp-lines');
        if (list)
            list.appendChild(renderLineCard(ws, line, ws.lines.length, true));
        updateLineIndexes();
        var input = app.querySelector('[data-line="' + line.key + '"][data-role="line-title"]');
        if (input && typeof input.focus === 'function') {
            input.focus();
            if (typeof input.scrollIntoView === 'function')
                input.scrollIntoView({ block: 'center' });
        }
        justExported = false;
        updateBarSoon();
        updateTabsUI();
        scheduleSave();
    }
    function removeLine(ws, key) {
        var position = -1;
        for (var i = 0; i < ws.lines.length; i += 1) {
            if (at(ws.lines, i).key === key)
                position = i;
        }
        if (position < 0)
            return;
        if (!at(ws.lines, position).editableTitle)
            return;
        ws.lines.splice(position, 1);
        var article = app.querySelector('[data-line="' + key + '"]');
        if (article && article.parentNode)
            article.parentNode.removeChild(article);
        updateLineIndexes();
        var addButton = app.querySelector('[data-add-line]');
        if (addButton && typeof addButton.focus === 'function')
            addButton.focus();
        justExported = false;
        updateBarSoon();
        updateTabsUI();
        scheduleSave();
    }
    function addEvidence(ws, lineKey) {
        var line = findLine(ws, lineKey);
        if (!line)
            return;
        var ev = makeEvidence(ws);
        line.evidence.push(ev);
        var article = app.querySelector('[data-line="' + lineKey + '"]');
        var list = article ? article.querySelector('[data-ev-list]') : null;
        if (list) {
            list.setAttribute('data-open', 'true');
            var addButton = list.querySelector('[data-act="ev-add"]');
            var row = renderEvidenceRow(ws, line, ev);
            if (addButton)
                list.insertBefore(row, addButton);
            else
                list.appendChild(row);
        }
        var toggle = article ? article.querySelector('[data-act="ev-toggle"]') : null;
        if (toggle)
            toggle.setAttribute('aria-expanded', 'true');
        updateEvidenceUI(line, article ? article.querySelector('.rp-ev') : null);
        var input = article ? article.querySelector('[data-ev="' + ev.key + '"][data-role="ev-title"]') : null;
        if (input && typeof input.focus === 'function')
            input.focus();
        justExported = false;
        updateBarSoon();
        scheduleSave();
    }
    function removeEvidence(ws, lineKey, evKey) {
        var line = findLine(ws, lineKey);
        if (!line)
            return;
        for (var i = 0; i < line.evidence.length; i += 1) {
            if (at(line.evidence, i).key !== evKey)
                continue;
            line.evidence.splice(i, 1);
            break;
        }
        var article = app.querySelector('[data-line="' + lineKey + '"]');
        var row = article ? article.querySelector('[data-ev="' + evKey + '"]') : null;
        var field = row;
        while (field && field !== article && !(field.className && String(field.className).indexOf('rp-ev-field') >= 0))
            field = field.parentNode;
        if (field && field.parentNode)
            field.parentNode.removeChild(field);
        updateEvidenceUI(line, article ? article.querySelector('.rp-ev') : null);
        var addButton = article ? article.querySelector('[data-act="ev-add"]') : null;
        if (addButton && typeof addButton.focus === 'function')
            addButton.focus();
        justExported = false;
        updateBarSoon();
        scheduleSave();
    }
    function removePlan(ws, planKey) {
        for (var i = 0; i < ws.plans.length; i += 1) {
            if (at(ws.plans, i).key !== planKey)
                continue;
            ws.plans.splice(i, 1);
            break;
        }
        var list = app.querySelector('#rp-plans');
        var rows = list ? list.querySelectorAll('.rp-plan-row') : [];
        for (var j = 0; j < rows.length; j += 1) {
            var input = at(rows, j).querySelector('[data-plan="' + planKey + '"]');
            if (input) {
                list.removeChild(at(rows, j));
                break;
            }
        }
        syncPlansUI(ws);
        var addButton = app.querySelector('[data-act="add-plan"]');
        if (addButton && typeof addButton.focus === 'function')
            addButton.focus();
        justExported = false;
        updateBarSoon();
        updateTabsUI();
        scheduleSave();
    }
    function onStatusClick(target) {
        var ws = activeWorkspace();
        var lineKey = dataOf(target, 'line');
        var value = dataOf(target, 'value');
        var line = findLine(ws, lineKey);
        if (!line)
            return;
        line.status = value;
        var group = target.parentNode;
        if (group) {
            var buttons = group.querySelectorAll('button');
            for (var i = 0; i < buttons.length; i += 1) {
                at(buttons, i).setAttribute('aria-pressed', at(buttons, i).getAttribute('data-value') === value ? 'true' : 'false');
            }
        }
        var article = target;
        while (article && article !== app && !(article.tagName === 'ARTICLE' && article.getAttribute('data-line')))
            article = article.parentNode;
        if (article && article.tagName === 'ARTICLE')
            article.setAttribute('data-status', statusTone(value));
        clearFieldError(target);
        justExported = false;
        updateBarSoon();
        updateTabsUI();
        scheduleSave();
    }
    function openPreview() {
        var details = app.querySelector('#rp-preview');
        if (!details)
            return;
        details.open = true;
        buildPreview();
        if (typeof details.scrollIntoView === 'function')
            details.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
    function onClick(event) {
        var target = event.target;
        if (!target)
            return;
        var statusButton = closestAttr(target, 'data-role');
        if (statusButton && dataOf(statusButton, 'role') === 'line-status') {
            onStatusClick(statusButton);
            return;
        }
        var actionNode = closestAttr(target, 'data-act');
        if (!actionNode)
            return;
        var action = dataOf(actionNode, 'act');
        var ws = activeWorkspace();
        if (action === 'tab') {
            var index = Number(dataOf(actionNode, 'tab'));
            if (!Number.isInteger(index) || index < 0 || index >= state.workspaces.length)
                return;
            if (index === state.active)
                return;
            saveDraftNow();
            state.active = index;
            renderPage();
            if (typeof win.scrollTo === 'function')
                win.scrollTo(0, 0);
            return;
        }
        if (action === 'add-line') {
            addLine(ws);
            return;
        }
        if (action === 'line-remove') {
            removeLine(ws, dataOf(actionNode, 'line'));
            return;
        }
        if (action === 'add-plan') {
            addPlanRow(ws, true);
            justExported = false;
            updateBarSoon();
            scheduleSave();
            return;
        }
        if (action === 'plan-remove') {
            removePlan(ws, dataOf(actionNode, 'plan'));
            return;
        }
        if (action === 'ev-toggle') {
            var lineKey = dataOf(actionNode, 'line');
            var line = findLine(ws, lineKey);
            var article = actionNode;
            while (article && article !== app && !(article.tagName === 'ARTICLE' && article.getAttribute('data-line')))
                article = article.parentNode;
            var list = article ? article.querySelector('[data-ev-list]') : null;
            if (!list)
                return;
            var open = list.getAttribute('data-open') === 'true';
            list.setAttribute('data-open', open ? 'false' : 'true');
            actionNode.setAttribute('aria-expanded', open ? 'false' : 'true');
            if (!open && line && !line.evidence.length)
                addEvidence(ws, lineKey);
            return;
        }
        if (action === 'ev-add') {
            addEvidence(ws, dataOf(actionNode, 'line'));
            return;
        }
        if (action === 'ev-remove') {
            removeEvidence(ws, dataOf(actionNode, 'line'), dataOf(actionNode, 'ev'));
            return;
        }
        if (action === 'preview') {
            openPreview();
            return;
        }
        if (action === 'export') {
            runExport('html');
            return;
        }
        if (action === 'json') {
            runExport('json');
            return;
        }
        if (action === 'reset-draft') {
            resetDraft();
            return;
        }
        if (action === 'dismiss-notice') {
            var id = dataOf(actionNode, 'id');
            var kept = [];
            for (var i = 0; i < notices.length; i += 1) {
                if (at(notices, i).id !== id)
                    kept.push(at(notices, i));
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
        normalizeData(raw);
        state.workspaces = makeWorkspaces();
        storageOk = probeStorage();
        if (storageOk)
            storageKey = 'poc-report-draft:' + formId.replace(/[^A-Za-z0-9_.:-]/g, '_');
        var restored = loadDraft();
        if (restored)
            pushNotice('restored', '已恢复上次未提交的草稿；同一份草稿生成的回执编号不会变。', false);
        if (!storageOk)
            pushNotice('storage', '浏览器没有可用的本地存储，草稿不会自动保存；请填完后及时生成回传文件。', true);
        ensureChrome();
        attachListeners();
        renderPage();
        updateTabsUI();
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
