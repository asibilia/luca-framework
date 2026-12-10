/** @jsxImportSource @solidjs/web */

import { createSignal, For, Show, type Element as SolidElement } from 'solid-js'

import { Button } from './buttons.tsx'
import type { Tone } from './layout.tsx'

import { byId } from '../list-keys.ts'

export function Heading(props: {
    readonly level?: 1 | 2 | 3
    /**
     * Names this heading for the `focus({ id })` Command (it then also
     * takes `tabindex="-1"`, so a script can focus it).
     */
    readonly focusId?: string
    readonly children: SolidElement
}): SolidElement {
    const tabIndex = () => (props.focusId === undefined ? undefined : -1)
    return (
        <Show
            when={props.level === 1}
            fallback={
                <Show
                    when={props.level === 2}
                    fallback={
                        <h3
                            class="ui-heading ui-heading--3"
                            data-focus-id={props.focusId}
                            tabindex={tabIndex()}
                        >
                            {props.children}
                        </h3>
                    }
                >
                    <h2
                        class="ui-heading ui-heading--2"
                        data-focus-id={props.focusId}
                        tabindex={tabIndex()}
                    >
                        {props.children}
                    </h2>
                </Show>
            }
        >
            <h1
                class="ui-heading ui-heading--1"
                data-focus-id={props.focusId}
                tabindex={tabIndex()}
            >
                {props.children}
            </h1>
        </Show>
    )
}

/**
 * A paragraph. `variant` is its look: `muted`, `subtle`, `mono`, `strong`,
 * or a status colour (`danger`, `warning`, `success`). `size` is a step of
 * the type scale (`xs`, `sm`, `md` the body size, `lg`), each read from its
 * `--ui-text-size-*` and `--ui-text-*-weight` tokens.
 *
 * @example
 * ```tsx
 * <Text size="sm" variant="danger">This code has expired.</Text>
 * ```
 */
export function Text(props: {
    readonly variant?:
        | 'body'
        | 'muted'
        | 'subtle'
        | 'mono'
        | 'strong'
        | 'danger'
        | 'warning'
        | 'success'
    /** A step of the type scale; `md` (the default) is the body size. */
    readonly size?: 'xs' | 'sm' | 'md' | 'lg'
    readonly testId?: string
    readonly children: SolidElement
}): SolidElement {
    return (
        <p
            data-testid={props.testId}
            class={[
                'ui-text',
                {
                    'ui-text--muted': props.variant === 'muted',
                    'ui-text--subtle': props.variant === 'subtle',
                    'ui-text--mono': props.variant === 'mono',
                    'ui-text--strong': props.variant === 'strong',
                    'ui-text--danger': props.variant === 'danger',
                    'ui-text--warning': props.variant === 'warning',
                    'ui-text--success': props.variant === 'success',
                    'ui-text--xs': props.size === 'xs',
                    'ui-text--sm': props.size === 'sm',
                    'ui-text--lg': props.size === 'lg',
                },
            ]}
        >
            {props.children}
        </p>
    )
}

/**
 * Inline emphasis (`<strong>`) inside `Text`, `ListItem` or other inline
 * content. Reads `--ui-text-strong-weight`.
 */
export function Strong(props: {
    readonly testId?: string
    readonly children: SolidElement
}): SolidElement {
    return (
        <strong class="ui-strong" data-testid={props.testId}>
            {props.children}
        </strong>
    )
}

/** A `Badge`'s tones: the shared `Tone`s plus `strong`, a solid pill. */
export type BadgeTone = Tone | 'strong'

/** A `Badge`'s emphasis: `soft` (the default tinted pill) or `solid` (filled in the tone's colour). */
export type BadgeVariant = 'soft' | 'solid'

export function Badge(props: {
    readonly tone?: BadgeTone
    readonly variant?: BadgeVariant
    readonly testId?: string
    readonly children: SolidElement
}): SolidElement {
    return (
        <span
            data-testid={props.testId}
            class={[
                'ui-badge',
                {
                    'ui-badge--neutral':
                        !props.tone || props.tone === 'neutral',
                    'ui-badge--info': props.tone === 'info',
                    'ui-badge--success': props.tone === 'success',
                    'ui-badge--warning': props.tone === 'warning',
                    'ui-badge--danger': props.tone === 'danger',
                    'ui-badge--violet': props.tone === 'violet',
                    'ui-badge--strong': props.tone === 'strong',
                    'ui-badge--solid': props.variant === 'solid',
                },
            ]}
        >
            {props.children}
        </span>
    )
}

export interface CodeLogEntry {
    readonly id: number
    readonly time: string
    readonly message: string
    readonly commands: readonly string[]
}

export function CodeLog(props: {
    readonly entries: readonly CodeLogEntry[]
    readonly emptyLabel?: string
}): SolidElement {
    return (
        <div class="ui-codelog" data-testid="message-command-log">
            <For
                each={props.entries}
                keyed={byId}
                fallback={
                    <span class="ui-codelog-time">
                        {props.emptyLabel ?? 'No messages dispatched yet.'}
                    </span>
                }
            >
                {(entry) => (
                    <div class="ui-codelog-row">
                        <span class="ui-codelog-time">
                            #{entry().id} · {entry().time}
                        </span>
                        <span class="ui-codelog-msg">
                            MSG: {entry().message}
                        </span>
                        <Show when={entry().commands.length > 0}>
                            <span class="ui-codelog-cmd">
                                CMD: {entry().commands.join(' | ')}
                            </span>
                        </Show>
                    </div>
                )}
            </For>
        </div>
    )
}

const CODE_FEEDBACK_RE = /\/\/\s*FEEDBACK:|\{\/\*\s*FEEDBACK:/
const TOKEN_RE =
    /(\/\/.*$|"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|`(?:[^`\\]|\\.)*`|\b(?:import|export|from|function|const|let|return|type|interface|class|extends|readonly|async|await|yield|switch|case|default|if|else|for|of|new|as|in|typeof)\b|\b\d+(?:\.\d+)?\b|<\/?[A-Z][A-Za-z0-9]*)/g

interface CodeToken {
    /** Position in the line (rows are keyed by position: same slot, new text). */
    readonly id: number
    readonly kind: 'plain' | 'kw' | 'str' | 'num' | 'cmt' | 'tag'
    readonly text: string
}

interface CodeLine {
    /** Position in the file. */
    readonly id: number
    readonly text: string
    readonly feedback: boolean
    readonly tokens: readonly CodeToken[]
}

function tokenizeCodeLine(line: string): readonly CodeToken[] {
    const tokens: Omit<CodeToken, 'id'>[] = []
    let cursor = 0
    // `matchAll` iterates a copy of the regex, so the shared `g` regex's
    // `lastIndex` is never read or written here.
    for (const match of line.matchAll(TOKEN_RE)) {
        const idx = match.index ?? 0
        if (idx > cursor) {
            tokens.push({ kind: 'plain', text: line.slice(cursor, idx) })
        }
        const text = match[0]
        let kind: CodeToken['kind'] = 'kw'
        if (text.startsWith('//')) kind = 'cmt'
        else if (
            text.startsWith('"') ||
            text.startsWith("'") ||
            text.startsWith('`')
        )
            kind = 'str'
        else if (text.startsWith('<')) kind = 'tag'
        else if (/^\d/.test(text)) kind = 'num'
        tokens.push({ kind, text })
        cursor = idx + text.length
    }
    if (cursor < line.length) {
        tokens.push({ kind: 'plain', text: line.slice(cursor) })
    }
    return tokens.map((token, id) => ({ ...token, id }))
}

function codeLines(code: string): readonly CodeLine[] {
    return code.split('\n').map((text, id) => ({
        id,
        text,
        feedback: CODE_FEEDBACK_RE.test(text),
        tokens: tokenizeCodeLine(text),
    }))
}

export function CodeBlock(props: {
    readonly filename: string
    readonly badge?: string
    readonly code: string
    readonly startLine?: number
    readonly testId?: string
}): SolidElement {
    const [copied, setCopied] = createSignal(false)

    const lines = () => codeLines(props.code)
    const baseLine = () => props.startLine ?? 1

    const copyCode = () => {
        if (typeof navigator !== 'undefined' && navigator.clipboard) {
            void navigator.clipboard.writeText(props.code).then(() => {
                setCopied(true)
                setTimeout(() => setCopied(false), 1600)
            })
        }
    }

    return (
        <div class="ui-codeblock" data-testid={props.testId}>
            <div class="ui-codeblock-head">
                <span class="ui-codeblock-file">{props.filename}</span>
                <div class="ui-codeblock-actions">
                    <Show when={props.badge}>
                        {(b) => <Badge tone="neutral">{b()}</Badge>}
                    </Show>
                    <Button size="sm" variant="ghost" onClick={copyCode}>
                        {copied() ? 'Copied' : 'Copy'}
                    </Button>
                </div>
            </div>
            <pre class="ui-codeblock-pre">
                <code>
                    <For each={lines()} keyed={byId}>
                        {(line) => (
                            <div
                                class={[
                                    'ui-codeblock-line',
                                    {
                                        'ui-codeblock-line--feedback':
                                            line().feedback,
                                    },
                                ]}
                            >
                                <span class="ui-codeblock-ln">
                                    {baseLine() + line().id}
                                </span>
                                <span>
                                    <Show
                                        when={!line().feedback}
                                        fallback={line().text}
                                    >
                                        <For each={line().tokens} keyed={byId}>
                                            {(tok) => (
                                                <span
                                                    class={{
                                                        'ui-tok-kw':
                                                            tok().kind === 'kw',
                                                        'ui-tok-str':
                                                            tok().kind ===
                                                            'str',
                                                        'ui-tok-num':
                                                            tok().kind ===
                                                            'num',
                                                        'ui-tok-cmt':
                                                            tok().kind ===
                                                            'cmt',
                                                        'ui-tok-tag':
                                                            tok().kind ===
                                                            'tag',
                                                    }}
                                                >
                                                    {tok().text}
                                                </span>
                                            )}
                                        </For>
                                    </Show>
                                </span>
                            </div>
                        )}
                    </For>
                </code>
            </pre>
        </div>
    )
}
