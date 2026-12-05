import { Effect } from 'effect'

export const loadPlan = () => Effect.runSync(Effect.succeed(1))
