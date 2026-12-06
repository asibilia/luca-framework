import { describe, expect, test } from 'bun:test'

import { consumerManifest, publicSubpaths } from './check-install.ts'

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
