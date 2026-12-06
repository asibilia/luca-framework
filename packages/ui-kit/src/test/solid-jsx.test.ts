import { describe, expect, test } from 'bun:test'

import { compileSolidJsx } from './solid-jsx.ts'

describe('compileSolidJsx', () => {
    test('compiles Solid JSX to server-side JS with no JSX left', () => {
        const out = compileSolidJsx({
            source: 'export const Greeting = (props) => <b>hi {props.name}</b>',
            path: 'greeting.jsx',
        })
        expect(out).toContain('@solidjs/web')
        expect(out).not.toContain('<b>')
    })
})
