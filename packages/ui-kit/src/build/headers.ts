/**
 * Checks on the `_headers` file `ui-kit prerender` writes: the app's own
 * rules may not touch the CSP (the kit writes every CSP, from
 * `src/security.ts`), and the whole file stays within Cloudflare's limits.
 */

/** Cloudflare's `_headers` limits (over the whole written file). */
export const HEADERS_LIMITS = { lineLength: 2000, rules: 100 } as const

/** A `_headers` rule's URL line: not indented, not blank, not a comment. */
function isRuleLine(line: string): boolean {
    return line.trim() !== '' && !/^\s/.test(line) && !line.startsWith('#')
}

/** A count as the limit messages write it (`2,000`). */
const count = (n: number) => n.toLocaleString('en-US')

/**
 * Fails when the app's own `_headers` (Vite's copy of `public/_headers`)
 * sets a `Content-Security-Policy`, or detaches one
 * (`! Content-Security-Policy`, which strips the kit's): the kit writes
 * every CSP.
 */
export function checkAppHeaders(text: string): void {
    for (const line of text.split('\n')) {
        if (/^\s+!?\s*content-security-policy\s*(?::|$)/i.test(line)) {
            throw new Error(
                "The app's _headers sets a Content-Security-Policy. The kit writes every CSP; remove it and use src/security.ts."
            )
        }
    }
}

/**
 * Fails when the written `_headers` (`file`, as the message names it) goes
 * over Cloudflare's limits ({@link HEADERS_LIMITS}): characters a line, and
 * rules in the file. A long line's error names the rule it belongs to.
 */
export function checkHeadersLimits({
    text,
    file,
}: {
    readonly text: string
    readonly file: string
}): void {
    const lines = text.split('\n')
    let rule = ''
    lines.forEach((line, i) => {
        if (isRuleLine(line)) rule = line.trim()
        if (line.length > HEADERS_LIMITS.lineLength) {
            const where = rule === '' ? '' : ` (rule ${rule})`
            throw new Error(
                `${file}: line ${i + 1}${where} is ${count(line.length)} characters; Cloudflare's _headers limit is ${count(HEADERS_LIMITS.lineLength)} characters a line.`
            )
        }
    })
    const rules = lines.filter(isRuleLine).length
    if (rules > HEADERS_LIMITS.rules) {
        throw new Error(
            `${file}: ${rules} rules; Cloudflare's _headers limit is ${count(HEADERS_LIMITS.rules)} rules.`
        )
    }
}
