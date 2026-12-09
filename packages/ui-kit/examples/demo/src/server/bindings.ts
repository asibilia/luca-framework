import { bindingsOf } from '@alecsibilia/ui-kit/server'

import { resources } from '../resources.ts'

/**
 * This call's Worker bindings, typed from the resource declaration
 * (`src/resources.ts`): `const { DB } = yield* appEnv`. The kit provides
 * them per call (`Bindings`), checked when read.
 */
export const { env: appEnv, names: APP_BINDINGS } = bindingsOf(resources)
