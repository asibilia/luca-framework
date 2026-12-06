#!/usr/bin/env bun
/**
 * Plans the release workflow's run on a push to `main`, from
 * `changeset status` and npm's registry. It writes these outputs to
 * `$GITHUB_OUTPUT` (or prints them, run by hand):
 *
 *   pending          `true` when changesets are pending: open or update the
 *                    Version PR
 *   title            the Version PR's title and commit message, such as
 *                    `chore(release): version packages (luca@14.0.0-alpha.0)`
 *   version          `@alecsibilia/luca`'s version
 *   publish          `true` when no changesets are pending and that version
 *                    isn't on npm yet: run the publish job
 *   ui_kit_version   the UI kit group's version (`@alecsibilia/ui-kit` and
 *                    `@alecsibilia/oxlint-plugin-ui-kit`, one fixed group)
 *   ui_kit_publish   `true` when no changesets are pending and either
 *                    package's version isn't on npm yet: run the UI kit's
 *                    publish job
 *
 * Usage: bun scripts/release-plan.ts
 */
import { appendFile, mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { z } from 'zod'

const REPO_ROOT = join(import.meta.dir, '..')

/**
 * The published packages, by publish job. A group's packages share one
 * version (a changesets `fixed` group), so its first package's version is
 * the group's.
 */
const PUBLISH_GROUPS = [
    { output: '', dirs: ['packages/luca'] },
    {
        output: 'ui_kit_',
        dirs: ['packages/ui-kit', 'packages/oxlint-plugin-ui-kit'],
    },
] as const

/** npm's public registry. */
const NPM_REGISTRY = 'https://registry.npmjs.org'

const TITLE = 'chore(release): version packages'

const StatusSchema = z.looseObject({
    changesets: z.array(z.looseObject({ id: z.string() })),
    releases: z.array(
        z.looseObject({
            name: z.string(),
            oldVersion: z.string(),
            newVersion: z.string(),
        })
    ),
})

const ManifestSchema = z.looseObject({ name: z.string(), version: z.string() })

/** The release plan `changeset status` makes from the pending changesets. */
const releasePlan = async ({ work_dir }: { work_dir: string }) => {
    const output = join(work_dir, 'status.json')
    const child = Bun.spawn(
        [process.execPath, 'x', 'changeset', 'status', `--output=${output}`],
        { cwd: REPO_ROOT, stdout: 'inherit', stderr: 'inherit' }
    )
    const exit_code = await child.exited
    if (exit_code !== 0) {
        throw new Error(`changeset status exited ${exit_code}`)
    }
    return StatusSchema.parse(await Bun.file(output).json())
}

/** Whether npm's registry has this version of the package. */
const onNpm = async ({
    name,
    version,
}: {
    name: string
    version: string
}): Promise<boolean> => {
    const url = `${NPM_REGISTRY}/${name.replace('/', '%2f')}/${version}`
    const response = await fetch(url, { signal: AbortSignal.timeout(30_000) })
    if (response.status === 404) return false
    if (!response.ok) {
        throw new Error(
            `Couldn't read ${name}@${version} from npm (${response.status} ${response.statusText})`
        )
    }
    return true
}

/**
 * The Version PR's title, naming each package it bumps without its scope.
 *
 * @example
 * versionTitle([{ name: '@alecsibilia/luca', oldVersion: '13.0.1', newVersion: '14.0.0-alpha.0' }])
 * // 'chore(release): version packages (luca@14.0.0-alpha.0)'
 */
const versionTitle = (releases: z.infer<typeof StatusSchema>['releases']) => {
    const bumped = releases
        .filter((release) => release.newVersion !== release.oldVersion)
        .map(
            (release) =>
                `${release.name.replace(/^@[^/]+\//, '')}@${release.newVersion}`
        )
    return bumped.length === 0 ? TITLE : `${TITLE} (${bumped.join(', ')})`
}

/** A publish group's outputs: its version, and whether to publish it. */
const groupPlan = async ({
    group,
    pending,
}: {
    group: (typeof PUBLISH_GROUPS)[number]
    pending: boolean
}) => {
    const manifests = await Promise.all(
        group.dirs.map(async (dir) =>
            ManifestSchema.parse(
                await Bun.file(join(REPO_ROOT, dir, 'package.json')).json()
            )
        )
    )
    const missing = pending
        ? []
        : (
              await Promise.all(
                  manifests.map(async (manifest) => !(await onNpm(manifest)))
              )
          ).filter(Boolean)
    const [first] = manifests
    if (first === undefined) throw new Error('A publish group has no packages')
    return {
        [`${group.output}version`]: first.version,
        [`${group.output}publish`]: String(missing.length > 0),
    }
}

const plan = async ({ work_dir }: { work_dir: string }) => {
    const status = await releasePlan({ work_dir })
    const pending = status.changesets.length > 0
    const groups = await Promise.all(
        PUBLISH_GROUPS.map((group) => groupPlan({ group, pending }))
    )
    return Object.assign(
        {
            pending: String(pending),
            title: versionTitle(status.releases),
        },
        ...groups
    )
}

const work_dir = await mkdtemp(join(tmpdir(), 'luca-release-plan-'))
try {
    const lines = Object.entries(await plan({ work_dir })).map(
        ([key, value]) => `${key}=${value}\n`
    )
    const github_output = process.env.GITHUB_OUTPUT
    if (github_output !== undefined) {
        await appendFile(github_output, lines.join(''))
    }
    process.stdout.write(lines.join(''))
} catch (error) {
    console.error(error instanceof Error ? error.message : String(error))
    process.exitCode = 1
} finally {
    await rm(work_dir, { recursive: true, force: true })
}
