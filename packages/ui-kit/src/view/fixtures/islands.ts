import { defineIslands } from '../../logic/index.ts'

/**
 * A small island table for the kit's own tests: one of each kind the island
 * API types differently (hydrated, lazy, room-typed).
 */
export const FIXTURE_ISLANDS = defineIslands({
    counter: { wake: 'load', load: () => import('./counter-island.tsx') },
    chart: { wake: 'interaction', load: () => import('./chart-island.tsx') },
    presence: { wake: 'load', load: () => import('./presence-island.tsx') },
    cursors: {
        wake: 'load',
        load: () => import('../../live/cursors/index.tsx'),
    },
    notes: { wake: 'load', load: () => import('./notes-island.tsx') },
})
