#!/usr/bin/env bun
/**
 * Proves the packed UI kit and its lint plugin work in another project (a
 * gate step, and a step of the release before it publishes):
 *
 * 1. packs both packages with `bun pm pack` (or takes the tarballs given);
 * 2. makes a throwaway consumer project outside the repo and installs the
 *    tarballs there, with every peer dependency the kit names;
 * 3. imports every public subpath under Bun (with the kit's
 *    `test/solid-preload`, which compiles its Solid JSX), and the Node-side
 *    tooling subpaths (`/alchemy`, `/vite`, `/build`) under Node;
 * 4. lints a view that breaks the rules with an `.oxlintrc.json` that
 *    `extends` the plugin's `recommended.json`, and expects the rules to fire;
 * 5. runs the installed `ui-kit advocate install` and expects the UI kit
 *    advocate in the consumer's `.claude/agents/`.
 *
 * Usage: bun packages/ui-kit/scripts/check-install.ts [kit.tgz plugin.tgz]
 * Set `KEEP_CONSUMER=1` to keep the consumer project for a look.
 */
import { mkdtemp, mkdir, readdir, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'

const REPO = resolve(import.meta.dir, '../../..')
const KIT_DIR = join(REPO, 'packages/ui-kit')
const PLUGIN_DIR = join(REPO, 'packages/oxlint-plugin-ui-kit')

/** Subpaths Node runs (the build and deploy tooling), beside Bun. */
export const NODE_SUBPATHS = ['./alchemy', './vite', './build']

/** A rule the bad view below breaks, so the preset must report it. */
const EXPECTED_RULE = 'ui-kit(no-logic-in-jsx)'

const BAD_VIEW = `export function BadView(props: { items: string[] }) {
    return <div>{props.items.length > 0 ? 'some' : 'none'}</div>
}
`

/**
 * The subpaths a consumer imports as modules: every `exports` key but the
 * manifest, CSS, and `*` patterns (`./migrations/*` is SQL files).
 *
 * @example
 * publicSubpaths({ './logic': {}, './ui/styles.css': '', './package.json': '' })
 * // ['./logic']
 */
export function publicSubpaths(
    exports: Readonly<Record<string, unknown>>
): string[] {
    return Object.keys(exports).filter(
        (key) =>
            key !== './package.json' &&
            !key.endsWith('.css') &&
            !key.includes('*')
    )
}

/**
 * The consumer's `package.json`: the two tarballs, the kit's peer
 * dependencies (optional ones too), and oxlint.
 */
export function consumerManifest({
    kit_tarball,
    plugin_tarball,
    peers,
    oxlint,
}: {
    kit_tarball: string
    plugin_tarball: string
    peers: Readonly<Record<string, string>>
    oxlint: string
}): {
    name: string
    private: boolean
    type: string
    dependencies: Record<string, string>
} {
    return {
        name: 'ui-kit-install-check',
        private: true,
        type: 'module',
        dependencies: {
            ...peers,
            '@alecsibilia/ui-kit': `file:${kit_tarball}`,
            '@alecsibilia/oxlint-plugin-ui-kit': `file:${plugin_tarball}`,
            oxlint,
        },
    }
}

async function run({
    cmd,
    cwd,
}: {
    cmd: string[]
    cwd: string
}): Promise<{ code: number; out: string }> {
    const child = Bun.spawn(cmd, { cwd, stdout: 'pipe', stderr: 'pipe' })
    const [stdout, stderr] = await Promise.all([
        new Response(child.stdout).text(),
        new Response(child.stderr).text(),
    ])
    return { code: await child.exited, out: `${stdout}${stderr}` }
}

async function mustRun({ cmd, cwd }: { cmd: string[]; cwd: string }) {
    const result = await run({ cmd, cwd })
    if (result.code !== 0) {
        throw new Error(`${cmd.join(' ')} failed:\n${result.out}`)
    }
    return result.out
}

async function pack({ dir, dest }: { dir: string; dest: string }) {
    await mkdir(dest, { recursive: true })
    await mustRun({
        cmd: [process.execPath, 'pm', 'pack', '--destination', dest],
        cwd: dir,
    })
    const tarball = (await readdir(dest)).find((f) => f.endsWith('.tgz'))
    if (tarball === undefined) throw new Error(`${dir}: no tarball`)
    return join(dest, tarball)
}

async function packedManifest({
    tarball,
    work,
}: {
    tarball: string
    work: string
}) {
    const dest = await mkdtemp(join(work, 'manifest-'))
    await mustRun({
        cmd: ['tar', '-xzf', tarball, 'package/package.json'],
        cwd: dest,
    })
    return Bun.file(join(dest, 'package/package.json')).json()
}

const kb = (bytes: number) => `${(bytes / 1024).toFixed(1)} KB`

async function check({ work, given }: { work: string; given: string[] }) {
    const [kit_tarball, plugin_tarball] =
        given.length === 2
            ? given.map((path) => resolve(path))
            : [
                  await pack({ dir: KIT_DIR, dest: join(work, 'kit') }),
                  await pack({ dir: PLUGIN_DIR, dest: join(work, 'plugin') }),
              ]
    for (const tarball of [kit_tarball, plugin_tarball]) {
        console.log(`${tarball}: ${kb(Bun.file(tarball).size)}`)
    }

    const kit = await packedManifest({ tarball: kit_tarball, work })
    const root = await Bun.file(join(REPO, 'package.json')).json()
    const consumer = join(work, 'consumer')
    await mkdir(join(consumer, 'src/views'), { recursive: true })
    await Bun.write(
        join(consumer, 'package.json'),
        JSON.stringify(
            consumerManifest({
                kit_tarball,
                plugin_tarball,
                peers: kit.peerDependencies,
                oxlint: root.devDependencies.oxlint,
            }),
            null,
            4
        )
    )
    await Bun.write(
        join(consumer, 'bunfig.toml'),
        'preload = ["@alecsibilia/ui-kit/test/solid-preload"]\n'
    )
    await Bun.write(
        join(consumer, '.oxlintrc.json'),
        JSON.stringify({
            extends: [
                './node_modules/@alecsibilia/oxlint-plugin-ui-kit/recommended.json',
            ],
        })
    )
    await Bun.write(join(consumer, 'src/views/bad-view.tsx'), BAD_VIEW)
    await mustRun({ cmd: [process.execPath, 'install'], cwd: consumer })

    const problems: string[] = []
    const subpaths = publicSubpaths(kit.exports)
    for (const subpath of subpaths) {
        const spec = `@alecsibilia/ui-kit${subpath.slice(1)}`
        const bun = await run({
            cmd: [process.execPath, '-e', `await import('${spec}')`],
            cwd: consumer,
        })
        if (bun.code !== 0)
            problems.push(`bun can't import ${spec}:\n${bun.out}`)
    }
    for (const subpath of NODE_SUBPATHS) {
        const spec = `@alecsibilia/ui-kit${subpath.slice(1)}`
        const node = await run({
            cmd: [
                'node',
                '--input-type=module',
                '-e',
                `await import('${spec}')`,
            ],
            cwd: consumer,
        })
        if (node.code !== 0)
            problems.push(`node can't import ${spec}:\n${node.out}`)
    }
    const lint = await run({
        cmd: [join(consumer, 'node_modules/.bin/oxlint'), 'src'],
        cwd: consumer,
    })
    if (!lint.out.includes(EXPECTED_RULE)) {
        problems.push(
            `the extended preset didn't report ${EXPECTED_RULE}:\n${lint.out}`
        )
    }
    const advocate = await run({
        cmd: [
            process.execPath,
            join(consumer, 'node_modules/.bin/ui-kit'),
            'advocate',
            'install',
        ],
        cwd: consumer,
    })
    const installed = await Bun.file(
        join(consumer, '.claude/agents/ui-kit-advocate.md')
    ).exists()
    if (advocate.code !== 0 || !installed) {
        problems.push(
            `ui-kit advocate install didn't install the advocate:\n${advocate.out}`
        )
    }
    console.log(
        `imported ${subpaths.length} subpaths under Bun and ${NODE_SUBPATHS.length} under Node; preset lint ${lint.out.includes(EXPECTED_RULE) ? 'ok' : 'failed'}; advocate install ${installed ? 'ok' : 'failed'}`
    )
    return problems
}

if (import.meta.main) {
    const work = await mkdtemp(join(tmpdir(), 'ui-kit-check-install-'))
    try {
        const problems = await check({ work, given: process.argv.slice(2) })
        for (const problem of problems) console.error(problem)
        process.exitCode = problems.length === 0 ? 0 : 1
    } catch (error) {
        console.error(error instanceof Error ? error.message : String(error))
        process.exitCode = 1
    } finally {
        if (process.env.KEEP_CONSUMER === '1') console.log(`kept ${work}`)
        else await rm(work, { recursive: true, force: true })
    }
}
