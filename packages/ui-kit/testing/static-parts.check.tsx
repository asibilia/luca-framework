import type { ICON_NAMES } from './static-parts-view.tsx'

import { Icon, Image, type IconName } from '../src/ui/index.ts'

/**
 * Type probe for the kit's static parts: `tsc -p packages/ui-kit` must pass,
 * so every `@ts-expect-error` line below must really be a type error.
 */
export const probes = [
    <Image src="/a.png" alt="A" width={1} height={1} />,
    // @ts-expect-error alt is required
    <Image src="/a.png" width={1} height={1} />,
    // @ts-expect-error width is required
    <Image src="/a.png" alt="A" height={1} />,
    // @ts-expect-error height is required
    <Image src="/a.png" alt="A" width={1} />,
    // @ts-expect-error not one of the kit's icon names
    <Icon name="banana" />,
    <Icon name="chevron-left" />,
    <Image alt="A" width={1} height={1} fallback="A" />,
    <Image src="/a.png" alt="A" width={1} height={1} fallback="A" />,
    // @ts-expect-error src is required unless a fallback is given
    <Image alt="A" width={1} height={1} />,
]

/** `static-parts-view.tsx`'s `ICON_NAMES` lists every `IconName`, and only those. */
type Listed = (typeof ICON_NAMES)[number]
export const everyIconListed: [Exclude<IconName, Listed>] extends [never]
    ? true
    : false = true
export const onlyIconsListed: [Exclude<Listed, IconName>] extends [never]
    ? true
    : false = true
