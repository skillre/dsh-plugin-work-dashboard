#!/usr/bin/env node
import { lstatSync, mkdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs'
import { isAbsolute, join, relative, resolve } from 'node:path'
import { parseArgs } from 'node:util'
import YAML from 'yaml'
import { LEDGER_VERSION, MAX_REPORT_BYTES, readReport } from '../../lib/report-contract.js'
import { prepareReport } from '../../lib/report-import.js'

function readRegular(path, limit) {
  const stat = lstatSync(path, { throwIfNoEntry: false })
  if (!stat) return undefined
  if (!stat.isFile() || stat.size > limit) throw new Error(`需要大小合规的常规文件：${path}`)
  return readFileSync(path, 'utf8')
}

try {
  const { values } = parseArgs({ options: { input: { type: 'string' }, ledger: { type: 'string' }, out: { type: 'string' } } })
  if (!values.input || !values.ledger) throw new Error('用法：prepare-return.mjs --input <回执.html> --ledger <独立台账检出> [--out <新的候选目录>]')
  const root = realpathSync(values.ledger)
  const enums = YAML.parse(readRegular(join(root, 'schemas', 'enums.yaml'), MAX_REPORT_BYTES) ?? '')
  if (enums?.schema_version !== LEDGER_VERSION) throw new Error('该台账尚未启用 3.2，未生成写入候选。')
  const source = readRegular(values.input, MAX_REPORT_BYTES)
  if (source === undefined) throw new Error('找不到回执文件。')
  const report = readReport(source)
  const projects = realpathSync(join(root, 'projects'))
  if (projects !== join(root, 'projects')) throw new Error('台账 projects 不能是符号链接。')
  const existing = new Map()
  for (const { poc_id } of report.changes) {
    const data = readRegular(join(projects, `${poc_id}.yaml`), MAX_REPORT_BYTES)
    if (data !== undefined) existing.set(poc_id, data)
  }
  const candidates = prepareReport(report, existing)
  if (values.out) {
    // Resolve the parent before deciding scope, so a symlink cannot write a
    // candidate into the checkout. Deliberately require a NEW directory.
    const abs = resolve(values.out)
    const parent = realpathSync(resolve(abs, '..'))
    const out = join(parent, relative(resolve(abs, '..'), abs))
    const rel = relative(root, out)
    if (rel === '' || (!rel.startsWith('../') && rel !== '..' && !isAbsolute(rel))) throw new Error('候选目录必须在台账检出之外。')
    mkdirSync(out, { mode: 0o700 })
    for (const item of candidates) if (item.yaml !== undefined) writeFileSync(join(out, `${item.pocId}.yaml`), item.yaml, { flag: 'wx', mode: 0o600 })
  }
  process.stdout.write(JSON.stringify(candidates.map(({ yaml, ...item }) => values.out ? item : { ...item, yaml }), null, 2) + '\n')
} catch (error) {
  process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`)
  process.exitCode = 1
}
