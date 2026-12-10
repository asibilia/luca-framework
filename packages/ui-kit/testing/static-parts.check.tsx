import type { ICON_NAMES } from './static-parts-view.tsx'

import {
    Badge,
    BarChart,
    Disclosure,
    Grid,
    Icon,
    Image,
    LinkList,
    List,
    ListItem,
    StickyBottomBar,
    Strong,
    type IconName,
} from '../src/ui/index.ts'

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
    <Grid columns={2} minColumn="sm">
        a
    </Grid>,
    <Grid columns="auto" minColumn="lg">
        a
    </Grid>,
    // @ts-expect-error minColumn is only for columns 2, 3, 4 and 'auto'
    <Grid columns="planner" minColumn="sm">
        a
    </Grid>,
    <Strong>bold</Strong>,
    <List variant="numbered">
        <ListItem>one</ListItem>
    </List>,
    <Disclosure summary="FAQ" marker="end">
        answer
    </Disclosure>,
    <Badge tone="danger" variant="solid">
        3
    </Badge>,
    <StickyBottomBar fill="full" center="Save" />,
    <BarChart variant="stat" stackBelow="none" items={[]} />,
    // @ts-expect-error stackBelow is only for variant="stat"
    <BarChart items={[]} stackBelow="none" />,
    // @ts-expect-error stackBelow is only for variant="stat"
    <BarChart variant="bars" items={[]} stackBelow="xs" />,
    <LinkList
        label="Mixed"
        items={[
            { id: 'a', href: '/a', label: 'A' },
            { id: 'b', label: 'B' },
        ]}
        onNavigate={(item) => {
            const href: string = item.href
            void href
        }}
    />,
    <LinkList
        label="Plain invalid trailing"
        items={[
            // @ts-expect-error trailing is only valid on linked rows
            { id: 'b', label: 'B', trailing: 'chevron' },
        ]}
    />,
]

/** `static-parts-view.tsx`'s `ICON_NAMES` lists every `IconName`, and only those. */
type Listed = (typeof ICON_NAMES)[number]
export const everyIconListed: [Exclude<IconName, Listed>] extends [never]
    ? true
    : false = true
export const onlyIconsListed: [Exclude<Listed, IconName>] extends [never]
    ? true
    : false = true
