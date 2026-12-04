import { describe, expect, it } from 'vitest'
import { readFile } from 'node:fs/promises'
import YAML from 'yaml'

/**
 * Invariants of the release workflow.
 *
 * These exist because `release.yml` has twice been rewritten wholesale by work
 * that started from an older copy, and both times a fix that makes a release
 * *possible* disappeared without anything failing. A workflow has no compiler:
 * a step that reads a file the job never checked out looks fine until a tag runs.
 *
 * The assertions are deliberately about properties, not wording, so ordinary
 * edits do not trip them.
 */
interface Step {
  name?: string
  uses?: string
  env?: Record<string, string>
  run?: string
}

async function workflow(): Promise<{ jobs: Record<string, { outputs?: Record<string, string>; steps: Step[] }>; on: unknown }> {
  const source = await readFile(new URL('../.github/workflows/release.yml', import.meta.url), 'utf8')
  return YAML.parse(source)
}

describe('the release workflow', () => {
  it('is triggered by a tag, not by a push to main', async () => {
    const parsed = await workflow()
    const on = parsed.on as { push?: { tags?: string[]; branches?: string[] } }
    expect(on.push?.tags).toContain('v*')
    // A branch trigger here would publish again on every merge.
    expect(on.push?.branches ?? []).not.toContain('main')
  })

  it('publishes the artifact without checking the repository out', async () => {
    const parsed = await workflow()
    const publish = parsed.jobs.publish
    expect(publish).toBeDefined()
    // The property that matters: this job ships the packed tarball and nothing
    // from the working tree, so it must not gain a checkout.
    const checkouts = publish!.steps.filter((step) => typeof step.uses === 'string' && step.uses.includes('actions/checkout'))
    expect(checkouts).toHaveLength(0)
  })

  it('does not make the checkout-free publish job read repository files', async () => {
    const parsed = await workflow()
    for (const step of parsed.jobs.publish!.steps) {
      // Comments are stripped first: a note explaining why the file is not read is
      // not a read. Only executable lines count.
      const body = (step.run ?? '')
        .split('\n')
        .filter((line) => !/^\s*(\/\/|#)/.test(line) && !/^\s*\*/.test(line))
        .join('\n')
      // `package.json` is not there: publish never checks out. Reading it was the
      // reason a tag run died with ENOENT after a successful build.
      expect(body).not.toContain('readFileSync')
      expect(body).not.toContain('package.json')
    }
  })

  it('feeds the package name from verify to publish', async () => {
    const parsed = await workflow()
    expect(parsed.jobs.verify!.outputs?.name).toBe('${{ steps.check.outputs.name }}')
    const skip = parsed.jobs.publish!.steps.find((step) => step.env?.PACKAGE !== undefined)
    expect(skip, 'publish must take the package name from verify').toBeDefined()
    expect(skip!.env!.PACKAGE).toBe('${{ needs.verify.outputs.name }}')
  })
})
