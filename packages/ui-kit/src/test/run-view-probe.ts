import { dirname, extname, join } from 'node:path'

/**
 * Runs a view probe (`<name>.view.probe.tsx`) in a child Bun under Solid's
 * browser build (`--conditions=browser`) with the kit's DOM preload
 * (`test/dom-preload`), and returns the JSON it printed. This keeps view
 * tests under plain `bun test`, which loads Solid's server build.
 *
 * @param probe - the probe file's absolute path
 * @returns the probe's last line of output, parsed as JSON
 * @throws when the probe exits non-zero, writes to stderr, or prints no JSON
 *
 * @example
 * const out = runViewProbe({ probe: join(import.meta.dir, 'notes-panel.view.probe.tsx') })
 */
export function runViewProbe({ probe }: { probe: string }): unknown {
    const preload = join(
        import.meta.dir,
        `dom-preload${extname(import.meta.path)}`
    )
    const proc = Bun.spawnSync(
        [process.execPath, '--conditions=browser', '--preload', preload, probe],
        { cwd: dirname(probe), stdout: 'pipe', stderr: 'pipe' }
    )
    const stdout = proc.stdout.toString()
    const stderr = proc.stderr.toString()
    if (proc.exitCode !== 0 || stderr.trim() !== '') {
        throw new Error(
            `view probe ${probe} failed (exit ${proc.exitCode}):\n${stderr}${stdout}`
        )
    }
    const last = stdout.trim().split('\n').at(-1) ?? ''
    try {
        return JSON.parse(last)
    } catch {
        throw new Error(
            `view probe ${probe} printed no JSON on its last line:\n${stdout}`
        )
    }
}
