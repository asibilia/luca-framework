/**
 * Kit-internal: SHA-256 of a string's UTF-8 bytes, as lowercase hex. The
 * one place the kit hashes a secret (a session token, a one-time code).
 */
export async function sha256Hex(text: string): Promise<string> {
    const digest = await crypto.subtle.digest(
        'SHA-256',
        new TextEncoder().encode(text)
    )
    return [...new Uint8Array(digest)]
        .map((byte) => byte.toString(16).padStart(2, '0'))
        .join('')
}
