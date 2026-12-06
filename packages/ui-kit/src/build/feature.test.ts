import { join } from 'node:path'

import { describe, expect, it } from 'bun:test'

import { featureFiles } from './feature.ts'

describe('ui-kit feature', () => {
    it("lists a feature's files across the app's layers by base name (`<name>.` or `<name>-`), not other names that start alike", () => {
        const appDir = join(import.meta.dir, 'fixtures', 'broken-app')
        expect(featureFiles({ appDir, name: 'solid' })).toEqual([
            'src/models/solid.model.ts',
        ])
        expect(featureFiles({ appDir, name: 'plan' })).toEqual([])
        expect(
            featureFiles({
                appDir: join(import.meta.dir, 'fixtures', 'clean-app'),
                name: 'plan',
            })
        ).toEqual(['src/models/plan.model.ts', 'src/views/plan-view.tsx'])
    })
})
