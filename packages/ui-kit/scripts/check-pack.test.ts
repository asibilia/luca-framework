import { join } from 'node:path'

import { describe, expect, it } from 'bun:test'

import { packedExports } from './build.ts'
import { exportTargets, kitRequiredFiles, packProblems } from './check-pack.ts'

describe('the kit pack', () => {
    it('packs exports onto dist: JS, JSX for Solid files, .d.ts for types, CSS as is', () => {
        expect(
            packedExports({
                './view': {
                    types: './src/view/index.ts',
                    default: './src/view/index.ts',
                },
                './live/cursors': { default: './src/live/cursors/index.tsx' },
                './ui/styles.css': './src/ui/styles.css',
                './x': { browser: './guards/server-only.js' },
            })
        ).toEqual({
            './view': {
                types: './dist/view/index.d.ts',
                default: './dist/view/index.js',
            },
            './live/cursors': { default: './dist/live/cursors/index.jsx' },
            './ui/styles.css': './dist/ui/styles.css',
            './x': { browser: './guards/server-only.js' },
        })
    })

    it('fails a tarball missing an export target, shipping a test, src/, or examples/, or with a workspace range', () => {
        const manifest = {
            exports: {
                './a': { types: './dist/a.d.ts', default: './dist/a.js' },
            },
            dependencies: { yjs: '13.6.33', other: 'workspace:*' },
        }
        expect(exportTargets(manifest.exports)).toEqual([
            './dist/a.d.ts',
            './dist/a.js',
        ])
        expect(
            packProblems({
                manifest,
                files: [
                    'dist/a.js',
                    'dist/a.test.ts',
                    'src/a.ts',
                    'examples/demo/package.json',
                ],
                shipsSource: false,
                required: [],
            })
        ).toEqual([
            'export target ./dist/a.d.ts is not in the package',
            'dist/a.test.ts ships (tests, probes, checks and fixtures never do)',
            'src/a.ts ships (the kit ships dist/, not src/)',
            'examples/demo/package.json ships (examples never ship in the tarball)',
            'dependencies.other: workspace:* is unresolved',
        ])
    })

    it('fails a kit tarball missing a guide or the advocate', () => {
        expect(
            packProblems({
                manifest: {},
                files: ['README.md', 'docs/ui-kit-rules.md'],
                shipsSource: false,
                required: [
                    'README.md',
                    'agents/ui-kit-advocate.md',
                    'docs/ui-kit-rules.md',
                ],
            })
        ).toEqual(['agents/ui-kit-advocate.md is not in the package'])
    })

    it('requires the kit README, the advocate and every guide in docs/', async () => {
        const required = await kitRequiredFiles(join(import.meta.dir, '..'))
        for (const file of [
            'README.md',
            'agents/ui-kit-advocate.md',
            'docs/ui-kit-rules.md',
            'docs/ui-kit-architecture.md',
            'docs/ui-kit-structure.md',
        ]) {
            expect(required).toContain(file)
        }
    })
})
