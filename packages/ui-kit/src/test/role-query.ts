/**
 * Finds elements by ARIA role and accessible name, the only way the kit's
 * view test helpers find elements (so every test also checks a little
 * accessibility). Works over any DOM-like tree: the parsed server markup
 * of `renderHtml`, or the happy-dom document of `renderView`.
 *
 * A small, practical subset of WAI-ARIA's implicit roles and the accessible
 * name computation: `role`, `aria-labelledby`, `aria-label`, `<label>`
 * (wrapping or `for`), `alt`, `<legend>`, `<figcaption>`, `<caption>`,
 * text content for roles named from content, then `title`. Subtrees with
 * `hidden` or `aria-hidden="true"` are skipped.
 */

/** A DOM-like node: an element (`nodeType` 1) or text (`nodeType` 3). */
export interface QueryNode {
    readonly nodeType: number
    readonly textContent: string | null
    readonly childNodes: ArrayLike<QueryNode>
}

/** A DOM-like element. */
export interface QueryElement extends QueryNode {
    readonly tagName: string
    getAttribute(name: string): string | null
}

function isElement(node: QueryNode): node is QueryElement {
    return node.nodeType === 1
}

const tagOf = (el: QueryElement) => el.tagName.toLowerCase()

const attr = (el: QueryElement, name: string) => el.getAttribute(name)

const clean = (text: string) => text.replace(/\s+/g, ' ').trim()

const TAG_ROLES: Readonly<Record<string, string>> = {
    article: 'article',
    aside: 'complementary',
    button: 'button',
    datalist: 'listbox',
    details: 'group',
    dialog: 'dialog',
    fieldset: 'group',
    figure: 'figure',
    footer: 'contentinfo',
    form: 'form',
    h1: 'heading',
    h2: 'heading',
    h3: 'heading',
    h4: 'heading',
    h5: 'heading',
    h6: 'heading',
    header: 'banner',
    hr: 'separator',
    li: 'listitem',
    main: 'main',
    menu: 'list',
    meter: 'meter',
    nav: 'navigation',
    ol: 'list',
    optgroup: 'group',
    option: 'option',
    output: 'status',
    progress: 'progressbar',
    search: 'search',
    section: 'region',
    table: 'table',
    tbody: 'rowgroup',
    td: 'cell',
    textarea: 'textbox',
    tfoot: 'rowgroup',
    th: 'columnheader',
    thead: 'rowgroup',
    tr: 'row',
    ul: 'list',
}

const INPUT_ROLES: Readonly<Record<string, string>> = {
    button: 'button',
    checkbox: 'checkbox',
    email: 'textbox',
    image: 'button',
    number: 'spinbutton',
    radio: 'radio',
    range: 'slider',
    reset: 'button',
    search: 'searchbox',
    submit: 'button',
    tel: 'textbox',
    text: 'textbox',
    url: 'textbox',
}

/** Roles whose accessible name comes from their content. */
const NAMED_FROM_CONTENT = new Set([
    'button',
    'cell',
    'checkbox',
    'columnheader',
    'heading',
    'link',
    'menuitem',
    'option',
    'radio',
    'row',
    'rowheader',
    'switch',
    'tab',
    'tooltip',
    'treeitem',
])

/** The name an `<input type="submit|reset">` has with no `value`. */
const BUTTON_DEFAULT_NAMES: Readonly<Record<string, string>> = {
    submit: 'Submit',
    reset: 'Reset',
}

/** The child element that names a fieldset, figure or table. */
const CAPTION_TAGS: Readonly<Record<string, string>> = {
    fieldset: 'legend',
    figure: 'figcaption',
    table: 'caption',
}

const LABELABLE = new Set([
    'input',
    'meter',
    'output',
    'progress',
    'select',
    'textarea',
])

/** The element's role: its `role` attribute, else its implicit role. */
export function roleOf(el: QueryElement): string | undefined {
    const explicit = attr(el, 'role')?.trim().split(/\s+/)[0]
    if (explicit !== undefined && explicit !== '') return explicit
    const tag = tagOf(el)
    if (tag === 'a' || tag === 'area') {
        return attr(el, 'href') === null ? undefined : 'link'
    }
    if (tag === 'img') return attr(el, 'alt') === '' ? 'presentation' : 'img'
    if (tag === 'select') {
        const size = Number(attr(el, 'size') ?? '0')
        return attr(el, 'multiple') !== null || size > 1
            ? 'listbox'
            : 'combobox'
    }
    if (tag === 'input') {
        const type = (attr(el, 'type') ?? 'text').toLowerCase()
        if (attr(el, 'list') !== null && INPUT_ROLES[type] === 'textbox') {
            return 'combobox'
        }
        return INPUT_ROLES[type]
    }
    if (tag === 'section') {
        const named = attr(el, 'aria-label') ?? attr(el, 'aria-labelledby')
        return named === null ? undefined : 'region'
    }
    return TAG_ROLES[tag]
}

const isHidden = (el: QueryElement) =>
    attr(el, 'hidden') !== null ||
    attr(el, 'aria-hidden') === 'true' ||
    ['script', 'style', 'template'].includes(tagOf(el))

const CONTROLS = new Set(['input', 'select', 'textarea'])

/** The text an element's subtree gives a name (`skipControls` for labels). */
function textOf({
    node,
    skipControls,
}: {
    node: QueryNode
    skipControls: boolean
}): string {
    if (!isElement(node)) {
        return node.nodeType === 3 ? (node.textContent ?? '') : ''
    }
    if (isHidden(node)) return ''
    const label = attr(node, 'aria-label')
    if (label !== null && label.trim() !== '') return ` ${label} `
    const tag = tagOf(node)
    if (tag === 'img') return attr(node, 'alt') ?? ''
    if (skipControls && CONTROLS.has(tag)) return ''
    const inner = Array.from(node.childNodes, (child) =>
        textOf({ node: child, skipControls })
    )
    return ` ${inner.join('')} `
}

const childElements = (el: QueryElement) =>
    Array.from(el.childNodes).filter(isElement)

/** What the walk knows about the whole tree: elements by id, labels by `for`. */
interface TreeIndex {
    readonly ids: ReadonlyMap<string, QueryElement>
    readonly labelsFor: ReadonlyMap<string, readonly QueryElement[]>
}

function indexTree(root: QueryElement): TreeIndex {
    const ids = new Map<string, QueryElement>()
    const labelsFor = new Map<string, QueryElement[]>()
    const visit = (el: QueryElement) => {
        const id = attr(el, 'id')
        if (id !== null && !ids.has(id)) ids.set(id, el)
        const target = tagOf(el) === 'label' ? attr(el, 'for') : null
        if (target !== null) {
            labelsFor.set(target, [...(labelsFor.get(target) ?? []), el])
        }
        childElements(el).forEach(visit)
    }
    visit(root)
    return { ids, labelsFor }
}

function firstChildText({
    el,
    tag,
}: {
    el: QueryElement
    tag: string
}): string {
    const child = childElements(el).find((c) => tagOf(c) === tag)
    return child === undefined
        ? ''
        : textOf({ node: child, skipControls: false })
}

/** The element's accessible name, whitespace collapsed. */
function nameOf({
    el,
    role,
    label,
    index,
}: {
    el: QueryElement
    role: string
    label: QueryElement | undefined
    index: TreeIndex
}): string {
    const labelledBy = attr(el, 'aria-labelledby')
    if (labelledBy !== null) {
        const parts = labelledBy
            .split(/\s+/)
            .map((id) => index.ids.get(id))
            .filter((part) => part !== undefined)
            .map((part) => textOf({ node: part, skipControls: false }))
        if (parts.length > 0) return clean(parts.join(' '))
    }
    const ariaLabel = attr(el, 'aria-label')
    if (ariaLabel !== null && ariaLabel.trim() !== '') return clean(ariaLabel)
    const tag = tagOf(el)
    const type = (attr(el, 'type') ?? '').toLowerCase()
    if (tag === 'input' && ['button', 'submit', 'reset'].includes(type)) {
        return clean(attr(el, 'value') ?? BUTTON_DEFAULT_NAMES[type] ?? '')
    }
    if (tag === 'img' || (tag === 'input' && type === 'image')) {
        return clean(attr(el, 'alt') ?? '')
    }
    if (LABELABLE.has(tag)) {
        const id = attr(el, 'id')
        const labels = [
            ...(id === null ? [] : (index.labelsFor.get(id) ?? [])),
            ...(label === undefined ? [] : [label]),
        ]
        const text = clean(
            labels.map((l) => textOf({ node: l, skipControls: true })).join(' ')
        )
        if (text !== '') return text
    }
    const captionTag = CAPTION_TAGS[tag]
    const caption = clean(
        captionTag === undefined ? '' : firstChildText({ el, tag: captionTag })
    )
    if (caption !== '') return caption
    if (NAMED_FROM_CONTENT.has(role)) {
        const text = clean(textOf({ node: el, skipControls: false }))
        if (text !== '') return text
    }
    return clean(attr(el, 'title') ?? '')
}

/** A visible element with a role, and its accessible name. */
interface RoleEntry<E> {
    readonly el: E
    readonly role: string
    readonly name: string
}

/** Every visible element with a role, with its role and accessible name. */
function roleEntries<E extends QueryElement>({
    root,
    children,
}: {
    root: E
    children: (el: E) => readonly E[]
}): RoleEntry<E>[] {
    const index = indexTree(root)
    const out: RoleEntry<E>[] = []
    const visit = (el: E, label: QueryElement | undefined) => {
        if (isHidden(el)) return
        const role = roleOf(el)
        if (role !== undefined) {
            out.push({ el, role, name: nameOf({ el, role, label, index }) })
        }
        const inner = tagOf(el) === 'label' ? el : label
        for (const child of children(el)) visit(child, inner)
    }
    visit(root, undefined)
    return out
}

/**
 * The one element with this role and accessible name.
 *
 * @throws when no element matches, or more than one does; the message
 *   names the role and the name.
 *
 * @example
 * getByRoleIn({ root, children, role: 'button', name: 'Add one' })
 */
export function getByRoleIn<E extends QueryElement>({
    root,
    children,
    role,
    name,
}: {
    root: E
    children: (el: E) => readonly E[]
    role: string
    name: string
}): E {
    const withRole = roleEntries({ root, children }).filter(
        (entry) => entry.role === role
    )
    const wanted = clean(name)
    const matches = withRole.filter((entry) => entry.name === wanted)
    const [only, ...rest] = matches
    if (only !== undefined && rest.length === 0) return only.el
    const asked = `role "${role}" and name "${name}"`
    if (only === undefined) {
        const seen = withRole.map((entry) => JSON.stringify(entry.name))
        const known = seen.length === 0 ? 'none' : seen.join(', ')
        throw new Error(
            `No element has ${asked}. Names with role "${role}": ${known}.`
        )
    }
    throw new Error(
        `${matches.length} elements have ${asked}; give each one its own accessible name.`
    )
}
