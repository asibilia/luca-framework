/** @jsxImportSource @solidjs/web */

import { isServer } from '@solidjs/web'
/**
 * The kit's collab editor (`@alecsibilia/ui-kit/elements/editor`): a Yjs doc of
 * a live room, bound to the CodeMirror surface, inside an island. Client only:
 * an app renders it from a client-only island module (`*-island.lazy.tsx`,
 * loaded by a nested `<Island load>` whose `fallback` is the doc's
 * persisted text from a `<Query>`, so JS-off readers and first paint see
 * the saved text).
 *
 * ```tsx
 * // src/islands/plan-notes-editor-island.lazy.tsx
 * export default function PlanNotesEditor(props: IslandComponentProps<{ doc: DocRef }, PlanNotesMsg>) {
 *   return <CollabText doc={props.doc} send={props.send} label="Plan notes" placeholder="..." readOnlyPlaceholder="..." />;
 * }
 * ```
 *
 * What it does:
 * - owns the `Y.Doc` and its awareness (an external store: the document
 *   never enters a model). The host model gets only
 *   `{ _tag: "CollabStatusChanged", status }` Messages
 *   (`Connecting | Synced | ReadOnly | Offline`);
 * - opens the doc socket with the kit's provider (`doc-provider.ts`: no
 *   idle traffic, awareness cleared when hidden, socket closed after 30 s
 *   hidden, renewals stop after 30 s idle);
 * - reads access from the room's `welcome` frame on the page's shared room
 *   socket (the same one `presence(...)` and `<LiveCursors>` use): the
 *   editor is read-only for Readers, and becomes so the moment the room
 *   refuses a write. When the room socket comes back as someone else
 *   (sign-in / sign-out in any tab, a 4403), the doc socket reconnects too;
 * - names this viewer's caret from the room's presence list (name, hue).
 *
 * Refetching the persisted copy after a `saved` frame is the host model's
 * job (`roomSaved(...)` subscription + `Refetch`): the part never touches
 * queries.
 */
import {
    createSignal,
    onCleanup,
    onSettled,
    untrack,
    type Element as SolidElement,
} from 'solid-js'
import { Awareness } from 'y-protocols/awareness'
import * as Y from 'yjs'

import { CollabTextSurface } from './collab-text-surface.tsx'
import {
    createDocProvider,
    type DocConnection,
    type DocProvider,
} from './doc-provider.ts'

import {
    collabStatusOf,
    type CollabStatus,
    type CollabStatusChanged,
} from '../../live/collab-status.ts'
import type { DocRef, RoomAccess } from '../../live/protocol.ts'
import type { WelcomeFrame } from '../../runtime/room-hub.ts'
import { useKitScope } from '../../view/app-scope.ts'

export {
    collabStatusOf,
    type CollabStatus,
    type CollabStatusChanged,
} from '../../live/collab-status.ts'

export interface CollabTextProps {
    /** A declared doc of a declared room (`docRef({ decl: LIVE_ROOMS, room, doc: "notes" })`). */
    readonly doc: DocRef
    /** The host model's `send` (the island's `props.send`). */
    readonly send: (msg: CollabStatusChanged) => void
    /** Accessible name of the editor. */
    readonly label: string
    readonly placeholder: string
    readonly readOnlyPlaceholder: string
    readonly testId?: string
}

export function CollabText(props: CollabTextProps): SolidElement {
    const scope = useKitScope()
    const ydoc = new Y.Doc()
    const awareness = new Awareness(ydoc)
    // One doc per part for its life (props are island JSON, captured once).
    const text = ydoc.getText(untrack(() => props.doc.doc))
    const [editable, setEditable] = createSignal(false)

    let connection: DocConnection = 'Connecting'
    let welcomed = false
    let access: RoomAccess = 'Reader'
    let refused = false
    let reported: CollabStatus | undefined
    const report = () => {
        const status = collabStatusOf({ connection, welcomed, access, refused })
        if (status === reported) return
        reported = status
        props.send({ _tag: 'CollabStatusChanged', status })
    }

    onSettled(() => {
        if (isServer || !scope) return
        const handle = scope.rooms().acquire(props.doc.room.path)
        let identity: string | undefined
        // Assigned once below; the handlers above it read it first.
        // oxlint-disable-next-line prefer-const
        let provider: DocProvider | undefined

        const announce = () => {
            if (!provider) return
            if (access !== 'Editor' || refused) {
                provider.setLocalState(null)
                return
            }
            const welcome = handle.welcome()
            const me = handle
                .presence()
                ?.peers.find((peer) => peer.id === welcome?.self)
            if (!me) return
            provider.setLocalState({
                user: {
                    name: me.name,
                    color: `hsl(${me.hue} 80% 55%)`,
                    colorLight: `hsl(${me.hue} 80% 55% / 0.25)`,
                },
            })
        }

        const onWelcome = (welcome: WelcomeFrame) => {
            const next = `${welcome.self}|${welcome.access}`
            const someoneElse = identity !== undefined && identity !== next
            identity = next
            welcomed = true
            access = welcome.access
            refused = false
            setEditable(access === 'Editor')
            // A new identity at the room (viewer changed, 4403): the doc socket must re-identify too.
            if (someoneElse) provider?.reconnect()
            announce()
            report()
        }

        provider = createDocProvider({
            path: props.doc.path,
            doc: ydoc,
            awareness,
            canWrite: () => access === 'Editor' && !refused,
            onConnection: (next) => {
                connection = next
                report()
            },
            onDenied: () => {
                refused = true
                setEditable(false)
                announce()
                report()
            },
        })

        const welcome = handle.welcome()
        if (welcome) onWelcome(welcome)
        handle.onFrame((frame) => {
            if (frame.t === 'welcome') onWelcome(frame)
            else if (frame.t === 'presence') announce()
        })
        return () => {
            provider?.destroy()
            handle.release()
        }
    })

    onCleanup(() => {
        awareness.destroy()
        ydoc.destroy()
    })

    return (
        <CollabTextSurface
            text={text}
            awareness={awareness}
            editable={editable()}
            label={props.label}
            placeholder={props.placeholder}
            readOnlyPlaceholder={props.readOnlyPlaceholder}
            testId={props.testId}
        />
    )
}
