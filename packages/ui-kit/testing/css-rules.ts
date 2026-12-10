import { readFileSync } from 'node:fs'
import { join } from 'node:path'

/**
 * Test helpers over the kit's own stylesheets: a rule's declarations by
 * exact selector, and a value with every `var(--token)` replaced by the
 * token's default (the shared `:root` block and the dark scheme), so a test
 * can say "with its tokens left alone, this reads as it did".
 */

const STYLES = join(import.meta.dir, '..', 'src', 'ui', 'styles')

/** The kit's sheets in `styles.css` order, comments stripped. */
export const SHEETS = [
    'tokens.css',
    'text-form-tokens.css',
    'base.css',
    'components.css',
    'layout.css',
    'workbench.css',
    'fields.css',
    'display.css',
    'navigation.css',
    'transitions.css',
].map((name) => ({
    name,
    css: readFileSync(join(STYLES, name), 'utf8').replace(/\/\*[^]*?\*\//g, ''),
}))

/** The sheets that declare tokens. */
export const TOKEN_SHEETS = ['tokens.css', 'text-form-tokens.css']

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/**
 * The last value `property` has in a rule whose selector list is exactly
 * `selector`, across every sheet in cascade order (`undefined` when none).
 */
export function declared(
    selector: string,
    property: string
): string | undefined {
    let value: string | undefined
    const pattern = new RegExp(
        `(?:^|[}\\n])\\s*${escape(selector)}\\s*\\{([^}]*)\\}`,
        'g'
    )
    for (const sheet of SHEETS) {
        for (const match of sheet.css.matchAll(pattern)) {
            for (const part of (match[1] ?? '').split(';')) {
                const colon = part.indexOf(':')
                if (colon < 0) continue
                if (part.slice(0, colon).trim() === property)
                    value = part.slice(colon + 1).trim()
            }
        }
    }
    return value
}

/** Every token's default: the first `:root` block, then the dark block. */
function defaults(): Record<string, string> {
    const out: Record<string, string> = {}
    for (const sheet of SHEETS.filter((s) => TOKEN_SHEETS.includes(s.name))) {
        const blocks = [
            /(?:^|\})\s*:root\s*\{([^}]*)\}/.exec(sheet.css)?.[1],
            /:root\s*,\s*html\[data-theme="dark"\]\s*\{([^}]*)\}/.exec(
                sheet.css
            )?.[1],
        ]
        for (const body of blocks) {
            for (const part of (body ?? '').split(';')) {
                const colon = part.indexOf(':')
                if (colon < 0) continue
                out[part.slice(0, colon).trim()] = part.slice(colon + 1).trim()
            }
        }
    }
    return out
}

const DEFAULTS = defaults()

/** `value` with every `var(--token)` replaced by its default, to a fixed point. */
export function resolved(value: string): string {
    let out = value
    for (let i = 0; i < 20; i += 1) {
        const next = out.replace(
            /var\((--[a-z0-9-]+)\)/g,
            (whole, name: string) => DEFAULTS[name] ?? whole
        )
        if (next === out) return out
        out = next
    }
    return out
}

/** A token's default, or `undefined` when no token sheet declares it. */
export const tokenDefault = (name: string): string | undefined => DEFAULTS[name]
