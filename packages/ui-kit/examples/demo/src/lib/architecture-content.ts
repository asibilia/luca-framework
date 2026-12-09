/**
 * The /architecture workbench's content shapes: steps, snippets and the
 * "What Controls What" table. Plain data types, shared by the lazy
 * snippet modules (`architecture-snippets.lazy.ts`) and the model.
 */

export const LayerCategory = {
    Streaming: 'Rendering & data',
    Logic: 'Logic',
    ClosedUI: 'ClosedUI',
    Server: 'Server',
    Islands: 'Islands',
} as const

export type LayerCategory = (typeof LayerCategory)[keyof typeof LayerCategory]

export interface SnippetSpec {
    readonly id: string
    readonly filename: string
    readonly code: string
    readonly startLine: number
}

/** One row of the "What Controls What" table (Step 0). */
export interface ControlMapRow {
    readonly id: string
    readonly demoSection: string
    readonly renderingMode: string
    readonly primitives: string
    readonly sourceFiles: string
    readonly targetSnippetId: string
}

/** One walkthrough step: prose plus its editable snippet. */
export interface ArchitectureStepSpec {
    readonly id: string
    readonly shortLabel: string
    readonly title: string
    readonly layer: LayerCategory
    readonly controlsOnDemo: string
    readonly why: string
    readonly snippet: SnippetSpec
}

/**
 * Everything the /architecture page shows, built from `?raw` sources in
 * `architecture-snippets.lazy.ts` and loaded lazily (only on /architecture) via
 * `architectureQueries.content`.
 */
export interface ArchitectureContent {
    readonly steps: readonly ArchitectureStepSpec[]
    readonly snippets: readonly SnippetSpec[]
    readonly snippetIds: readonly string[]
    readonly controlMap: readonly ControlMapRow[]
}
