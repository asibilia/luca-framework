/**
 * A plain left click (no modifier, main button): the app handles it, with
 * a Message; a modified click (new tab, new window) keeps the browser's
 * default. Shared by every kit link that takes `onNavigate` / `onSelect`.
 */
export function isPlainClick(e: MouseEvent): boolean {
    return !(e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0)
}
