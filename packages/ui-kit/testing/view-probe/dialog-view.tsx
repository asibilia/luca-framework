/**
 * A small view for the Dialog view probe: an opener button, a button outside
 * the dialog that stands for the model closing it, and a kit `Dialog` with
 * two focusable parts. The open flag lives in a local signal (the probe's
 * fixed state can't change); the close Message is only recorded.
 */
import { createSignal } from 'solid-js'

import { Dialog } from '../../src/ui/components/feedback.tsx'

export type DialogMsg = { readonly _tag: 'CloseRequested' }

export function DialogView(props: {
    readonly state: Record<string, never>
    readonly send: (msg: DialogMsg) => void
}) {
    const [open, setOpen] = createSignal(false)
    return (
        <div>
            <button type="button" onClick={() => setOpen(true)}>
                Open settings
            </button>
            <button type="button" onClick={() => setOpen(false)}>
                Model close
            </button>
            <Dialog
                open={open()}
                title="Settings"
                onClose={() => props.send({ _tag: 'CloseRequested' })}
            >
                <input type="text" aria-label="First field" />
                <button type="button">Last action</button>
            </Dialog>
        </div>
    )
}
