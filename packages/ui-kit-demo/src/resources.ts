import { defineResources } from '@alecsibilia/ui-kit/logic'

import { LIVE_ROOMS } from './live-rooms.ts'

/**
 * The demo's Cloudflare resources, declared once. The Alchemy stack
 * (`alchemy.run.ts`), the local workerd config (`vite dev`, `ui-kit
 * preview`) and the server's typed bindings (`server/bindings.ts`) are all
 * derived from this, so they can't drift.
 *
 * - `DB` (D1): plans, users, plan members, and the kit's `sessions` table
 *   (`sessions: { database: "DB" }`: the kit applies its migration first
 *   and runs the hourly expired-session cleanup);
 * - `FEEDBACK` (R2): submitted architecture feedback;
 * - `SIGN_IN_LIMIT` (rate limit): sign-ins per client;
 * - `FEED_CHANNEL` (Durable Object): the live feed's WebSocket channel;
 * - live rooms (`LIVE_ROOMS`): the room Durable Object and its connect limit;
 * - `readCache`: Workers Cache in front of the Worker.
 */
export const resources = defineResources({
    name: 'ui-kit-demo',
    compatibility: { date: '2026-11-01', flags: ['nodejs_compat'] },
    d1: { DB: { migrations: 'migrations' } },
    r2: { FEEDBACK: {} },
    rateLimits: {
        SIGN_IN_LIMIT: { namespaceId: '1001', limit: 5, period: 60 },
    },
    durableObjects: {
        FEED_CHANNEL: { className: 'FeedChannel', migrationTag: 'v1' },
    },
    sessions: { database: 'DB' },
    liveRooms: LIVE_ROOMS,
    readCache: true,
})
