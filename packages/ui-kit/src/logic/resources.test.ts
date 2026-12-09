import { readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'

import { describe, expect, it } from 'bun:test'

import {
    bindingSpecsOf,
    defineResources,
    resourceProblems,
    type ResourcesDecl,
} from './resources.ts'

import { declareLiveRooms } from '../live/declaration.ts'
import * as logic from './index.ts'

/* The resource declaration: the bindings it gives, and what is wrong with it. */

const base: ResourcesDecl = {
    name: 'fixture-app',
    compatibility: { date: '2026-11-01', flags: [] },
}

describe('resources', () => {
    it('bindingSpecsOf names every binding with its kind, live rooms included', () => {
        const resources = defineResources({
            ...base,
            d1: { DB: {} },
            r2: { FILES: {} },
            rateLimits: {
                SIGN_IN_LIMIT: { namespaceId: '1', limit: 5, period: 60 },
            },
            durableObjects: {
                COUNTER: { className: 'Counter', migrationTag: 'v1' },
            },
            liveRooms: declareLiveRooms({
                durableObject: {
                    binding: 'LIVE_ROOM',
                    className: 'LiveRoom',
                    migrationTag: 'v2',
                },
                connectLimit: {
                    binding: 'LIVE_CONNECT_LIMIT',
                    namespaceId: '2',
                    limit: 30,
                    period: 60,
                },
                types: { page: { presence: true } },
            }),
        })
        expect(bindingSpecsOf(resources)).toEqual({
            DB: { kind: 'D1', method: 'prepare' },
            FILES: { kind: 'R2', method: 'put' },
            SIGN_IN_LIMIT: { kind: 'rate limit', method: 'limit' },
            COUNTER: { kind: 'Durable Object namespace', method: 'idFromName' },
            LIVE_ROOM: {
                kind: 'Durable Object namespace',
                method: 'idFromName',
            },
            LIVE_CONNECT_LIMIT: { kind: 'rate limit', method: 'limit' },
        })
    })

    it('resourceProblems: none for a sound declaration', () => {
        expect(
            resourceProblems({
                ...base,
                d1: { DB: {} },
                sessions: { database: 'DB' },
            })
        ).toEqual([])
    })

    it('resourceProblems: a name declared twice, and a sessions database that is not a D1 binding', () => {
        expect(
            resourceProblems({
                ...base,
                d1: { DB: {} },
                r2: { DB: {} },
                sessions: { database: 'MISSING' },
            })
        ).toEqual([
            'binding "DB" is declared in both d1 and r2',
            'sessions.database "MISSING" is not a D1 binding declared in d1',
        ])
    })

    it("resourceProblems: sessions.schema 'app' needs a migrations folder on the sessions database", () => {
        expect(
            resourceProblems({
                ...base,
                d1: { DB: {} },
                sessions: { database: 'DB', schema: 'app' },
            })
        ).toContain(
            'sessions.schema is "app" but d1.DB has no migrations folder'
        )
    })

    it('resourceProblems: an R2 binding with an underscore is fine; its bucket name gets a dash', () => {
        expect(
            resourceProblems({ ...base, r2: { DEVICE_FILES: {}, FILES: {} } })
        ).toEqual([])
    })

    it('resourceProblems: an R2 binding whose bucket name would still be invalid, named with the rule', () => {
        const problems = resourceProblems({
            ...base,
            r2: { $FILES: {}, ['X'.repeat(60)]: {} },
        })
        expect(problems).toHaveLength(2)
        expect(problems[0]).toContain('r2.$FILES')
        expect(problems[0]).toContain('"fixture-app-$files"')
        expect(problems[0]).toContain('lowercase letters, numbers and dashes')
        expect(problems[1]).toContain(`r2.${'X'.repeat(60)}`)
        expect(problems[1]).toContain('3 to 63')
    })

    it("ResourcesDecl['sessions'] declares schema?: 'kit' | 'app', documented as the app's migrations creating sessions", () => {
        const source = readFileSync(
            join(import.meta.dir, 'resources.ts'),
            'utf8'
        )
        const field = source.indexOf("readonly schema?: 'kit' | 'app'")
        expect(field).toBeGreaterThan(source.indexOf('readonly sessions?: {'))
        const doc = source.slice(source.lastIndexOf('/**', field), field)
        expect(doc).toContain("'app'")
        expect(doc).toMatch(/migrations/)
        expect(doc).toMatch(/sessions/)
        expect(doc).toMatch(/kit applies (none|no)/)
    })
})

describe('the email declaration', () => {
    const mailing = defineResources({
        ...base,
        email: { EMAIL: { from: 'hello@example.com' } },
    })

    it('ResourcesDecl takes an optional email record, and /logic exports the email helpers', () => {
        const decl: ResourcesDecl = mailing
        expect(decl.email?.EMAIL?.from).toBe('hello@example.com')
        // `EnvOf` types the sender as an optional `SendEmailBinding`.
        const binding: logic.SendEmailBinding = {
            send: () => Promise.resolve({ messageId: 'm-1' }),
        }
        const env: logic.EnvOf<typeof mailing> = { EMAIL: binding }
        const sender: logic.SendEmailBinding | undefined = env.EMAIL
        expect(sender).toBe(binding)
        expect(typeof logic.isEmailAddress).toBe('function')
        expect(typeof logic.senderAddress).toBe('function')
        expect(typeof logic.senderName).toBe('function')
    })

    it('isEmailAddress is true only for one bare address', () => {
        expect(logic.isEmailAddress('hello@example.com')).toBe(true)
        for (const value of [
            'nope',
            '',
            'a@b',
            'a b@example.com',
            'a@x.com, b@x.com',
            'HeartGold \x3Chello@example.com\x3E',
        ]) {
            expect(logic.isEmailAddress(value)).toBe(false)
        }
    })

    it('bindingSpecsOf gives an email sender the send email kind', () => {
        expect(bindingSpecsOf(mailing)).toEqual({
            EMAIL: { kind: 'send email', method: 'send' },
        })
    })

    it('resourceProblems: an email binding name declared in d1 too', () => {
        expect(
            resourceProblems({
                ...base,
                d1: { EMAIL: {} },
                email: { EMAIL: { from: 'hello@example.com' } },
            })
        ).toEqual(['binding "EMAIL" is declared in both d1 and email'])
    })

    it('resourceProblems: a from that is not an email address', () => {
        expect(
            resourceProblems({ ...base, email: { EMAIL: { from: 'nope' } } })
        ).toEqual(['email.EMAIL.from "nope" is not an email address'])
        expect(
            resourceProblems({
                ...base,
                email: { EMAIL: { from: 'HeartGold hello@example.com' } },
            })
        ).toEqual([
            'email.EMAIL.from "HeartGold hello@example.com" is not an email address',
        ])
    })

    it('senderAddress and senderName read either from form, and senderAddress throws on a bad one', () => {
        const named = 'HeartGold \x3Chello@example.com\x3E'
        expect(logic.senderAddress({ from: named })).toBe('hello@example.com')
        expect(logic.senderAddress({ from: 'hello@example.com' })).toBe(
            'hello@example.com'
        )
        expect(logic.senderName({ from: named })).toBe('HeartGold')
        expect(logic.senderName({ from: 'hello@example.com' })).toBeUndefined()
        expect(() => logic.senderAddress({ from: 'nope' })).toThrow(
            'senderAddress: from "nope" is not an email address.'
        )
    })

    it('the rules guide and the README list Email Sending in their Data rows', () => {
        const dataRow = (file: string): string => {
            const path = resolve(import.meta.dirname, '../..', file)
            const lines = readFileSync(path, 'utf8').split('\n')
            return lines.find((line) => line.startsWith('| Data |')) ?? ''
        }
        expect(dataRow('docs/ui-kit-rules.md')).toContain('Email Sending')
        expect(dataRow('README.md')).toContain('Email Sending')
    })
})
