import { spawnSync } from 'node:child_process'
import { resolve } from 'node:path'

import {
    describeAdvocateInstall,
    installAdvocate,
    shippedAdvocate,
} from './advocate.ts'
import { loadSeoTables } from './app-modules.ts'
import { checkApp } from './check.ts'
import {
    applyFeaturePlan,
    describeFeaturePlan,
    planFeatureAdd,
    planFeatureRemove,
} from './feature-scaffold.ts'
import { featureFiles, readAppFeatures } from './feature.ts'
import { measureCpu } from './measure-cpu.ts'
import { prerender } from './prerender.ts'
import { preview } from './preview.ts'
import { seoFiles } from './seo-files.ts'

import { nodeBin, spawnFailure } from '../vite/node-bin.ts'
import { PRERENDER_BUILD_ENV } from '../vite/worker-build.ts'

/**
 * The `ui-kit` command (run by Bun, in the app's folder):
 *
 * - `ui-kit prerender`: the prerender build, then each `render:
 *   "prerender"` page into `dist/client`, and `_headers`;
 * - `ui-kit seo-files`: `dist/client/sitemap.xml` and `robots.txt`;
 * - `ui-kit preview [--port N] [--media-origin O]`: the built app on local workerd;
 * - `ui-kit measure-cpu [path] [count] | --cold [runs] [path]`: CPU per
 *   request on local workerd;
 * - `ui-kit check`: the import-graph and migration checks;
 * - `ui-kit feature <name>`: a feature's files across the layers;
 *   `--add` scaffolds a new feature's starter files and wires them in;
 *   `--remove` shows what deleting the feature would do, and `--remove
 *   --yes` does it;
 * - `ui-kit advocate install [--force]`: the UI kit advocate (a Claude
 *   Code subagent that reviews plans against the kit) into the app's
 *   `.claude/agents/`; `--force` replaces a different copy.
 */
const USAGE =
    'usage: ui-kit prerender | seo-files | preview [--port N] [--media-origin O] | measure-cpu [args] | check | feature <name> [--add | --remove [--yes]] | advocate install [--force]'

const FEATURE_USAGE = 'usage: ui-kit feature <name> [--add | --remove [--yes]]'

const ADVOCATE_USAGE = 'usage: ui-kit advocate install [--force]'

/**
 * `vite build` for the prerender pass, with the `vite` found at or above
 * the app (`nodeBin`, so a workspace-hoisted one is found). Prints why
 * when vite is missing, can't be started or fails.
 *
 * @returns 0 when the build passed, else the exit code to return
 */
function prerenderBuild(appDir: string): number {
    let vite: string
    try {
        vite = nodeBin({ appDir, name: 'vite' })
    } catch (error) {
        console.error(
            `ui-kit prerender: ${error instanceof Error ? error.message : String(error)}`
        )
        return 1
    }
    const built = spawnSync(vite, ['build'], {
        cwd: appDir,
        stdio: 'inherit',
        env: { ...process.env, [PRERENDER_BUILD_ENV]: 'prerender' },
    })
    if (built.error !== undefined) {
        console.error(
            `ui-kit prerender: ${spawnFailure({ bin: vite, error: built.error })}`
        )
        return 1
    }
    if (built.status === 0) return 0
    console.error(
        `ui-kit prerender: ${vite} build exited with ${built.status ?? built.signal}`
    )
    return built.status ?? 1
}

/** `ui-kit advocate install [--force]`. */
function advocate({
    appDir,
    args,
}: {
    appDir: string
    args: readonly string[]
}): number {
    const [action, ...flags] = args
    if (action !== 'install' || flags.some((flag) => flag !== '--force')) {
        console.error(ADVOCATE_USAGE)
        return 1
    }
    const install = installAdvocate({
        appDir,
        source: shippedAdvocate(),
        force: flags.includes('--force'),
    })
    const line = describeAdvocateInstall({ install })
    if (install.status === 'refused') {
        console.error(line)
        return 1
    }
    console.log(line)
    return 0
}

/** `ui-kit feature <name> [--add | --remove [--yes]]`. */
function feature({
    appDir,
    args,
}: {
    appDir: string
    args: readonly string[]
}): number {
    const flags = new Set(args.filter((a) => a.startsWith('--')))
    const names = args.filter((a) => !a.startsWith('--'))
    const known = new Set(['--add', '--remove', '--yes'])
    const name = names[0]
    if (
        name === undefined ||
        names.length > 1 ||
        [...flags].some((f) => !known.has(f)) ||
        (flags.has('--add') && flags.has('--remove')) ||
        (flags.has('--yes') && !flags.has('--remove'))
    ) {
        console.error(FEATURE_USAGE)
        return 1
    }
    if (flags.has('--add') || flags.has('--remove')) {
        const plan = flags.has('--add')
            ? planFeatureAdd({ appDir, name })
            : planFeatureRemove({ appDir, name })
        // Adding only writes new files (never over one), so it runs at
        // once; removing deletes, so without `--yes` it is a dry run.
        const apply = flags.has('--add') || flags.has('--yes')
        if (plan.problems.length === 0 && apply) {
            applyFeaturePlan({ appDir, plan })
        }
        const report = describeFeaturePlan({ plan, applied: apply })
        if (plan.problems.length > 0) {
            console.error(report)
            return 1
        }
        console.log(report)
        if (!apply)
            console.log(
                `Run \`ui-kit feature ${name} --remove --yes\` to do it.`
            )
        else if (flags.has('--add')) {
            console.log('Run your formatter and `bun test` on the new files.')
        }
        return 0
    }
    const features = readAppFeatures(appDir)
    for (const file of featureFiles({ appDir, name, features })) {
        console.log(file)
    }
    return 0
}

export async function main(args: readonly string[]): Promise<number> {
    const appDir = process.cwd()
    const [command, ...rest] = args
    switch (command) {
        case 'prerender': {
            const built = prerenderBuild(appDir)
            if (built !== 0) return built
            await prerender({ appDir })
            return 0
        }
        case 'seo-files': {
            const files = await seoFiles(await loadSeoTables(appDir))
            const client = resolve(appDir, 'dist/client')
            await Bun.write(resolve(client, 'sitemap.xml'), files.sitemap)
            await Bun.write(resolve(client, 'robots.txt'), files.robots)
            if (files.skipped.length > 0) {
                console.warn(
                    `sitemap: no provider for ${files.skipped.join(', ')} (left out)`
                )
            }
            console.log('wrote dist/client/sitemap.xml and robots.txt')
            return 0
        }
        case 'preview':
            return preview({ appDir, args: rest })
        case 'measure-cpu':
            await measureCpu({ appDir, args: rest })
            return 0
        case 'check': {
            const problems = checkApp(appDir)
            for (const problem of problems) console.error(problem)
            console.log(
                problems.length === 0
                    ? 'ui-kit check: no problems'
                    : `ui-kit check: ${problems.length} problem(s)`
            )
            return problems.length === 0 ? 0 : 1
        }
        case 'feature':
            return feature({ appDir, args: rest })
        case 'advocate':
            return advocate({ appDir, args: rest })
        default:
            console.error(USAGE)
            return 1
    }
}
