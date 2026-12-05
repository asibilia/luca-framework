import { defineServerApp } from '@alecsibilia/ui-kit/worker'

import { resources } from '../src/resources.ts'
import { routes } from '../src/routes.ts'
import {
    callServicesLayer,
    runApp,
    runRead,
    runWithEnv,
} from '../src/server/layer.ts'
import { planExistsProgram } from '../src/server/programs/planner.programs.ts'
import { sessions } from '../src/server/services/account.services.ts'

/**
 * The demo's server side, for the Worker (`worker/index.ts`) and `vite dev`
 * (the kit's Vite plugin serves the same value): its tables, runner,
 * sessions, and the page status probe that makes `/plans/<unknown-id>` a
 * 404.
 */
export const serverApp = defineServerApp({
    routes,
    resources,
    runner: { runApp, runRead, runWithEnv, callServicesLayer },
    sessions,
    status: {
        PlanDetail: (params) => planExistsProgram(params.planId),
    },
})
