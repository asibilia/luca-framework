import { defineSecurity } from '@alecsibilia/ui-kit/logic'

/**
 * The demo's security table. Prerendered `/architecture` mounts the lazy
 * CodeMirror island (`@alecsibilia/ui-kit/elements/editor`), which injects
 * `<style>` tags without a nonce on static pages; SSR pages keep strict
 * per-request nonces with no `'unsafe-inline'`.
 */
export const security = defineSecurity({
    prerenderedInlineStyles: true,
})
