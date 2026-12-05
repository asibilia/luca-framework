/**
 * Browser-only helpers for client-only islands: the wake triggers and the
 * replay of the interaction that woke them. No Solid; used by the nested
 * `<Island load>` (inside a hydrated island) and by the island client entry
 * for page-level lazy islands.
 */

/** When a client-only island renders: `load` at once, the rest on a trigger. */
export type WakeTrigger = 'load' | 'visible' | 'interaction' | 'idle'

/** Elements a user can click or focus (what a replayed event can land on). */
const INTERACTIVE =
    "button, a[href], input, select, textarea, summary, [role='button'], [tabindex]:not([tabindex='-1'])"

/** The fallback element an early click / focus hit, by role-ish tag + label. */
export interface ReplayTarget {
    readonly kind: 'click' | 'focus'
    readonly tag: string
    readonly label: string
}

function labelOf(el: Element): string {
    return (el.getAttribute('aria-label') ?? el.textContent ?? '').trim()
}

function describeTarget(
    host: HTMLElement,
    target: EventTarget | null,
    kind: ReplayTarget['kind']
): ReplayTarget | undefined {
    const el = target instanceof Element ? target.closest(INTERACTIVE) : null
    if (!el || !host.contains(el)) return undefined
    return { kind, tag: el.tagName, label: labelOf(el) }
}

function findReplayTarget(
    host: HTMLElement,
    wanted: ReplayTarget
): HTMLElement | undefined {
    for (const el of host.querySelectorAll<HTMLElement>(INTERACTIVE)) {
        if (el.tagName === wanted.tag && labelOf(el) === wanted.label) return el
    }
    return undefined
}

/**
 * Re-applies the last click / focus that reached the fallback before the
 * island mounted, on the island element with the same tag and label (a
 * fallback "Spells" button -> the island's "Spells" button). Enter / Space
 * on a focused button fire `click`, so keyboard activation is covered too.
 * Nothing happens when the island has no matching element: replaying at
 * the old coordinates would hit whatever the new layout put there.
 */
export function replayInto(
    host: HTMLElement,
    wanted: ReplayTarget | undefined
): void {
    if (!wanted) return
    const el = findReplayTarget(host, wanted)
    if (!el) return
    el.focus({ preventScroll: true })
    if (wanted.kind === 'click') el.click()
}

/**
 * Records the last click / focus on `host` (the fallback) until `stop()`.
 * Clicks win over focus.
 */
export function recordInteractions(host: HTMLElement): {
    readonly last: () => ReplayTarget | undefined
    readonly stop: () => void
} {
    let pending: ReplayTarget | undefined
    const recordClick = (event: Event) => {
        pending = describeTarget(host, event.target, 'click') ?? pending
    }
    const recordFocus = (event: Event) => {
        const focus = describeTarget(host, event.target, 'focus')
        if (focus && pending?.kind !== 'click') pending = focus
    }
    host.addEventListener('click', recordClick, true)
    host.addEventListener('focusin', recordFocus, true)
    return {
        last: () => pending,
        stop: () => {
            host.removeEventListener('click', recordClick, true)
            host.removeEventListener('focusin', recordFocus, true)
        },
    }
}

/**
 * Calls `wake()` once when `trigger` fires for `host`; returns a cancel
 * function. `visible` uses an IntersectionObserver plus a scroll / resize
 * check; `interaction` any pointer or focus on the host; `idle`
 * `requestIdleCallback` (2 s timeout; a 200 ms timer without it).
 */
export function onWake(
    host: HTMLElement,
    trigger: WakeTrigger,
    wake: () => void
): () => void {
    let fired = false
    const fire = () => {
        if (fired) return
        fired = true
        cancel()
        wake()
    }
    const cleanups: Array<() => void> = []
    const cancel = () => {
        for (const fn of cleanups.splice(0)) fn()
    }

    if (trigger === 'load') {
        queueMicrotask(fire)
        return () => {
            fired = true
        }
    }

    if (trigger === 'idle') {
        if (typeof window.requestIdleCallback === 'function') {
            const id = window.requestIdleCallback(fire, { timeout: 2000 })
            cleanups.push(() => window.cancelIdleCallback(id))
        } else {
            const timer = setTimeout(fire, 200)
            cleanups.push(() => clearTimeout(timer))
        }
        return cancel
    }

    if (trigger === 'interaction') {
        const events = [
            'pointerenter',
            'pointerdown',
            'focusin',
            'click',
        ] as const
        for (const evt of events) {
            host.addEventListener(evt, fire, { once: true, passive: true })
            cleanups.push(() => host.removeEventListener(evt, fire))
        }
        return cancel
    }

    // visible
    const isInViewport = () => {
        const rect = host.getBoundingClientRect()
        return (
            rect.height > 0 && rect.top < window.innerHeight && rect.bottom > 0
        )
    }
    if (isInViewport()) {
        queueMicrotask(fire)
        return () => {
            fired = true
        }
    }
    if (typeof IntersectionObserver !== 'undefined') {
        const observer = new IntersectionObserver(
            (entries) => {
                if (entries.some((entry) => entry.isIntersecting)) fire()
            },
            { threshold: 0.1 }
        )
        observer.observe(host)
        cleanups.push(() => observer.disconnect())
    }
    const check = () => {
        if (isInViewport()) fire()
    }
    window.addEventListener('scroll', check, { passive: true })
    window.addEventListener('resize', check, { passive: true })
    cleanups.push(() => {
        window.removeEventListener('scroll', check)
        window.removeEventListener('resize', check)
    })
    return cancel
}
