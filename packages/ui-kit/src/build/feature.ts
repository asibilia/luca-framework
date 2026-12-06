import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative, resolve } from 'node:path'

import { readFeatures } from './feature-registry.ts'

/** Does a base name (file or folder) belong to feature `name`: `<name>`, `<name>.…` or `<name>-…`? */
const belongsTo = (entry: string, name: string) =>
    entry === name ||
    entry.startsWith(`${name}.`) ||
    entry.startsWith(`${name}-`)

/**
 * `ui-kit feature <name>`: a feature's files across a layer-first app's
 * layers. Base names are feature names (`planner.model.ts`,
 * `planner-island.tsx`, `planner-trace.model.ts`), so the feature is every
 * file under `src/` whose name starts with `<name>.` or `<name>-`, plus
 * every file in a feature subfolder named that way (`views/planner/`),
 * listed by layer folder.
 *
 * `features` is the app's registered feature list (`readAppFeatures`): a
 * file that belongs to a longer registered feature is that feature's, not
 * this one's, so `plan` does not list `plan-detail-page.tsx` when
 * `plan-detail` is registered (the same rule as lint's `feature-name`).
 */
export function featureFiles({
    appDir,
    name,
    features = [],
}: {
    readonly appDir: string
    readonly name: string
    readonly features?: readonly string[]
}): string[] {
    const longer = features.filter((f) => f !== name && belongsTo(f, name))
    const owned = (entry: string) =>
        belongsTo(entry, name) && !longer.some((f) => belongsTo(entry, f))
    const all = (dir: string): string[] =>
        readdirSync(dir).flatMap((entry) => {
            const full = join(dir, entry)
            return statSync(full).isDirectory() ? all(full) : [full]
        })
    const walk = (dir: string): string[] =>
        existsSync(dir)
            ? readdirSync(dir).flatMap((entry) => {
                  const full = join(dir, entry)
                  if (statSync(full).isDirectory()) {
                      return owned(entry) ? all(full) : walk(full)
                  }
                  return owned(entry) ? [full] : []
              })
            : []
    return walk(resolve(appDir, 'src'))
        .map((file) => relative(appDir, file))
        .sort()
}

/** The app's `.oxlintrc.json` path. */
export const appLintConfig = (appDir: string) =>
    resolve(appDir, '.oxlintrc.json')

/** The app's registered features (`settings["ui-kit"].features` in `.oxlintrc.json`), or []. */
export function readAppFeatures(appDir: string): string[] {
    const config = appLintConfig(appDir)
    if (!existsSync(config)) return []
    return readFeatures(readFileSync(config, 'utf8')) ?? []
}
