import type { CommandHandlers } from '@alecsibilia/ui-kit/logic'

import type { RouteCommand, RouteMsg } from '../models/shell.model.ts'

/**
 * The shell's one app Command. `ReportHydrated` is only ever an init
 * Command, and init Commands run in the browser after hydration settles:
 * so it reports exactly that.
 */
export const routeCommands: CommandHandlers<RouteCommand, RouteMsg> = {
    ReportHydrated: (_cmd, ctx) => {
        ctx.send({ _tag: 'Hydrated' })
    },
}
