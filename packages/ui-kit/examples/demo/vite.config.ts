import { uiKit } from '@alecsibilia/ui-kit/vite'
import { defineConfig } from 'vite'

import { resources } from './src/resources.ts'

/**
 * The kit's Vite plugin is the whole setup: Solid (SSR, server functions,
 * the no-JS form protocol), the Worker build, the prerender build
 * (`ui-kit prerender`), and under `vite dev` the local bindings, the
 * Worker's request prelude, the Durable Objects and the SEO files, all
 * from the resource declaration. `/architecture` is prerendered: its page
 * and island (and their `?raw` sources) are stubbed out of the Worker.
 */
export default defineConfig({
    server: { fs: { allow: ['../../../..'] } },
    plugins: [
        uiKit({
            resources,
            prerenderOnly:
                /\/(pages\/architecture-page|islands\/architecture-island)\.tsx$/,
        }),
    ],
})
