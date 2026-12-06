import {
    type ArchitectureContent,
    type ArchitectureStepSpec,
    type SnippetSpec,
} from './architecture-content.ts'
import { CONTROL_MAP_ROWS } from './architecture-snippet-sources.lazy.ts'
import { ARCHITECTURE_CORE_STEPS } from './architecture-steps-core.lazy.ts'
import { ARCHITECTURE_MORE_STEPS } from './architecture-steps-more.lazy.ts'

/*
 * Client-only, /architecture-only module: the `?raw` imports below pull real
 * source text (~130 kB) into whichever chunk imports this file. Only
 * `architecture.queries.ts` may import it, through a dynamic `import()`, so
 * it becomes its own lazy chunk and never lands in the shared client entry
 * (guarded by tests/client-bundle.e2e.test.ts).
 */

export const ARCHITECTURE_STEPS: readonly ArchitectureStepSpec[] = [
    ...ARCHITECTURE_CORE_STEPS,
    ...ARCHITECTURE_MORE_STEPS,
]
export const ALL_SNIPPETS: readonly SnippetSpec[] = ARCHITECTURE_STEPS.map(
    (s) => s.snippet
)

export const ALL_SNIPPET_IDS: readonly string[] = ALL_SNIPPETS.map((s) => s.id)

export const ARCHITECTURE_CONTENT: ArchitectureContent = {
    steps: ARCHITECTURE_STEPS,
    snippets: ALL_SNIPPETS,
    snippetIds: ALL_SNIPPET_IDS,
    controlMap: CONTROL_MAP_ROWS,
}
