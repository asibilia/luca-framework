import { Disclosure, Icon, Image, Progress } from '../src/ui/index.ts'

/**
 * A view of the kit's static parts for `static-parts.test.ts`: a disclosure
 * (closed), a progress bar, an image and one icon per name, with and without
 * a label.
 */
export const ICON_NAMES = [
    'close',
    'check',
    'info',
    'warning',
    'star',
    'target',
    'upload',
    'search',
    'chevron-up',
    'chevron-down',
    'chevron-left',
    'chevron-right',
] as const

export function StaticPartsView(_props: {
    readonly state: null
    readonly send: (msg: never) => void
}) {
    return (
        <section>
            <Disclosure summary="More details">
                <p>Hidden but present</p>
            </Disclosure>
            <Progress value={30} max={120} label="Sim progress" />
            <Image src="/art.png" alt="Gear art" width={64} height={32} />
            <Icon name="close" label="Close dialog" />
            <Icon name="star" />
        </section>
    )
}

export function AllIconsView(_props: {
    readonly state: null
    readonly send: (msg: never) => void
}) {
    return (
        <div>
            {ICON_NAMES.map((name) => (
                <Icon name={name} />
            ))}
        </div>
    )
}
