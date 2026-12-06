import { spawnSync } from 'node:child_process'
import { resolve } from 'node:path'

import { loadSeoTables } from './app-modules.ts'
import { checkApp } from './check.ts'
import { featureFiles } from './feature.ts'
import { measureCpu } from './measure-cpu.ts'
import { prerender } from './prerender.ts'
import { preview } from './preview.ts'
import { seoFiles } from './seo-files.ts'

import { PRERENDER_BUILD_ENV } from '../vite/worker-build.ts'

/**
 * The `ui-kit` command (run by Bun, in the app's folder):
 *
 * - `ui-kit prerender`: the prerender build, then each `render:
 *   "prerender"` page into `dist/client`, and `_headers`;
 * - `ui-kit seo-files`: `dist/client/sitemap.xml` and `robots.txt`;
 * - `ui-kit preview [--port N]`: the built app on local workerd;
 * - `ui-kit measure-cpu [path] [count] | --cold [runs] [path]`: CPU per
 *   request on local workerd;
 * - `ui-kit check`: the import-graph and migration checks;
 * - `ui-kit feature <name>`: a feature's files across the layers.
 */
const USAGE =
    'usage: ui-kit prerender | seo-files | preview [--port N] | measure-cpu [args] | check | feature <name>'

export async function main(args: readonly string[]): Promise<number> {
    const appDir = process.cwd()
    const [command, ...rest] = args
    switch (command) {
        case 'prerender': {
            const vite = resolve(appDir, 'node_modules/.bin/vite')
            const built = spawnSync(vite, ['build'], {
                cwd: appDir,
                stdio: 'inherit',
                env: { ...process.env, [PRERENDER_BUILD_ENV]: 'prerender' },
            })
            if (built.status !== 0) return built.status ?? 1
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
        case 'feature': {
            const name = rest[0]
            if (name === undefined) {
                console.error('usage: ui-kit feature <name>')
                return 1
            }
            for (const file of featureFiles({ appDir, name })) console.log(file)
            return 0
        }
        default:
            console.error(USAGE)
            return 1
    }
}
