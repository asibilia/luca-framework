#!/usr/bin/env bun
/**
 * Proves the packed UI kit and its lint plugin work in another project (a
 * gate step, and a step of the release before it publishes):
 *
 * 1. packs both packages with `bun pm pack` (or takes the tarballs given);
 * 2. fails if any third-party version the two packages pin exactly was
 *    published less than 5 days ago (from the npm registry);
 * 3. makes a throwaway consumer project outside the repo whose
 *    `bunfig.toml` sets a 5-day `minimumReleaseAge` and excludes exactly
 *    the two kit names, and installs the tarballs there, with every peer
 *    dependency the kit names;
 * 4. imports every public subpath under Bun (with the kit's
 *    `test/solid-preload`, which compiles its Solid JSX), and the Node-side
 *    tooling subpaths (`/alchemy`, `/vite`, `/build`) under Node, and runs
 *    a view probe that mounts and clicks a kit `/ui` part with `/test/view`
 *    (`--conditions=browser` with the kit's `test/dom-preload`);
 * 5. lints a view that breaks the rules with an `.oxlintrc.json` that
 *    `extends` the plugin's `recommended.json`, and expects the rules to fire;
 * 6. runs the installed `ui-kit advocate install` and expects the UI kit
 *    advocate in the consumer's `.claude/agents/`.
 *
 * Usage: bun packages/ui-kit/scripts/check-install.ts [kit.tgz plugin.tgz]
 * Set `KEEP_CONSUMER=1` to keep the consumer project for a look.
 */
import { existsSync } from 'node:fs'
import { mkdtemp, mkdir, readdir, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'

const REPO = resolve(import.meta.dir, '../../..')
const KIT_DIR = join(REPO, 'packages/ui-kit')
const PLUGIN_DIR = join(REPO, 'packages/oxlint-plugin-ui-kit')

/** Subpaths Node runs (the build and deploy tooling), beside Bun. */
export const NODE_SUBPATHS = ['./alchemy', './vite', './build']

/** Optional CodeMirror + Yjs peers, installed only by apps using `/elements/editor` (or live room docs). */
export const EDITOR_PEERS: readonly string[] = [
    '@codemirror/commands',
    '@codemirror/lang-javascript',
    '@codemirror/language',
    '@codemirror/state',
    '@codemirror/view',
    '@lezer/highlight',
    'lib0',
    'y-codemirror.next',
    'y-protocols',
    'yjs',
]

/** The subpath that requires {@link EDITOR_PEERS}. */
export const EDITOR_SUBPATH = './elements/editor'

const VITE_SMOKE_HTML = `<!doctype html>
<html><body><script type="module" src="./main.tsx"></script></body></html>
`

const VITE_SMOKE_ENTRY = `import { matchTag } from '@alecsibilia/ui-kit/logic'
import { Button } from '@alecsibilia/ui-kit/ui'

console.log(Button, matchTag)
`

const VITE_SMOKE_CONFIG = `import solid from '@solidjs/vite-plugin'
import { defineConfig } from 'vite'

export default defineConfig({
    plugins: [solid()],
    build: { outDir: 'dist' },
})
`

/** A rule the bad view below breaks, so the preset must report it. */
const EXPECTED_RULE = 'ui-kit(no-logic-in-jsx)'

const BAD_VIEW = `export function BadView(props: { items: string[] }) {
    return <div>{props.items.length > 0 ? 'some' : 'none'}</div>
}
`

/** A tiny view on a kit `/ui` part, for the view probe below. */
const PROBE_VIEW = `import { Button } from '@alecsibilia/ui-kit/ui'

export function ProbeView(props: {
    readonly state: { readonly count: number }
    readonly send: (msg: { readonly _tag: 'Clicked' }) => void
}) {
    return <Button onClick={() => props.send({ _tag: 'Clicked' })}>Add one</Button>
}
`

/**
 * A view probe, run as an app runs one (`--conditions=browser` with the
 * kit's `test/dom-preload`): it mounts the view, clicks the kit button and
 * prints the Messages sent.
 */
const VIEW_PROBE = `import { renderView } from '@alecsibilia/ui-kit/test/view'

import { ProbeView } from './probe-view.tsx'

const view = renderView({ view: ProbeView, state: { count: 0 } })
view.click('button', 'Add one')
console.log(JSON.stringify({ sent: view.sent }))
`

/** What the view probe prints when the click reached `send`. */
const VIEW_PROBE_OUT = JSON.stringify({ sent: [{ _tag: 'Clicked' }] })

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

/** The two kit packages: the only names a consumer excludes from its age. */
export const KIT_PACKAGES = [
    '@alecsibilia/ui-kit',
    '@alecsibilia/oxlint-plugin-ui-kit',
]

/** Bun's `minimumReleaseAge` the consumer installs under: 5 days. */
export const RELEASE_AGE_SECONDS = 5 * 24 * 60 * 60

/**
 * The consumer's `bunfig.toml`: the kit's Solid preload, and a 5-day
 * release age that excludes exactly the two kit packages, as the README
 * tells an app to write it.
 */
export function consumerBunfig(): string {
    const excludes = KIT_PACKAGES.map((name) => `"${name}"`).join(', ')
    return [
        'preload = ["@alecsibilia/ui-kit/test/solid-preload"]',
        '',
        '[install]',
        `minimumReleaseAge = ${RELEASE_AGE_SECONDS}`,
        `minimumReleaseAgeExcludes = [${excludes}]`,
        '',
    ].join('\n')
}

const EXACT_VERSION = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/

/**
 * The third-party versions a manifest pins exactly (`name@version`), from
 * its dependencies and peers. Ranges and the kit's own names are left out.
 *
 * @example
 * thirdPartyPins({ peerDependencies: { effect: '4.2.0', vite: '^8.4.1' } })
 * // ['effect@4.2.0']
 */
export function thirdPartyPins(manifest: {
    dependencies?: Readonly<Record<string, string>>
    peerDependencies?: Readonly<Record<string, string>>
}): string[] {
    const pins = new Set<string>()
    for (const deps of [manifest.dependencies, manifest.peerDependencies]) {
        for (const [name, version] of Object.entries(deps ?? {})) {
            if (KIT_PACKAGES.includes(name)) continue
            if (!EXACT_VERSION.test(version)) continue
            pins.add(`${name}@${version}`)
        }
    }
    return [...pins]
}

/**
 * The pins published less than 5 days before `now`, or with no known
 * publish time.
 *
 * @example
 * youngPins({ pins: ['a@1.0.0'], published: { 'a@1.0.0': '2026-12-06' },
 *     now: new Date('2026-12-07') })
 * // ['a@1.0.0']
 */
export function youngPins({
    pins,
    published,
    now,
}: {
    pins: readonly string[]
    published: Readonly<Record<string, string>>
    now: Date
}): string[] {
    const cutoff = now.getTime() - RELEASE_AGE_SECONDS * 1000
    return pins.filter((pin) => {
        const time = published[pin]
        if (time === undefined) return true
        const at = Date.parse(time)
        return Number.isNaN(at) || at > cutoff
    })
}

/** Splits `name@version`, keeping a scope's leading `@` in the name. */
function splitPin(pin: string): { name: string; version: string } {
    const at = pin.lastIndexOf('@')
    return { name: pin.slice(0, at), version: pin.slice(at + 1) }
}

/** Each pin's publish time, from the npm registry's `time` field. */
async function publishTimes(
    pins: readonly string[]
): Promise<Record<string, string>> {
    const published: Record<string, string> = {}
    for (const pin of pins) {
        const { name, version } = splitPin(pin)
        const url = `https://registry.npmjs.org/${name.replace('/', '%2F')}`
        const response = await fetch(url)
        if (!response.ok) {
            throw new Error(`${url}: ${response.status}`)
        }
        const body = (await response.json()) as {
            time?: Record<string, string>
        }
        const time = body.time?.[version]
        if (time !== undefined) published[pin] = time
    }
    return published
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
    const plugin = await packedManifest({ tarball: plugin_tarball, work })
    const pins = [...new Set([kit, plugin].flatMap(thirdPartyPins))]
    const young = youngPins({
        pins,
        published: await publishTimes(pins),
        now: new Date(),
    })
    if (young.length > 0) {
        throw new Error(
            `the kit pins versions younger than 5 days, which an app with a 5-day minimumReleaseAge can't install: ${young.join(', ')}`
        )
    }
    console.log(`${pins.length} third-party pins are older than 5 days`)
    const root = await Bun.file(join(REPO, 'package.json')).json()
    const editorPeerSet = new Set(EDITOR_PEERS)
    const corePeers = Object.fromEntries(
        Object.entries<string>(kit.peerDependencies).filter(
            ([name]) => !editorPeerSet.has(name)
        )
    )
    const consumer = join(work, 'consumer')
    await mkdir(join(consumer, 'src/views'), { recursive: true })
    await Bun.write(
        join(consumer, 'package.json'),
        JSON.stringify(
            consumerManifest({
                kit_tarball,
                plugin_tarball,
                peers: corePeers,
                oxlint: root.devDependencies.oxlint,
            }),
            null,
            4
        )
    )
    await Bun.write(join(consumer, 'bunfig.toml'), consumerBunfig())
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
    for (const peer of EDITOR_PEERS) {
        if (existsSync(join(consumer, 'node_modules', peer))) {
            problems.push(
                `core consumer unexpectedly installed optional editor peer ${peer}`
            )
        }
    }
    const coreSubpaths = publicSubpaths(kit.exports).filter(
        (subpath) => subpath !== EDITOR_SUBPATH
    )
    for (const subpath of coreSubpaths) {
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
    // Minimal Vite build without CodeMirror or Yjs installed.
    const viteSmoke = join(consumer, 'vite-smoke')
    await Bun.write(join(viteSmoke, 'index.html'), VITE_SMOKE_HTML)
    await Bun.write(join(viteSmoke, 'main.tsx'), VITE_SMOKE_ENTRY)
    await Bun.write(join(viteSmoke, 'vite.config.ts'), VITE_SMOKE_CONFIG)
    const viteBuild = await run({
        cmd: [join(consumer, 'node_modules/.bin/vite'), 'build'],
        cwd: viteSmoke,
    })
    if (viteBuild.code !== 0) {
        problems.push(
            `core consumer Vite build failed without editor peers:\n${viteBuild.out}`
        )
    }
    // Its own folder with an empty bunfig: the consumer's top-level
    // `test/solid-preload` must not load (under `--conditions=browser` it is
    // the node-only guard), just as an app's `[test]` preload doesn't.
    const probeDir = join(consumer, 'view-probe')
    await Bun.write(join(probeDir, 'bunfig.toml'), '')
    await Bun.write(join(probeDir, 'probe-view.tsx'), PROBE_VIEW)
    await Bun.write(join(probeDir, 'probe.view.probe.tsx'), VIEW_PROBE)
    const viewProbe = await run({
        cmd: [
            process.execPath,
            '--conditions=browser',
            '--preload',
            '@alecsibilia/ui-kit/test/dom-preload',
            'probe.view.probe.tsx',
        ],
        cwd: probeDir,
    })
    if (viewProbe.code !== 0 || !viewProbe.out.includes(VIEW_PROBE_OUT)) {
        problems.push(
            `a view probe can't run with test/dom-preload and /test/view:\n${viewProbe.out}`
        )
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

    // Second consumer: with the 10 optional editor peers installed, imports /elements/editor.
    const editorConsumer = join(work, 'editor-consumer')
    await mkdir(editorConsumer, { recursive: true })
    await Bun.write(
        join(editorConsumer, 'package.json'),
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
    await Bun.write(join(editorConsumer, 'bunfig.toml'), consumerBunfig())
    await mustRun({ cmd: [process.execPath, 'install'], cwd: editorConsumer })
    const editorImport = await run({
        cmd: [
            process.execPath,
            '-e',
            "const m = await import('@alecsibilia/ui-kit/elements/editor'); if (typeof m.CodeEditorSurface !== 'function' || typeof m.CollabTextSurface !== 'function' || typeof m.CollabText !== 'function') throw new Error('missing editor exports')",
        ],
        cwd: editorConsumer,
    })
    if (editorImport.code !== 0) {
        problems.push(
            `editor consumer can't import @alecsibilia/ui-kit/elements/editor:\n${editorImport.out}`
        )
    }
    console.log(
        `imported ${coreSubpaths.length} core subpaths under Bun (no editor peers) and ${NODE_SUBPATHS.length} under Node; vite build ${viteBuild.code === 0 ? 'ok' : 'failed'}; /elements/editor ${editorImport.code === 0 ? 'ok' : 'failed'}; preset lint ${lint.out.includes(EXPECTED_RULE) ? 'ok' : 'failed'}; advocate install ${installed ? 'ok' : 'failed'}`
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
