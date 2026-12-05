import { describe, expect, it } from 'bun:test'

import { packedExports } from './build.ts'
import { exportTargets, packProblems } from './check-pack.ts'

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

    it('fails a tarball missing an export target, shipping a test or src/, or with a workspace range', () => {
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
                files: ['dist/a.js', 'dist/a.test.ts', 'src/a.ts'],
                shipsSource: false,
            })
        ).toEqual([
            'export target ./dist/a.d.ts is not in the package',
            'dist/a.test.ts ships (tests, probes, checks and fixtures never do)',
            'src/a.ts ships (the kit ships dist/, not src/)',
            'dependencies.other: workspace:* is unresolved',
        ])
    })
})
