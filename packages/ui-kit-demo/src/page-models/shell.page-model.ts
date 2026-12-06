import { definePageModel, routePathsOf } from '@alecsibilia/ui-kit/logic'

import { routeCommands } from '../commands/shell.commands.ts'
import {
    initRoute,
    routeListens,
    updateRoute,
    urlChanged,
} from '../models/shell.model.ts'
import { routeAuth, routes } from '../routes.ts'

/**
 * The route as a page model: the static shell (nav links, route badge)
 * renders from it on the server, and the nav island (viewer badge, the
 * kit's client-side auth guard, agent navigation) shares the same instance
 * in the browser. `init` reads only the URL, so both sides agree.
 * Navigation is a full page load (the kit's `Navigate`).
 */
export const routePage = definePageModel({
    name: 'route',
    init: ({ url }) => initRoute(routePathsOf(routes), routeAuth, url),
    update: updateRoute,
    commands: routeCommands,
    listens: routeListens,
    urlChanged,
})
