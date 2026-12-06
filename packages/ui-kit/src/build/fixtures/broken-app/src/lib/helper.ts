import { Effect } from 'effect'

export const double = (n: number) => Effect.runSync(Effect.succeed(n * 2))
