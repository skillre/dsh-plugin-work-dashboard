#!/usr/bin/env node
/** Offline POC 3.2 export: this CLI and the dashboard share one generator. */
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { parseArgs } from 'node:util'
import YAML from 'yaml'

/** 打包后的 `src/report-form.ts`。相对本脚本：skills/poc-export/scripts/ → 包根。 */
const FORM_MODULE = new URL('../../../lib/report-form.js', import.meta.url)

/** 表单能接受的意图，与 `src/report-form.ts` 的 `FormIntent` 一致。 */
const INTENTS = ['new', 'progress']

/**
 * 载入真正的生成器。
 *
 * 缺失时直接退出而不是降级：一个能跑但产出 `poc-submit` 读不了的文件的脚本，
 * 比一个明确报错的脚本更糟——错误会推迟到组员填完之后才暴露。
 */
async function loadFormModule() {
  if (!existsSync(FORM_MODULE)) {
    process.stderr.write(
      `找不到 ${FORM_MODULE.pathname}\n` +
        '表单生成器是构建产物，还没有编译。请先在包根目录执行：\n' +
        '  npm run build\n' +
        '然后重新运行本脚本。\n',
    )
    process.exit(1)
  }
  return import(FORM_MODULE.href)
}

/** 读取一个 YAML 项目文件。校验与转换由主生成器处理。 */
function readProject(file) {
  return YAML.parse(readFileSync(file, 'utf8')) ?? {}
}

/** 展开 `--poc` 参数：单个文件，或含 `*` 的通配符。 */
function expandPocPattern(pattern) {
  const expanded = pattern.startsWith('~') ? pattern.replace(/^~/, process.env.HOME ?? '') : pattern
  if (!expanded.includes('*')) return [expanded]
  // Shell-style glob without a dependency: split on the last slash, then match
  // the file names against the pattern's basename glob.
  const dir = expanded.slice(0, expanded.lastIndexOf('/'))
  const glob = expanded.slice(expanded.lastIndexOf('/') + 1)
  const regex = new RegExp(`^${glob.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*')}$`)
  let names = []
  try {
    names = readdirSync(dir)
  } catch {
    return []
  }
  return names.filter((name) => regex.test(name)).map((name) => `${dir}/${name}`)
}

/** 主流程。 */
async function main() {
  const { values } = parseArgs({
    options: {
      mode: { type: 'string', default: 'fill' },
      intent: { type: 'string' },
      poc: { type: 'string' },
      out: { type: 'string' },
    },
  })

  if (values.mode !== 'new' && values.mode !== 'fill') {
    throw new Error(`--mode 只接受 fill 或 new，收到：${values.mode}`)
  }
  // 表单内部的 mode 只有 `blank`：它描述的是「页面从空白项目开始」，而命令行
  // 的 `new` 描述的是「用户要新建项目」，两者是同一件事的两种叫法。
  const mode = values.mode === 'new' ? 'blank' : 'fill'

  const intent = values.intent ?? (mode === 'blank' ? 'new' : 'progress')
  if (!INTENTS.includes(intent) || (intent === 'new') !== (mode === 'blank')) {
    throw new Error('--mode new 对应 new；--mode fill 只对应 progress。其他阶段在进展表单内补充。')
  }

  let files = []
  if (mode === 'fill') {
    if (values.poc === undefined) throw new Error('fill 模式需要 --poc（一个 YAML 文件或通配符）')
    files = expandPocPattern(values.poc)
    if (files.length === 0) throw new Error(`没有匹配到任何 YAML：${values.poc}`)
  }

  const { buildReportHtml, reportFileName } = await loadFormModule()
  const records = files.map(readProject)
  const now = new Date()
  // One file per project: each goes to its own owner, so a merged document
  // would have to be split again before anyone could fill it in.
  const targets = intent === 'new' ? [null] : records
  if (targets.length > 1 && values.out !== undefined && !existsSync(values.out)) {
    // `--out` may name a directory that does not exist yet; creating it is the
    // only way a multi-project export can keep one file per project.
    mkdirSync(values.out, { recursive: true })
  }
  const written = []
  for (const project of targets) {
    const subject = project === null ? null : { name: project.name, owner: project.owner, pocId: project.poc_id }
    const fileName = reportFileName(intent, subject, now)
    const out = values.out === undefined
      ? join(tmpdir(), fileName)
      : targets.length > 1 || existsSync(values.out) && resolve(values.out) !== resolve(values.out)
        ? join(values.out, fileName)
        : values.out
    writeFileSync(out, buildReportHtml(intent, project === null ? [] : [project], now), { encoding: 'utf8', mode: 0o600 })
    written.push(resolve(out))
  }
  process.stdout.write(`已生成 ${written.length} 个表单文件：\n${written.map((path) => `  ${path}`).join('\n')}\n`)
  process.stdout.write(`  模式：${values.mode}\n  意图：${intent}\n  项目数：${intent === 'new' ? 0 : records.length}\n`)
  process.stdout.write('请在浏览器中打开填写；点「保存」会把内容写回表单文件，再用企业微信把文件发回。\n')
}

main().catch((error) => {
  process.stderr.write(`生成失败：${error instanceof Error ? error.message : String(error)}\n`)
  process.exit(1)
})
