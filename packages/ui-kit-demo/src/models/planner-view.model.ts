import { matchTag } from '@alecsibilia/ui-kit/logic'
import type { Tone } from '@alecsibilia/ui-kit/ui'

import { formatClock } from './format.model.ts'
import {
    draftFor,
    type PlanBase,
    type PlanCommand,
    type PlanMessage,
    type PlanModel,
    type SaveState,
} from './planner.model.ts'

import {
    calculateLoadoutDps,
    ITEM_BY_ID,
    itemsForSlot,
    type GearItem,
    type GearSlot,
    type SlotLoadout,
} from '../lib/gear-catalog.ts'

/**
 * The planner's selectors: every decision its view needs (badges, the slots
 * and DPS shown, the save button), so the JSX only reads.
 */

// ---------------------------------------------------------------------------
// Selectors: every decision the planner view needs, so its JSX only reads.
// ---------------------------------------------------------------------------

export interface BadgeView {
    readonly label: string
    readonly tone: Tone
}

export function saveStateBadge(saveState: SaveState): BadgeView {
    return matchTag(saveState, {
        Clean: () => ({ label: 'Saved', tone: 'success' as const }),
        Dirty: () => ({
            label: 'Unsaved (autosave 1.5s)',
            tone: 'warning' as const,
        }),
        SavingCurrent: () => ({ label: 'Saving...', tone: 'info' as const }),
        SavingStale: () => ({
            label: 'Saving (newer edit queued)',
            tone: 'violet' as const,
        }),
        Rebasing: (s) => ({
            label: `Rebasing on v${s.actual_version}...`,
            tone: 'warning' as const,
        }),
    })
}

/** The server plan fields a Message carries (a plain copy of the `<Query>` value). */
export function planBase(plan: PlanBase): PlanBase {
    return {
        plan_id: plan.plan_id,
        version: plan.version,
        slots: { ...plan.slots },
        saved_at: plan.saved_at,
    }
}

/** Slots on screen: the draft for this plan, else the server's. */
export function shownSlots(model: PlanModel, plan: PlanBase): SlotLoadout {
    return draftFor(model, plan.plan_id)?.slots ?? plan.slots
}

/** DPS on screen: computed from the draft, else the server's. */
export function shownDps(
    model: PlanModel,
    plan: PlanBase & { readonly dps: number }
): number {
    const draft = draftFor(model, plan.plan_id)
    return draft ? calculateLoadoutDps(draft.slots) : plan.dps
}

/** Newest known revision: the server's, or the one this model just saved. */
export function shownVersion(model: PlanModel, plan: PlanBase): string {
    return `v${Math.max(plan.version, draftFor(model, plan.plan_id)?.version ?? 0)}`
}

export function lastSavedHint(model: PlanModel, plan: PlanBase): string {
    const draft = draftFor(model, plan.plan_id)
    const savedAt =
        draft && draft.version > plan.version ? draft.saved_at : plan.saved_at
    return `Last saved ${formatClock(savedAt)}`
}

export function slotBadge(
    model: PlanModel,
    plan: PlanBase,
    slot: GearSlot
): BadgeView {
    const id = shownSlots(model, plan)[slot]
    const item = id === null ? undefined : ITEM_BY_ID[id]
    if (!item) return { label: 'Empty Slot', tone: 'neutral' }
    return { label: `${item.name} (+${item.dps} DPS)`, tone: 'success' }
}

export function equipButtonVariant(
    model: PlanModel,
    plan: PlanBase,
    slot: GearSlot,
    itemId: string
): 'primary' | 'default' {
    return shownSlots(model, plan)[slot] === itemId ? 'primary' : 'default'
}

/** Equippable items for a slot (the slot card's buttons). */
export function slotItems(slot: GearSlot): readonly GearItem[] {
    return itemsForSlot(slot)
}

export function isSlotEmpty(
    model: PlanModel,
    plan: PlanBase,
    slot: GearSlot
): boolean {
    return shownSlots(model, plan)[slot] === null
}

export function canSaveNow(model: PlanModel): boolean {
    return model.saveState._tag === 'Dirty'
}

/** "Save Now" is disabled unless there are unsaved edits. */
export function isSaveDisabled(model: PlanModel): boolean {
    return !canSaveNow(model)
}

/** Whether the plan query is being refetched (after a save) or in sync. Reads the query's `meta`. */
export function planSyncBadge(meta: {
    readonly isPending: () => boolean
}): BadgeView {
    return meta.isPending()
        ? { label: 'Syncing from server...', tone: 'info' }
        : { label: 'In sync', tone: 'neutral' }
}

export function plannerPulseKey(
    model: PlanModel,
    plan: PlanBase & { readonly dps: number }
): string {
    return `${shownVersion(model, plan)}:${shownDps(model, plan)}:${model.saveState._tag}`
}

/** Short trace label for a Message (shown in the Message & Command trace). */
export function describePlanMessage(msg: PlanMessage): string {
    return matchTag(msg, {
        SlotEquipped: (m) => `SlotEquipped(${m.slot} -> ${m.itemId})`,
        SlotRemoved: (m) => `SlotRemoved(${m.slot})`,
        SaveRequested: (m) => m._tag,
        AutosaveTriggered: (m) => m._tag,
        SaveFinished: (m) =>
            m.result._tag === 'Ok'
                ? `SaveFinished(Ok v${m.result.value.version}, ${m.result.value.dps} DPS)`
                : `SaveFinished(Err ${m.result.error._tag})`,
        ToastDismissed: (m) => m._tag,
        CharacterUnavailable: (m) => `CharacterUnavailable(${m.reason})`,
        CharacterAvailable: (m) => m._tag,
        PlanRefetched: (m) => `PlanRefetched(v${m.plan.version})`,
    })
}

/** Short trace label for a Command. */
export function describePlanCommand(cmd: PlanCommand): string {
    return matchTag(cmd, {
        PersistDraft: (c) => `PersistDraft(v${c.version})`,
        DebounceAutosave: (c) => `DebounceAutosave(${c.delayMs}ms)`,
        CancelAutosave: (c) => c._tag,
        DebounceToastClear: (c) => `DebounceToastClear(${c.delayMs}ms)`,
        CancelToastClear: (c) => c._tag,
        Refetch: (c) => `Refetch(${c.queryId})`,
    })
}
