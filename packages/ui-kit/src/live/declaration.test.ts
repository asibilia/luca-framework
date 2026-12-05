import { describe, expect, it } from 'bun:test'

import { declareLiveRooms } from './declaration.ts'

describe('declareLiveRooms', () => {
    it('checks the declaration at load', () => {
        expect(() =>
            declareLiveRooms({
                durableObject: {
                    binding: 'R',
                    className: 'R',
                    migrationTag: 'v1',
                },
                types: { Bad: {} },
            })
        ).toThrow(/bad room type name "Bad"/)
        expect(() =>
            declareLiveRooms({
                durableObject: {
                    binding: 'R',
                    className: 'R',
                    migrationTag: 'v1',
                },
                types: { a: { docs: ['x', 'x'] } },
            })
        ).toThrow(/declares a doc twice/)
        expect(() =>
            declareLiveRooms({
                durableObject: {
                    binding: 'R-1',
                    className: 'R',
                    migrationTag: 'v1',
                },
                types: { a: {} },
            })
        ).toThrow(/binding name/)
    })
})
