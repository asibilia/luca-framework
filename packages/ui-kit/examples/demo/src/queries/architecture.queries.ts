import {
    createQueryRegistry,
    ok,
    type ResultValue,
} from '@alecsibilia/ui-kit/logic'

import type { ArchitectureContent } from '../lib/architecture-content.ts'

/**
 * Loads the /architecture content (real `?raw` source snippets) with a
 * dynamic `import()`, so the snippet text is its own lazy chunk and never
 * part of the shared client entry.
 *
 * SSR: `<Query>` runs this on the server and serializes the result into the
 * page, so /architecture renders (and can be prerendered) server-side.
 * Browser: hydration adopts the serialized value; a client-side navigation
 * to /architecture loads the chunk on demand.
 */
async function loadArchitectureContent(): Promise<
    ResultValue<ArchitectureContent, never>
> {
    const mod = await import('../lib/architecture-snippets.lazy.ts')
    return ok(mod.ARCHITECTURE_CONTENT)
}

export const architectureQueries = createQueryRegistry({
    id: 'architecture',
    queries: {
        content: loadArchitectureContent,
    },
})
