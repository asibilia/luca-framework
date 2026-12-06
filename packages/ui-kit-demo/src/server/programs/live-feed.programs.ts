import { decodeInput } from '@alecsibilia/ui-kit/server'
import { Effect } from 'effect'

import { LoadLiveFeedInput } from '../../schemas/live-feed.schema.ts'
import { MarketFeed } from '../services/live-feed.services.ts'

/** The live feed's first paint (later frames come over the `FeedChannel` socket). */
export const getLiveFeedProgram = (raw: unknown) =>
    Effect.gen(function* () {
        // Decoded (it is a public endpoint) but unused: the snapshot comes from
        // the clock.
        yield* decodeInput({
            schema: LoadLiveFeedInput,
            what: 'live feed tick',
        })(raw)
        const feed = yield* MarketFeed
        return yield* feed.fetchLatest()
    })
