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
    'home',
    'book',
    'users',
    'swap',
    'calendar',
    'user',
    'menu',
    'settings',
    'help',
    'gift',
    'download',
    'plus',
    'minus',
    'more-vertical',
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

/** Three images: plain, pixelated, and eager, for `static-parts.test.ts`. */
export function ImageVariantsView(_props: {
    readonly state: null
    readonly send: (msg: never) => void
}) {
    return (
        <section>
            <Image src="/plain.png" alt="Plain" width={16} height={16} />
            <Image
                src="/pixel.png"
                alt="Pixel"
                width={16}
                height={16}
                pixelated
            />
            <Image
                src="/eager.png"
                alt="Eager"
                width={16}
                height={16}
                loading="eager"
            />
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

/** `Image` with a `fallback` label: with a picture, and with none. */
export function ImageFallbackView(_props: {
    readonly state: null
    readonly send: (msg: never) => void
}) {
    return (
        <section>
            <Image
                src="/mon.png"
                alt="Pikachu"
                width={96}
                height={80}
                fallback="Pikachu"
            />
            <Image
                alt="No picture yet"
                width={48}
                height={40}
                fallback="Eevee"
            />
        </section>
    )
}
