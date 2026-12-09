/**
 * Setup and helpers for `client-nav.e2e.ts`: Playwright (from `PLAYWRIGHT`
 * or Bun's global install), the server's origin (`BASE`, or `TARGET` with
 * `DEV_PORT` / `PREVIEW_PORT`), the check log, and island / navigation
 * probes run in the page.
 */
import { homedir } from 'node:os'
import { join } from 'node:path'

import type { Page } from 'playwright'

export const { chromium } = (await import(
    process.env.PLAYWRIGHT ??
        join(homedir(), '.bun/install/global/node_modules/playwright/index.mjs')
)) as typeof import('playwright')

export const PORT =
    process.env.TARGET === 'preview'
        ? (process.env.PREVIEW_PORT ?? '5401')
        : (process.env.DEV_PORT ?? '5400')
export const BASE = process.env.BASE ?? `http://127.0.0.1:${PORT}`
export const PLAN = '/plans/voltar-main'
export const failures: string[] = []
export const check = (ok: boolean, what: string, detail?: unknown): void => {
    console.log(
        `${ok ? 'ok  ' : 'FAIL'} ${what}${detail === undefined ? '' : ` ${JSON.stringify(detail)}`}`
    )
    if (!ok) failures.push(what)
}

export interface NavDetail {
    readonly url: string
    readonly totalMs: number
    readonly fetchMs: number
    readonly swapMs: number
    readonly hydrateMs: number
    readonly persisted: number
    readonly islands: number
    readonly forgotten: number
}

/** Island state: per root, bound delegated handlers and `_hk` nodes. */
export const islandState = (page: Page) =>
    page.evaluate(() => {
        const roots = [
            ...document.querySelectorAll('[data-kit-island-id]'),
        ].map((el) => {
            let bound = 0
            for (const node of el.querySelectorAll('*'))
                if (Object.keys(node).some((k) => k.startsWith('_$$')))
                    bound += 1
            return { name: el.getAttribute('data-kit-island') ?? '', bound }
        })
        const hy = (window as unknown as { _$HY: { r: object } })._$HY
        return { roots, rKeys: Object.keys(hy.r).length }
    })

export const boundByName = (
    roots: ReadonlyArray<{ name: string; bound: number }>
) => {
    const out: Record<string, number> = {}
    for (const r of roots) out[r.name] = (out[r.name] ?? 0) + r.bound
    return out
}

export async function clickAndWaitNav(
    page: Page,
    selector: string
): Promise<NavDetail> {
    const done = page.evaluate(
        () =>
            new Promise<NavDetail>((resolve) =>
                window.addEventListener(
                    'kit:page-load',
                    (e) => resolve((e as CustomEvent<NavDetail>).detail),
                    { once: true }
                )
            )
    )
    await page.click(selector)
    return done
}

export async function waitInteractive(page: Page): Promise<void> {
    await page.waitForFunction(
        () =>
            (window as unknown as { _$HY?: { done?: boolean } })._$HY?.done ===
            true
    )
}

export async function trackCspViolations(page: Page): Promise<void> {
    await page.addInitScript(() => {
        const w = window as unknown as { __cspViolations: string[] }
        w.__cspViolations = []
        document.addEventListener('securitypolicyviolation', (event) => {
            w.__cspViolations.push(
                `${event.violatedDirective}: ${event.blockedURI || event.sample || '(inline)'}`
            )
        })
    })
}

export async function readCspViolations(page: Page): Promise<string[]> {
    return page.evaluate(
        () =>
            (window as unknown as { __cspViolations?: string[] })
                .__cspViolations ?? []
    )
}

export async function clearCspViolations(page: Page): Promise<void> {
    await page.evaluate(() => {
        ;(window as unknown as { __cspViolations: string[] }).__cspViolations =
            []
    })
}
