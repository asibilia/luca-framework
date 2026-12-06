import { decodeInput, IdInput } from '@alecsibilia/ui-kit/server'
import { Effect } from 'effect'

import { SaveDraftInputSchema } from '../../schemas/planner.schema.ts'
import { CharacterRepo, PlanRepo } from '../services/planner.services.ts'

/**
 * The planner's programs, one per `"use server"` export. Each takes the
 * export's raw argument (`unknown`: it came over HTTP), decodes it first,
 * then runs the service. Tests run them with fake Layers.
 */

export const getCharacterProgram = (raw: unknown) =>
    Effect.gen(function* () {
        const id = yield* decodeInput({
            schema: IdInput,
            what: 'character id',
        })(raw)
        // One line per real execution: two panels reading the same character must
        // log once (Way 1 dedupe in <AppScope>).
        console.info(`[server] loadCharacter(${JSON.stringify(id)})`)
        const repo = yield* CharacterRepo
        return yield* repo.getById(id)
    })

export const getPlanProgram = (raw: unknown) =>
    Effect.gen(function* () {
        const planId = yield* decodeInput({ schema: IdInput, what: 'plan id' })(
            raw
        )
        const repo = yield* PlanRepo
        return yield* repo.getPlan(planId)
    })

/**
 * Whether the plan exists: the Worker's page status probe for
 * `/plans/:planId` (`status` in `server/layer.ts`). A bad id is "no".
 */
export const planExistsProgram = (raw: unknown) =>
    Effect.gen(function* () {
        const planId = yield* decodeInput({ schema: IdInput, what: 'plan id' })(
            raw
        )
        return yield* (yield* PlanRepo).exists(planId)
    }).pipe(Effect.catchTag('ValidationFailed', () => Effect.succeed(false)))

export const saveDraftProgram = (raw: unknown) =>
    Effect.gen(function* () {
        const input = yield* decodeInput({
            schema: SaveDraftInputSchema,
            what: 'draft payload',
        })(raw)
        const repo = yield* PlanRepo
        return yield* repo.saveDraft(input)
    })
