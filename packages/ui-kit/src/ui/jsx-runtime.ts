import type { JSX as SolidJSX } from '@solidjs/web'

/**
 * Closed-kit JSX type boundary for app packages.
 * `IntrinsicElements` is intentionally empty so raw HTML tags (`<div>`,
 * `<span>`, `<button>`, ...) fail TypeScript compilation in app code.
 * Only typed `@alecsibilia/ui-kit/ui` and `@alecsibilia/ui-kit/view` components are valid JSX elements.
 */
// TypeScript reads the JSX types of a `jsxImportSource` from this
// namespace; the empty interfaces are the closed set itself.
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
    // oxlint-disable-next-line typescript/no-empty-object-type
    export interface IntrinsicElements {}
}
