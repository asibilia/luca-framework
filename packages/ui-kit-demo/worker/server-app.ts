import { Guard, type GuardInput } from '@alecsibilia/ui-kit/server'
import { defineServerApp } from '@alecsibilia/ui-kit/worker'
import { Effect } from 'effect'

import { resources } from '../src/resources.ts'
import { routes } from '../src/routes.ts'
import { security } from '../src/security.ts'
import {
    callServicesLayer,
    runApp,
    runRead,
    runWithEnv,
} from '../src/server/layer.ts'
import { planExistsProgram } from '../src/server/programs/planner.programs.ts'
import { sessions } from '../src/server/services/account.services.ts'

/** The old plan path, `/plan/<id>`, before plans moved to `/plans/<id>`. */
const OLD_PLAN_PATH = /^\/plan\/([^/]+)\/?$/

/**
 * The demo's route guard: the old `/plan/<id>` (no route now) moves to
 * `/plans/<id>` with a 301; everything else renders as the table says.
 */
const guard = ({ url }: GuardInput) =>
    Effect.sync(() => {
        const old = OLD_PLAN_PATH.exec(url.pathname)
        return old
            ? Guard.redirect({ to: `/plans/${old[1]}`, status: 301 })
            : Guard.render()
    })

/**
 * The demo's server side, for the Worker (`worker/index.ts`) and `vite dev`
 * (the kit's Vite plugin serves the same value): its tables, runner,
 * sessions, the route guard, and the page status probe that makes
 * `/plans/<unknown-id>` a 404.
 */
export const serverApp = defineServerApp({
    routes,
    resources,
    security,
    runner: { runApp, runRead, runWithEnv, callServicesLayer },
    sessions,
    guard,
    status: {
        PlanDetail: (params) => planExistsProgram(params.planId),
    },
})
