import { randomBytes } from 'node:crypto'

/**
 * The HTML every Luca Walk webview shows (#752, section 4): text from a
 * story or from GitHub is always escaped, and every page has a Content
 * Security Policy that runs only its own inline script, by nonce.
 */

const ESCAPES: Record<string, string> = {
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
}

/**
 * Text made safe to put in HTML.
 *
 * @example
 * escapeHtml({ text: '<b>' }) // '&lt;b&gt;'
 */
export const escapeHtml = ({ text }: { text: string }): string =>
    text.replace(/[&<>"']/g, (char) => ESCAPES[char] ?? char)

/** A button that sends `{ type: 'button', id }` to the app. */
export const button = ({ id, label }: { id: string; label: string }) =>
    `<button data-id="${escapeHtml({ text: id })}">${escapeHtml({ text: label })}</button>`

/** A paragraph of text. */
export const paragraph = ({ text }: { text: string }) =>
    `<p>${escapeHtml({ text })}</p>`

/** A paragraph that starts with a bold label. */
export const labelled = ({ label, text }: { label: string; text: string }) =>
    `<p><strong>${escapeHtml({ text: label })}</strong> ${escapeHtml({ text })}</p>`

/** A link that sends `{ type: 'open_link', url }` to the app. */
export const link = ({ url, text }: { url: string; text: string }) =>
    `<a href="${escapeHtml({ text: url })}" data-url="${escapeHtml({ text: url })}">${escapeHtml({ text })}</a>`

const SCRIPT = `
const vscode = acquireVsCodeApi()
document.addEventListener('click', (event) => {
    const target = event.target instanceof Element ? event.target : null
    const linked = target ? target.closest('[data-url]') : null
    if (linked) {
        event.preventDefault()
        vscode.postMessage({ type: 'open_link', url: linked.getAttribute('data-url') })
        return
    }
    const pressed = target ? target.closest('[data-id]') : null
    if (pressed) {
        vscode.postMessage({ type: 'button', id: pressed.getAttribute('data-id') })
        return
    }
    const file = target ? target.closest('[data-path]') : null
    if (file) {
        vscode.postMessage({ type: 'open_file', path: file.getAttribute('data-path') })
    }
})
`

/**
 * A whole page: `body` is HTML the caller already escaped. Optional
 * `script` runs under the same nonce after the shared script and shares
 * its `vscode` handle.
 *
 * @example
 * page({ title: 'Summary of #12', body: paragraph({ text: 'Hello' }) })
 */
export const page = ({
    title,
    body,
    script,
}: {
    title: string
    body: string
    script?: string
}) => {
    const nonce = randomBytes(16).toString('base64')
    // The `;` ends the shared script's last statement: without it, a
    // `script` that starts with `(` is read as a call on that statement's
    // result, and the whole page script throws before it runs (PR #811).
    const full_script = script === undefined ? SCRIPT : `${SCRIPT};\n${script}`
    return [
        '<!DOCTYPE html>',
        '<html lang="en">',
        '<head>',
        '<meta charset="UTF-8">',
        `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'nonce-${nonce}';">`,
        `<title>${escapeHtml({ text: title })}</title>`,
        '</head>',
        '<body>',
        body,
        `<script nonce="${nonce}">${full_script}</script>`,
        '</body>',
        '</html>',
    ].join('\n')
}
