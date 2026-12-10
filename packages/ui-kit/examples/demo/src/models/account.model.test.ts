import { fieldErrorOf, routePathsOf } from '@alecsibilia/ui-kit/logic'
import { story } from '@alecsibilia/ui-kit/test'
import { describe, expect, it } from 'bun:test'

import {
    accountAvatarLabel,
    accountInitial,
    initialAccountModel,
    initialSignInModel,
    signInNext,
    updateAccount,
    updateSignIn,
} from './account.model.ts'
import { initRouteModel } from './shell.model.ts'

import { routeAuth, routes } from '../routes.ts'

const PATHS = routePathsOf(routes)
const init = (url: string) => initRouteModel(PATHS, routeAuth, url)

describe('account forms (FormStatus as data)', () => {
    it('link a device: the code is sent as typed; a wrong code is a field error on code', () => {
        story(updateAccount, initialAccountModel)
            .send({
                _tag: 'LinkDeviceSubmitted',
                fields: { code: 'demo-2026' },
            })
            .expectModel((m) => expect(m.linkDevice._tag).toBe('Submitting'))
            .expectCommands([
                { _tag: 'SubmitLinkDevice', input: { code: 'demo-2026' } },
            ])
            .send({
                _tag: 'LinkDeviceFinished',
                result: {
                    _tag: 'Err',
                    error: {
                        _tag: 'ValidationFailed',
                        message: 'No device shows this code.',
                        field_errors: [
                            {
                                field: 'code',
                                message: 'No device shows this code.',
                            },
                        ],
                    },
                },
            })
            .expectModel((m) =>
                expect(
                    fieldErrorOf({ status: m.linkDevice, field: 'code' })
                ).toBe('No device shows this code.')
            )
            .expectCommands([])
    })

    it('sign-in: Submitted -> Submitting + one mutation Command; field errors from ValidationFailed', () => {
        story(updateSignIn, initialSignInModel)
            .send({
                _tag: 'Submitted',
                fields: { display_name: 'x', _return: '/sign-in' },
                next: '/plans/x',
            })
            .expectModel((m) => expect(m.form._tag).toBe('Submitting'))
            .expectCommands([
                { _tag: 'SubmitSignIn', input: { display_name: 'x' } },
            ])
            .send({
                _tag: 'Submitted',
                fields: { display_name: 'y' },
                next: '/plans/x',
            })
            .expectCommands([])
            .send({
                _tag: 'Finished',
                result: {
                    _tag: 'Err',
                    error: {
                        _tag: 'ValidationFailed',
                        message: 'Invalid sign-in',
                        field_errors: [
                            {
                                field: 'display_name',
                                message: 'Use 2 to 32 characters.',
                            },
                        ],
                    },
                },
            })
            .expectModel((m) =>
                expect(
                    fieldErrorOf({ status: m.form, field: 'display_name' })
                ).toBe('Use 2 to 32 characters.')
            )
            .send({
                _tag: 'Submitted',
                fields: { display_name: 'Ok Name' },
                next: '/plans/x',
            })
            .send({
                _tag: 'Finished',
                result: {
                    _tag: 'Ok',
                    value: {
                        user_id: 'u',
                        display_name: 'Ok Name',
                        expires_at: 1,
                    },
                },
            })
            .expectModel((m) => expect(m.form._tag).toBe('Succeeded'))
            // Signed in: on to `next` (a full page load; the same rule as the no-JS redirect)
            .expectCommands([{ _tag: 'Navigate', href: '/plans/x' }])
        expect(
            signInNext(
                init('/sign-in?next=%2Fnope').route as never,
                PATHS,
                routeAuth
            )
        ).toBe('/account')
        expect(
            signInNext(
                init('/sign-in?next=%2Fplans%2Fx').route as never,
                PATHS,
                routeAuth
            )
        ).toBe('/plans/x')
    })
})

describe('account selectors', () => {
    it("names the Avatar and gives it the name's first character", () => {
        const account = {
            user_id: 'u1',
            display_name: 'lyra',
            created_at: 0,
            session_expires_at: 0,
        }
        expect(accountInitial(account)).toBe('l')
        expect(accountAvatarLabel(account)).toBe("lyra's account")
    })
})
