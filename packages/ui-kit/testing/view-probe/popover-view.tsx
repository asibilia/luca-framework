/**
 * A small view for the Popover and Tooltip tests: one popover with a
 * text trigger, one with an icon trigger named by its label, one tooltip
 * on a trigger.
 */
import { Popover, Tooltip } from '../../src/ui/index.ts'

export function PopoverView(_props: {
    readonly state: Record<string, never>
    readonly send: (msg: never) => void
}) {
    return (
        <section>
            <Popover label="Details">
                <p>Gear details</p>
            </Popover>
            <Popover label="Options for Lyra" trigger={{ icon: 'menu' }}>
                <p>Lyra's options</p>
            </Popover>
            <Tooltip label="Info" text="Help text" />
        </section>
    )
}
