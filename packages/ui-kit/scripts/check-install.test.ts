import { join } from 'node:path'

import { describe, expect, test } from 'bun:test'

import {
    consumerBunfig,
    consumerManifest,
    publicSubpaths,
    thirdPartyAgeExcludes,
    thirdPartyPins,
    youngPins,
} from './check-install.ts'

const KIT_DIR = new URL('..', import.meta.url)

describe('consumerBunfig', () => {
    test('sets a 7-day release age and excludes exactly the two kit names', () => {
        const bunfig = consumerBunfig([])
        expect(bunfig).toContain('minimumReleaseAge = 604800')
        expect(bunfig).toContain(
            'minimumReleaseAgeExcludes = ["@alecsibilia/ui-kit", "@alecsibilia/oxlint-plugin-ui-kit"]'
        )
        expect(bunfig).toContain('[install]')
        expect(bunfig).toContain('@alecsibilia/ui-kit/test/solid-preload')
    })
    test('adds the third-party excludes after the kit names', () => {
        expect(consumerBunfig(['effect', 'vite'])).toContain(
            'minimumReleaseAgeExcludes = ["@alecsibilia/ui-kit", "@alecsibilia/oxlint-plugin-ui-kit", "effect", "vite"]'
        )
    })
})

describe('thirdPartyAgeExcludes', () => {
    test("reads bunfig.toml's excludes, leaving out the @alecsibilia names", () => {
        expect(
            thirdPartyAgeExcludes(
                '[install]\nminimumReleaseAge = 604800\nminimumReleaseAgeExcludes = ["@alecsibilia/commit", "effect", "vite"]\n'
            )
        ).toEqual(['effect', 'vite'])
    })
    test('is empty when bunfig.toml lists no excludes', () => {
        expect(
            thirdPartyAgeExcludes('[install]\nminimumReleaseAge = 604800\n')
        ).toEqual([])
    })
})

describe('thirdPartyPins', () => {
    test('lists exact third-party pins from dependencies and peers, not the kit names', () => {
        expect(
            thirdPartyPins({
                dependencies: { yjs: '13.6.0' },
                peerDependencies: {
                    effect: '4.2.0',
                    '@alecsibilia/oxlint-plugin-ui-kit': '1.0.0',
                },
            }).sort()
        ).toEqual(['effect@4.2.0', 'yjs@13.6.0'])
    })
})

describe('youngPins', () => {
    const now = new Date('2026-12-07T00:00:00Z')
    test('reports a pin published less than 7 days ago', () => {
        expect(
            youngPins({
                pins: ['effect@4.2.0', 'yjs@13.6.0'],
                published: {
                    'effect@4.2.0': '2026-12-03T00:00:00Z',
                    'yjs@13.6.0': '2026-11-01T00:00:00Z',
                },
                now,
            })
        ).toEqual(['effect@4.2.0'])
    })
    test('reports nothing when every pin is older than 7 days', () => {
        expect(
            youngPins({
                pins: ['effect@4.2.0'],
                published: { 'effect@4.2.0': '2026-11-20T00:00:00Z' },
                now,
            })
        ).toEqual([])
    })
})

describe('install docs', () => {
    test('the README Install section shows the exact bunfig block and warns about scope wildcards', async () => {
        const readme = await Bun.file(new URL('README.md', KIT_DIR)).text()
        expect(readme).toContain(
            '[install]\nminimumReleaseAgeExcludes = ["@alecsibilia/ui-kit", "@alecsibilia/oxlint-plugin-ui-kit"]'
        )
        expect(readme).toContain('@alecsibilia/*')
        expect(readme).toMatch(/ignores a scope wildcard/)
    })
    test('the publishing guide says the kit keeps its own pins older than 7 days', async () => {
        const guide = await Bun.file(
            new URL('docs/ui-kit-publishing.md', KIT_DIR)
        ).text()
        expect(guide).toMatch(/pins[^\n]*older than 7 days/)
        const kit = '`@alecsibilia/ui-kit` and '
        const plugin = '`@alecsibilia/oxlint-plugin-ui-kit` to its '
        const tail = '`minimumReleaseAgeExcludes`, as'
        expect(guide).not.toContain(kit + plugin + tail)
    })
})

describe('publicSubpaths', () => {
    test('keeps module subpaths, drops the manifest, CSS and patterns', () => {
        expect(
            publicSubpaths({
                './logic': {},
                './ui/jsx-runtime': {},
                './ui/styles.css': './src/ui/styles.css',
                './migrations/*': './migrations/*',
                './package.json': './package.json',
            })
        ).toEqual(['./logic', './ui/jsx-runtime'])
    })

    test("imports the kit's /ui/html JSX source and its runtime", async () => {
        const manifest = await Bun.file(
            join(import.meta.dir, '..', 'package.json')
        ).json()
        const subpaths = publicSubpaths(manifest.exports)
        expect(subpaths).toContain('./ui/html')
        expect(subpaths).toContain('./ui/html/jsx-runtime')
    })

    test('imports the kit /ui/chart subpath', async () => {
        const manifest = await Bun.file(
            join(import.meta.dir, '..', 'package.json')
        ).json()
        expect(publicSubpaths(manifest.exports)).toContain('./ui/chart')
    })
})

describe('consumerManifest', () => {
    test('installs the tarballs over the peers, plus oxlint', () => {
        const manifest = consumerManifest({
            kit_tarball: '/tmp/kit.tgz',
            plugin_tarball: '/tmp/plugin.tgz',
            peers: { 'solid-js': '2.0.4' },
            oxlint: '1.95.0',
        })
        expect(manifest.dependencies).toEqual({
            'solid-js': '2.0.4',
            '@alecsibilia/ui-kit': 'file:/tmp/kit.tgz',
            '@alecsibilia/oxlint-plugin-ui-kit': 'file:/tmp/plugin.tgz',
            oxlint: '1.95.0',
        })
    })
})
