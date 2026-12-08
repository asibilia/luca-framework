import { newSessionToken } from './session.ts'
import { sha256Hex } from './sha256-hex.ts'

/** A random source with the shape of `crypto.getRandomValues`. */
type RandomSource = <T extends Uint32Array>(array: T) => T

/** Codes have six digits: 0 to 999,999. */
const CODE_SPACE = 1_000_000

/** The largest multiple of `CODE_SPACE` within 2^32: draws at or above it are rejected, so no modulo bias. */
const CODE_LIMIT = Math.floor(2 ** 32 / CODE_SPACE) * CODE_SPACE

/** A fresh one-time link token: 32 random bytes as base64url (43 characters). */
export function oneTimeToken(): string {
    return newSessionToken()
}

function codeFrom(
    random: RandomSource = (array) => crypto.getRandomValues(array)
): string {
    const slot = new Uint32Array(1)
    for (;;) {
        const value = random(slot)[0] ?? CODE_LIMIT
        if (value < CODE_LIMIT) {
            return String(value % CODE_SPACE).padStart(6, '0')
        }
    }
}

/**
 * A fresh 6-digit one-time code (`000000` to `999999`), uniform by
 * rejection sampling. Store only its `hashSecret`, and cap guesses in the
 * app's verify mutation: count failed attempts in D1 and spend the code
 * after 5 failed attempts (`rateLimit` per IP is a second guard, never the
 * cap).
 */
export const oneTimeCode: () => string = codeFrom

/** SHA-256 hex of `salt:secret`, or of `secret` with no salt. */
export function hashSecret({
    secret,
    salt,
}: {
    secret: string
    salt?: string
}): Promise<string> {
    return sha256Hex(salt === undefined ? secret : `${salt}:${secret}`)
}

/**
 * Compares two hex strings (such as `hashSecret` results) in constant time
 * for equal lengths. Different lengths are unequal.
 */
export function secretsEqual({ a, b }: { a: string; b: string }): boolean {
    if (a.length !== b.length) return false
    let diff = 0
    for (let i = 0; i < a.length; i++) {
        diff |= a.charCodeAt(i) ^ b.charCodeAt(i)
    }
    return diff === 0
}
