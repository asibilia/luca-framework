import { copyFileSync, mkdirSync, readdirSync, rmSync } from 'node:fs'
import { join, resolve } from 'node:path'

import type { ResourcesDecl } from '../logic/resources.ts'

/**
 * D1 migrations as Alchemy and wrangler apply them: one folder per
 * database. The sessions database gets the kit's own migrations first
 * (`0000-ui-kit-<file>`, the `sessions` table), then the app's, so one
 * folder holds both and D1's migration table tracks them together.
 */

/** The kit's migrations folder (the package's `migrations/`). */
export const KIT_MIGRATIONS = resolve(import.meta.dirname, '../../migrations')

/** The prefix kit migrations get in an assembled folder (sorts before the app's `0001-...`). */
export const KIT_MIGRATION_PREFIX = '0000-ui-kit-'

/** Where the kit writes generated files for an app (gitignored). */
export const GENERATED_DIR = '.ui-kit'

/** Where the assembled migrations folder of one D1 binding lives (absolute). */
export function migrationsFolder({
    appDir,
    binding,
}: {
    appDir: string
    binding: string
}): string {
    return resolve(appDir, GENERATED_DIR, 'migrations', binding)
}

/** The files an assembled folder holds for one database, in apply order: `[name, source path]`. */
export function migrationPlan({
    appDir,
    resources,
    binding,
}: {
    appDir: string
    resources: ResourcesDecl
    binding: string
}): [string, string][] {
    const kit: [string, string][] =
        resources.sessions?.database === binding
            ? readdirSync(KIT_MIGRATIONS)
                  .filter((file) => file.endsWith('.sql'))
                  .sort()
                  .map((file) => [
                      `${KIT_MIGRATION_PREFIX}${file}`,
                      join(KIT_MIGRATIONS, file),
                  ])
            : []
    const dir = resources.d1?.[binding]?.migrations
    const app: [string, string][] =
        dir === undefined
            ? []
            : readdirSync(resolve(appDir, dir))
                  .filter((file) => file.endsWith('.sql'))
                  .sort()
                  .map((file) => [file, resolve(appDir, dir, file)])
    return [...kit, ...app]
}

/**
 * Writes each D1 database's assembled migrations folder under
 * `<appDir>/.ui-kit/migrations/<binding>/` and returns the folders by
 * binding (absolute paths).
 */
export function assembleMigrations({
    appDir,
    resources,
}: {
    appDir: string
    resources: ResourcesDecl
}): Readonly<Record<string, string>> {
    const out: Record<string, string> = {}
    for (const binding of Object.keys(resources.d1 ?? {})) {
        const dir = migrationsFolder({ appDir, binding })
        rmSync(dir, { recursive: true, force: true })
        mkdirSync(dir, { recursive: true })
        for (const [name, source] of migrationPlan({
            appDir,
            resources,
            binding,
        })) {
            copyFileSync(source, join(dir, name))
        }
        out[binding] = dir
    }
    return out
}
