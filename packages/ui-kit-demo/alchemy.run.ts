/**
 * The demo's Alchemy stack, made by the kit from the resource declaration
 * (`src/resources.ts`): D1 (with the kit's `sessions` migration), R2, the
 * rate limits, the Durable Objects, live rooms, the crons and Workers
 * Cache, then one Worker with them all. `uiKitApp` deploys `pr-<n>`
 * previews only; `prod` (with the custom domain) will need an app-owned
 * stack that calls `uiKitWorker` with a `domain`.
 *
 * Deploy (a deploy workflow only, never a package.json script):
 * `bun run build && bunx alchemy deploy --stage pr-<n>`. The Alchemy CLI
 * runs under Node: never `bunx --bun alchemy`. Not deployed yet.
 */
import { uiKitApp } from '@alecsibilia/ui-kit/alchemy'

import { resources } from './src/resources.ts'

export default uiKitApp({ resources, appDir: import.meta.dirname })
