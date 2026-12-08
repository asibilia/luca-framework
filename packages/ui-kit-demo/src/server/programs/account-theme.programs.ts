import {
    decodeInput,
    ResponseCookies,
    themeCookie,
} from '@alecsibilia/ui-kit/server'
import { Effect } from 'effect'

import { SetThemeInputSchema } from '../../schemas/account.schema.ts'

/**
 * Saves the visitor's theme in the kit's `ui_theme` cookie (`auto` clears
 * it), so the next page render writes it as `data-theme`. Needs no
 * session; works with JS off. Returns the theme for `applyTheme`.
 */
export const setThemeProgram = (raw: unknown) =>
    Effect.gen(function* () {
        const input = yield* decodeInput({
            schema: SetThemeInputSchema,
            what: 'theme',
        })(raw)
        const cookies = yield* ResponseCookies
        yield* cookies.set(
            themeCookie({ url: cookies.requestUrl, theme: input.theme })
        )
        return { theme: input.theme }
    })
