import { defineIslands } from '@alecsibilia/ui-kit/logic'

/** The client entry as `<IslandScripts>` writes it (the Solid plugin swaps in the built URL). */
export const CLIENT_ENTRY = '/src/entry-client.tsx'

/**
 * The island table: every part of a page that ships JS, by name. Pages
 * render them with `<Island of={islands.name} props={...} />`; the client
 * entry finds each root's module here. Each island is its own chunk.
 *
 * - `wake: "load"`: rendered on the server and hydrated at page load (all
 *   in one pass). Islands that share state use page models
 *   (`*.page-model.ts`, `usePageModel`).
 * - `visible` / `interaction` / `idle`: client-only (`*-island.lazy.tsx`, never
 *   in the server bundle); the page passes a `fallback` the island
 *   replaces when it wakes.
 *
 * Plain data (thunks), so the Worker, the prerender step and the client
 * entry import it without loading any island.
 */
export const islands = defineIslands({
    navMeta: {
        wake: 'load',
        load: () => import('./islands/shell-nav-meta-island.tsx'),
    },
    characterBadge: {
        wake: 'load',
        load: () => import('./islands/character-badge-island.tsx'),
    },
    characterControl: {
        wake: 'load',
        load: () => import('./islands/character-control-island.tsx'),
    },
    characterOverview: {
        wake: 'load',
        load: () => import('./islands/character-overview-island.tsx'),
    },
    telemetry: {
        wake: 'load',
        load: () => import('./islands/telemetry-island.tsx'),
    },
    liveFeed: {
        wake: 'load',
        load: () => import('./islands/live-feed-island.tsx'),
    },
    planner: {
        wake: 'load',
        load: () => import('./islands/planner-island.tsx'),
    },
    trace: {
        wake: 'load',
        load: () => import('./islands/planner-trace-island.tsx'),
    },
    architecture: {
        wake: 'load',
        load: () => import('./islands/architecture-island.tsx'),
    },
    signIn: {
        wake: 'load',
        load: () => import('./islands/account-sign-in-island.tsx'),
    },
    account: {
        wake: 'load',
        load: () => import('./islands/account-island.tsx'),
    },
    dpsChart: {
        wake: 'interaction',
        load: () => import('./islands/live-demo-dps-chart-island.lazy.tsx'),
    },
    upgradeExplorer: {
        wake: 'visible',
        load: () =>
            import('./islands/live-demo-upgrade-explorer-island.lazy.tsx'),
    },
    // Live rooms: small always-on parts hydrate at load (measured cheaper than
    // a lazy client render; packages/ui-kit/docs/ui-kit-live-rooms.md, "Client").
    roomPresence: {
        wake: 'load',
        load: () => import('./islands/presence-room-island.tsx'),
    },
    liveCursors: {
        wake: 'load',
        load: () => import('./islands/presence-cursors-island.tsx'),
    },
    planNotes: {
        wake: 'load',
        load: () => import('./islands/plan-notes-island.tsx'),
    },
    planMembers: {
        wake: 'load',
        load: () => import('./islands/plan-members-island.tsx'),
    },
})
