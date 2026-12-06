import { existsSync, readdirSync, statSync } from 'node:fs'
import { join, relative, resolve } from 'node:path'

/**
 * `ui-kit feature <name>`: a feature's files across a layer-first app's
 * layers. Base names are feature names (`planner.model.ts`,
 * `planner-island.tsx`, `planner-trace.model.ts`), so the feature is every
 * file under `src/` whose name starts with `<name>.` or `<name>-`, listed
 * by layer folder.
 */
export function featureFiles({
    appDir,
    name,
}: {
    readonly appDir: string
    readonly name: string
}): string[] {
    const src = resolve(appDir, 'src')
    const walk = (dir: string): string[] =>
        existsSync(dir)
            ? readdirSync(dir).flatMap((entry) => {
                  const full = join(dir, entry)
                  if (statSync(full).isDirectory()) return walk(full)
                  return entry.startsWith(`${name}.`) ||
                      entry.startsWith(`${name}-`)
                      ? [relative(appDir, full)]
                      : []
              })
            : []
    return walk(src).sort()
}
