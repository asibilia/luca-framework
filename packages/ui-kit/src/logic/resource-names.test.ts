import { describe, expect, it } from 'bun:test'

import { bucketNameProblem, resourceNamePart } from './resource-names.ts'

describe('resourceNamePart', () => {
    it('lowercases a binding and turns each underscore into a dash', () => {
        expect(resourceNamePart('DEVICE_FILES')).toBe('device-files')
        expect(resourceNamePart('A_B_C')).toBe('a-b-c')
    })

    it('leaves a binding with no underscore as it was before (lowercased)', () => {
        expect(resourceNamePart('FILES')).toBe('files')
        expect(resourceNamePart('DB')).toBe('db')
        expect(resourceNamePart('Logs2')).toBe('logs2')
    })
})

describe('bucketNameProblem', () => {
    it('accepts 3 to 63 lowercase letters, numbers and dashes', () => {
        expect(bucketNameProblem('abc')).toBeUndefined()
        expect(bucketNameProblem('my-app-device-files-local')).toBeUndefined()
        expect(bucketNameProblem('a'.repeat(63))).toBeUndefined()
    })

    it('names what is wrong with an invalid bucket name', () => {
        expect(bucketNameProblem('ab')).toContain('3 to 63')
        expect(bucketNameProblem('a'.repeat(64))).toContain('3 to 63')
        expect(bucketNameProblem('my-app-$files')).toContain(
            'lowercase letters, numbers and dashes'
        )
        expect(bucketNameProblem('my_app')).toContain(
            'lowercase letters, numbers and dashes'
        )
        expect(bucketNameProblem('-my-app')).toContain('dash')
        expect(bucketNameProblem('my-app-')).toContain('dash')
    })
})
