import { decodeInput, ValidationFailed } from '@alecsibilia/ui-kit/server'
import { Effect } from 'effect'

import { LinkDeviceInputSchema } from '../../schemas/account.schema.ts'

/** The one code the demo's pretend device shows (`DEMO-2026` as typed). */
export const DEMO_DEVICE_CODE = 'DEMO2026'

/** A typed code as the server compares it: no dashes or spaces, upper case. */
export function normaliseDeviceCode(raw: string): string {
    return raw.replace(/[\s-]/g, '').toUpperCase()
}

const codeError = (message: string) =>
    new ValidationFailed({
        message,
        field_errors: [{ field: 'code', message }],
    })

/**
 * Links a device by the eight-character code it shows (demo: there is one
 * pretend device, `DEMO-2026`). The code arrives as typed, from the kit's
 * `FormCodeField`; this normalises it before checking it. Works with JS off
 * (a wrong code comes back as a field error with the typed code).
 */
export const linkDeviceProgram = (raw: unknown) =>
    Effect.gen(function* () {
        const input = yield* decodeInput({
            schema: LinkDeviceInputSchema,
            what: 'device code',
        })(raw)
        const code = normaliseDeviceCode(input.code)
        if (!/^[A-Z0-9]{8}$/.test(code)) {
            return yield* Effect.fail(
                codeError('A device code has 8 letters and digits.')
            )
        }
        if (code !== DEMO_DEVICE_CODE) {
            return yield* Effect.fail(
                codeError('No device shows this code. Try DEMO-2026.')
            )
        }
        return { device: 'Demo BLOCK' }
    })
