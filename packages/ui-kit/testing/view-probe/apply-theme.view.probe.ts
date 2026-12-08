/**
 * A view probe for `src/logic/theme.test.ts`: runs under
 * `bun --conditions=browser` with the kit's DOM preload (via
 * `runViewProbe`), runs the `applyTheme` kit Command through the kit's
 * Command runner for `dark`, then `light`, then `auto`, and prints
 * `document.documentElement.getAttribute('data-theme')` after each, as JSON.
 */
import { applyTheme, type KitCommand } from '../../src/logic/index.ts'
import { createCommandRunner } from '../../src/view/command-runner.ts'

const settle = async () => {
    for (let i = 0; i < 20; i += 1)
        await new Promise((resolve) => setTimeout(resolve, 0))
}

const runner = createCommandRunner<never, KitCommand>({}, () => {}, null)
const themeNow = () => document.documentElement.getAttribute('data-theme')

runner.run([applyTheme({ theme: 'dark' })])
await settle()
const afterDark = themeNow()

runner.run([applyTheme({ theme: 'light' })])
await settle()
const afterLight = themeNow()

runner.run([applyTheme({ theme: 'auto' })])
await settle()
const afterAuto = themeNow()

console.log(JSON.stringify({ afterDark, afterLight, afterAuto }))
