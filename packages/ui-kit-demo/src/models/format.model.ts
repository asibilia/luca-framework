/**
 * Host-independent time and number formatting for views: the only place
 * the app turns epoch ms (what the server sends) into text. Fixed output
 * (`en-US` digits and grouping, UTC), so SSR (workerd) and every browser
 * print the same text and hydration never sees a different string; one
 * clock format across the page.
 *
 * Plain arithmetic, not `Intl`: building an `Intl.DateTimeFormat` cost
 * ~7 ms of CPU on a cold workerd request (ICU data load), most of the
 * free plan's 10 ms budget, for output this simple.
 */

const pad2 = (value: number): string =>
    value < 10 ? `0${value}` : String(value)

/**
 * `HH:MM:SS UTC` (24-hour) for an epoch-milliseconds timestamp.
 *
 * @example
 * ```ts
 * formatClock(Date.UTC(2026, 0, 1, 9, 5, 7)); // "09:05:07 UTC"
 * ```
 */
export function formatClock(ms: number): string {
    const secondsOfDay = Math.floor(
        (((ms % 86_400_000) + 86_400_000) % 86_400_000) / 1000
    )
    const hours = Math.floor(secondsOfDay / 3600)
    const minutes = Math.floor((secondsOfDay % 3600) / 60)
    return `${pad2(hours)}:${pad2(minutes)}:${pad2(secondsOfDay % 60)} UTC`
}

/**
 * A count with `en-US` grouping (`12345` -> `"12,345"`, `-1234.5` -> `"-1,234.5"`).
 */
export function formatCount(value: number): string {
    const [whole = '', fraction] = String(Math.abs(value)).split('.')
    const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',')
    const sign = value < 0 ? '-' : ''
    return fraction === undefined
        ? `${sign}${grouped}`
        : `${sign}${grouped}.${fraction}`
}
