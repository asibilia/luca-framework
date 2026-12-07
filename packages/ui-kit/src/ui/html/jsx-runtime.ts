import type { JSX as SolidJSX } from '@solidjs/web'

/**
 * The app components' JSX type boundary (`@alecsibilia/ui-kit/ui/html`).
 * An app component (`src/components/<name>.component.tsx`) selects it with
 * the per-file pragma `/** @jsxImportSource @alecsibilia/ui-kit/ui/html *\/`.
 * Its `IntrinsicElements` are the real HTML and SVG elements, typed by
 * Solid, with the `style` prop taken off every one: app components style
 * with stylesheet classes over token variables, never inline styles. Lint
 * (`ui-kit/html-jsx-only-in-components`) keeps this source in
 * `src/components/`; pages, islands and views stay on the closed kit.
 */
type WithoutStyle<Tags> = {
    [Tag in keyof Tags]: Omit<Tags[Tag], 'style'>
}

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
            WithoutStyle<SolidJSX.HTMLElementTags>,
            WithoutStyle<SolidJSX.SVGElementTags> {}
}
