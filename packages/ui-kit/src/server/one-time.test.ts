import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { describe, expect, it } from 'bun:test'

import {
    hashSecret,
    oneTimeCode,
    oneTimeToken,
    secretsEqual,
} from './one-time.ts'

const KIT_DIR = join(import.meta.dir, '..', '..')

/** A random source that hands out the queued values, one per slot asked for. */
function stubRandom(values: number[]) {
    const queue = [...values]
    return <T extends Uint32Array>(array: T): T => {
        for (let i = 0; i < array.length; i++) array[i] = queue.shift() ?? 0
        return array
    }
}

type CodeWithSource = (random: ReturnType<typeof stubRandom>) => string

describe('one-time secrets', () => {
    it('oneTimeToken is 43 base64url characters and two calls differ', () => {
        const a = oneTimeToken()
        const b = oneTimeToken()
        expect(a).toMatch(/^[A-Za-z0-9_-]{43}$/)
        expect(a).not.toBe(b)
    })

    it('oneTimeCode is six digits over 10,000 calls', () => {
        for (let i = 0; i < 10_000; i++) {
            expect(oneTimeCode()).toMatch(/^\d{6}$/)
        }
    })

    it('oneTimeCode pads a stubbed 42 to 000042', () => {
        const code = oneTimeCode as unknown as CodeWithSource
        expect(code(stubRandom([42]))).toBe('000042')
    })

    it('oneTimeCode rejects values at or above 4294000000 before taking one', () => {
        const code = oneTimeCode as unknown as CodeWithSource
        expect(code(stubRandom([4_294_000_000, 7]))).toBe('000007')
    })

    it('hashSecret is the SHA-256 hex of salt:secret', async () => {
        const hash = await hashSecret({
            secret: '123456',
            salt: 'a@example.com',
        })
        expect(hash).toBe(
            'fd70857da78e9d8b3a28c63f637779236db7af3f46ce9d73ee9087f1d51c00d6'
        )
    })

    it('secretsEqual is true on equal hex, false on a changed character or other length', () => {
        const hex = 'fd70857da78e9d8b'
        expect(secretsEqual({ a: hex, b: hex })).toBe(true)
        expect(secretsEqual({ a: hex, b: 'fd70857da78e9d8c' })).toBe(false)
        expect(secretsEqual({ a: hex, b: hex.slice(0, -1) })).toBe(false)
    })

    it('the architecture guide has a One-time codes paragraph with the attempt cap', () => {
        const guide = readFileSync(
            join(KIT_DIR, 'docs', 'ui-kit-architecture.md'),
            'utf8'
        )
        const paragraph = guide
            .split(/\n\n/)
            .find((p) => p.startsWith('**One-time codes.**'))
        expect(paragraph).toBeDefined()
        expect(paragraph).toContain('D1')
        expect(paragraph).toContain('5 failed attempts')
        expect(paragraph).toContain('verify mutation')
        expect(paragraph).toContain('rateLimit')
        expect(paragraph).toContain('second guard')
    })

    it('the README /server row lists the one-time helpers', () => {
        const readme = readFileSync(join(KIT_DIR, 'README.md'), 'utf8')
        const row = readme.split('\n').find((l) => l.startsWith('| `/server`'))
        const names = ['oneTimeToken', 'oneTimeCode', 'hashSecret']
        for (const name of [...names, 'secretsEqual']) {
            expect(row).toContain(name)
        }
    })
})
