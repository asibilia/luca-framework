/**
 * Email addresses in an `email` declaration's `from`: a bare address
 * (`hello@example.com`) or a display-name form
 * (`HeartGold <hello@example.com>`).
 */

/** Characters neither part of a bare address may hold. */
const ADDRESS_PART = /^[^\s@,;"<>]+$/

/** `Name <address>`: a display name, one space, an address in brackets. */
const NAMED_FROM = /^([^"<>]+) <([^<>]*)>$/

/**
 * True only for one bare address: a local part, `@`, then a domain with at
 * least one `.`; neither part is empty or holds whitespace, `@`, `,`, `;`,
 * a double quote or an angle bracket.
 */
export function isEmailAddress(value: string): boolean {
    const at = value.indexOf('@')
    if (at < 0) return false
    const local = value.slice(0, at)
    const domain = value.slice(at + 1)
    return (
        ADDRESS_PART.test(local) &&
        ADDRESS_PART.test(domain) &&
        domain.includes('.')
    )
}

/** A `from`'s parts, or `undefined` when it is neither form. */
export function parseSender(
    from: string
): { readonly address: string; readonly name?: string } | undefined {
    if (isEmailAddress(from)) return { address: from }
    const named = NAMED_FROM.exec(from)
    const name = named?.[1]?.trim()
    const address = named?.[2]
    if (!name || address === undefined || !isEmailAddress(address)) {
        return undefined
    }
    return { address, name }
}

function senderOf(from: string): {
    readonly address: string
    readonly name?: string
} {
    const sender = parseSender(from)
    if (sender === undefined) {
        throw new Error(
            `senderAddress: from "${from}" is not an email address.`
        )
    }
    return sender
}

/** The bare address of a `from` in either form; throws for an invalid one. */
export function senderAddress({ from }: { readonly from: string }): string {
    return senderOf(from).address
}

/** The trimmed display name of a `from`, or `undefined` for a bare one; throws for an invalid one. */
export function senderName({
    from,
}: {
    readonly from: string
}): string | undefined {
    return senderOf(from).name
}
