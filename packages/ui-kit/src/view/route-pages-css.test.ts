import { join } from 'node:path'

import { describe, expect, it } from 'bun:test'

/**
 * A route page's own CSS (its `*.component.css`) in the page's `<head>`
 * (#947): pages render inside `<NoHydration>`, where Solid registers a lazy
 * module's assets only when the `lazy` call names the module, so the page
 * must be named by its `$$moduleUrl`. Runs route-pages-css.probe.ts
 * (beside this file) under the server build.
 */
describe("a route page's CSS during SSR (Solid server build)", () => {
    it("asks the manifest for the page module's assets and puts its CSS in the head, with no page JS", () => {
        const proc = Bun.spawnSync(
            ['bun', join(import.meta.dir, 'route-pages-css.probe.ts')],
            {
                cwd: join(import.meta.dir, '..', '..'),
                stdout: 'pipe',
                stderr: 'pipe',
            }
        )
        expect(new TextDecoder().decode(proc.stderr)).toBe('')
        expect(proc.exitCode).toBe(0)
        const r = JSON.parse(new TextDecoder().decode(proc.stdout)) as {
            readonly build: string
            readonly asked: readonly string[]
            readonly page: boolean
            readonly cssInHead: boolean
            readonly head: string
        }
        expect(r.build).toBe('server')
        expect(r.page).toBe(true)
        expect(r.asked).toEqual(['src/pages/card-page.tsx'])
        expect(r.cssInHead).toBe(true)
        // A static page ships no JS: the page module is not preloaded.
        expect(r.head).not.toContain('modulepreload')
    })
})
