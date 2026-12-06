#!/usr/bin/env bun
// The `ui-kit` command: the source in this repo, the built CLI when the
// package is installed from npm (it ships `dist/`, not `src/`).
import { existsSync } from 'node:fs'

const source = new URL('../src/build/cli.ts', import.meta.url)
const { main } = await import(
    existsSync(source)
        ? source.href
        : new URL('../dist/build/cli.js', import.meta.url).href
)
process.exit(await main(process.argv.slice(2)))
