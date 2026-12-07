import type { JSX as SolidJSX } from '@solidjs/web'

/**
 * The app components' JSX type boundary (`@alecsibilia/ui-kit/ui/html`).
 * An app component (`src/components/<name>.component.tsx`) selects it with
 * the per-file pragma `/** @jsxImportSource @alecsibilia/ui-kit/ui/html *\/`.
 * Its `IntrinsicElements` are the real HTML and SVG elements, typed by
 * Solid, with three holes closed:
 *
 * - no `style` prop: app components style with stylesheet classes over
 *   token variables, never inline styles;
 * - no `innerHTML` prop: it writes raw, unescaped HTML, and app components
 *   show player-supplied and third-party text;
 * - no `<script>` or `<style>` element: the kit writes every inline script
 *   and style (a prerendered page's CSP hashes every inline `<script>` it
 *   finds, so an app's would run there and be blocked on an SSR page).
 *
 * Lint (`ui-kit/html-jsx-only-in-components`) keeps this source in
 * `src/components/`; pages, islands and views stay on the closed kit.
 */
type Closed<Tags> = {
    [Tag in keyof Tags]: Omit<Tags[Tag], 'style' | 'innerHTML'>
}

/** Elements an app component may not render. */
type KitOnlyTags = 'script' | 'style'

// TypeScript reads the JSX types of a `jsxImportSource` from this
// namespace.
// oxlint-disable-next-line typescript/no-namespace
export namespace JSX {
    export type Element = SolidJSX.Element
    // oxlint-disable-next-line typescript/no-empty-object-type
    export interface ElementClass {}
    // oxlint-disable-next-line typescript/no-empty-object-type
    export interface ElementAttributesProperty {}
    export interface ElementChildrenAttribute {
        // oxlint-disable-next-line typescript/no-empty-object-type
        children: {}
    }
    export interface IntrinsicElements
        extends
            Closed<Omit<SolidJSX.HTMLElementTags, KitOnlyTags>>,
            Closed<SolidJSX.SVGElementTags> {}
}
