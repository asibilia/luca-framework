import { existsSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'

/**
 * Finds the command a package installs (`vite`, `wrangler`) the way a
 * package manager's `run` does: the first `node_modules/.bin/<name>` at or
 * above the app. An app-local binary wins; in a Bun workspace the package
 * is usually hoisted to the workspace root's `node_modules/.bin`.
 *
 * Every bin the `ui-kit` command spawns is found here, so none of them
 * assumes `<appDir>/node_modules/.bin`.
 *
 * @param appDir - the app's folder, where the walk starts
 * @param name - the command's name (`.cmd` and `.exe` are tried first on Windows)
 * @returns the absolute path of the first match
 * @throws when there is none, naming the command and where the walk started
 *
 * @example
 * nodeBin({ appDir: 'packages/website', name: 'vite' })
 * // '<repo>/node_modules/.bin/vite' in a workspace with vite hoisted
 */
export function nodeBin({
    appDir,
    name,
}: {
    readonly appDir: string
    readonly name: string
}): string {
    const names =
        process.platform === 'win32'
            ? [`${name}.cmd`, `${name}.exe`, name]
            : [name]
    const start = resolve(appDir)
    let dir = start
    for (;;) {
        for (const file of names) {
            const candidate = join(dir, 'node_modules', '.bin', file)
            if (existsSync(candidate)) return candidate
        }
        const parent = dirname(dir)
        if (parent === dir) {
            throw new Error(
                `${name} not found: no node_modules/.bin/${name} at or above "${start}".`
            )
        }
        dir = parent
    }
}

/**
 * The message for a command that could not be started (the spawn's own
 * error, such as `ENOENT` or `EACCES`), naming the path that was tried.
 *
 * @example
 * spawnFailure({ bin: '/repo/node_modules/.bin/vite', error })
 * // 'could not run /repo/node_modules/.bin/vite: spawnSync ... EACCES'
 */
export function spawnFailure({
    bin,
    error,
}: {
    readonly bin: string
    readonly error: Error
}): string {
    return `could not run ${bin}: ${error.message}`
}
