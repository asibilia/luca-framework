import { ok } from '@alecsibilia/ui-kit/logic'
import type { Effect } from 'effect'

import { label } from '../lib/format.ts'

/** Type-only imports are erased: a model may name Effect types. */
export type PlanProgram = Effect.Effect<number>

export const planLabel = (n: number) => ok(label(n))
