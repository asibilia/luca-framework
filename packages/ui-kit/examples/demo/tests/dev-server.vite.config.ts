import { uiKit } from '@alecsibilia/ui-kit/vite'
import { defineConfig } from 'vite'

import { resources } from '../src/resources.ts'

/**
 * The demo's Vite config (`vite.config.ts`) for `tests/worker-entry.e2e.test.ts`:
 * the same plugin options, with the dev Durable Object Worker on the port in
 * `UI_KIT_DEV_OBJECTS_PORT`, so a test's `vite dev` never takes the port of
 * a running `bun run dev`.
 */
export default defineConfig({
    server: { fs: { allow: ['../../../..'] } },
    plugins: [
        uiKit({
            resources,
            prerenderOnly:
                /\/(pages\/architecture-page|islands\/architecture-island)\.tsx$/,
            devObjectsPort: Number(process.env.UI_KIT_DEV_OBJECTS_PORT ?? 5411),
        }),
    ],
})
