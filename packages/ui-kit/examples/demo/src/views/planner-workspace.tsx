import {
    Badge,
    Button,
    Card,
    Dialog,
    Divider,
    Grid,
    Stack,
    StatTile,
    Text,
    Toast,
} from '@alecsibilia/ui-kit/ui'
import {
    AgentActions,
    createModel,
    For,
    Match,
    usePageModel,
    type QueryMeta,
} from '@alecsibilia/ui-kit/view'

import { BlockedPanel } from './planner-blocked-panel.tsx'

import {
    GEAR_SLOT_LABELS,
    GEAR_SLOTS,
    type GearSlot,
} from '../lib/gear-catalog.ts'
import {
    isHelpOpen,
    Modal,
    updateHelpModal,
    type HelpModalMsg,
} from '../models/planner-help-modal.model.ts'
import {
    equipButtonVariant,
    isSaveDisabled,
    lastSavedHint,
    planBase,
    plannerAgent,
    isSlotEmpty,
    plannerPulseKey,
    planSyncBadge,
    saveStateBadge,
    shownDps,
    shownVersion,
    slotBadge,
    slotItems,
    type PlanMessage,
    type PlanModel,
} from '../models/planner.model.ts'
import { plannerPage } from '../page-models/planner.page-model.ts'
import type { GearPlan } from '../schemas/planner.schema.ts'

interface PlanViewProps {
    /** Drafts and UI state. */
    readonly plan: PlanModel
    /** The plan query's value (server truth; a live view). */
    readonly server: GearPlan
    readonly send: (msg: PlanMessage) => void
}

function SlotCard(props: PlanViewProps & { readonly slot: GearSlot }) {
    return (
        <Card
            title={GEAR_SLOT_LABELS[props.slot]}
            badge={
                <Badge
                    tone={slotBadge(props.plan, props.server, props.slot).tone}
                >
                    {slotBadge(props.plan, props.server, props.slot).label}
                </Badge>
            }
        >
            <Stack direction="row" gap="xs" align="center">
                <For each={slotItems(props.slot)} keyed={(item) => item.id}>
                    {(item) => (
                        <Button
                            size="sm"
                            testId={`equip-${props.slot}-${item().id}`}
                            variant={equipButtonVariant(
                                props.plan,
                                props.server,
                                props.slot,
                                item().id
                            )}
                            onClick={() =>
                                props.send({
                                    _tag: 'SlotEquipped',
                                    slot: props.slot,
                                    itemId: item().id,
                                    base: planBase(props.server),
                                })
                            }
                        >
                            {`Equip ${item().name} (+${item().dps})`}
                        </Button>
                    )}
                </For>
                <Button
                    size="sm"
                    variant="ghost"
                    testId={`remove-${props.slot}`}
                    disabled={isSlotEmpty(props.plan, props.server, props.slot)}
                    onClick={() =>
                        props.send({
                            _tag: 'SlotRemoved',
                            slot: props.slot,
                            base: planBase(props.server),
                        })
                    }
                >
                    Remove
                </Button>
            </Stack>
        </Card>
    )
}

function PlannerEditorCard(
    props: PlanViewProps & {
        readonly sendHelp: (msg: HelpModalMsg) => void
        readonly meta: QueryMeta
    }
) {
    return (
        <Card
            tone="accent"
            pulseKey={plannerPulseKey(props.plan, props.server)}
            title={`Gear Loadout Planner · ${props.server.character_name}`}
            testId="planner-card"
            badge={
                <Stack direction="row" gap="xs" align="center">
                    <Badge tone="info">{`Read in ${props.server.latency_ms}ms`}</Badge>
                    <Badge tone={saveStateBadge(props.plan.saveState).tone}>
                        {saveStateBadge(props.plan.saveState).label}
                    </Badge>
                    <Badge tone={planSyncBadge(props.meta).tone}>
                        {planSyncBadge(props.meta).label}
                    </Badge>
                </Stack>
            }
        >
            {/* Agent actions (flag): only while the editor is shown (not when Blocked). */}
            <AgentActions
                panel="planner"
                actions={plannerAgent}
                context={props.server}
                send={props.send}
            />
            <Grid columns={3}>
                <StatTile
                    label="Projected DPS"
                    value={shownDps(props.plan, props.server)}
                    hint="Updates live on slot edit"
                />
                <StatTile
                    label="Server Revision"
                    value={shownVersion(props.plan, props.server)}
                    hint={lastSavedHint(props.plan, props.server)}
                />
                <StatTile
                    label="State Machine"
                    value={props.plan.saveState._tag}
                    hint="Zero booleans · pure reducer"
                />
            </Grid>

            <Match on={props.plan.toast}>
                {{
                    Hidden: () => null,
                    Saved: (t) => (
                        <Toast
                            tone="success"
                            message={t.message}
                            onDismiss={() =>
                                props.send({ _tag: 'ToastDismissed' })
                            }
                        />
                    ),
                    Notice: (t) => (
                        <Toast
                            tone="warning"
                            message={t.message}
                            onDismiss={() =>
                                props.send({ _tag: 'ToastDismissed' })
                            }
                        />
                    ),
                    Error: (t) => (
                        <Toast
                            tone="danger"
                            message={t.message}
                            onDismiss={() =>
                                props.send({ _tag: 'ToastDismissed' })
                            }
                        />
                    ),
                }}
            </Match>

            <Stack gap="sm">
                <For each={GEAR_SLOTS} keyed={(slot) => slot}>
                    {(slot) => (
                        <SlotCard
                            plan={props.plan}
                            server={props.server}
                            send={props.send}
                            slot={slot()}
                        />
                    )}
                </For>
            </Stack>

            <Divider />

            <Stack direction="row" justify="between" align="center" gap="sm">
                <Text variant="subtle">
                    Edits schedule a 1.5s DebounceAutosave command; saving runs
                    the saveDraft mutation (Effect 4.2 PlanRepo over D1), then
                    the plan query refetches.
                </Text>
                <Stack direction="row" gap="xs">
                    <Button
                        variant="ghost"
                        testId="planner-help-btn"
                        onClick={() => props.sendHelp({ _tag: 'Opened' })}
                    >
                        How It Works
                    </Button>
                    <Button
                        variant="primary"
                        testId="planner-save-btn"
                        disabled={isSaveDisabled(props.plan)}
                        onClick={() => props.send({ _tag: 'SaveRequested' })}
                    >
                        Save Now
                    </Button>
                </Stack>
            </Stack>
        </Card>
    )
}

/**
 * The planner card. Server data (the plan) comes only from the `<Query>`
 * value (`props.plan`, a live view that refetches update in place); the
 * page's planner model (`plannerPage`, shared with the trace island) holds
 * drafts and UI state and lays edits over it through selectors. The help
 * dialog is island-local state.
 */
export function PlannerWorkspace(props: {
    /** The plan query's value (server truth). */
    readonly plan: GearPlan
    /** The plan query's meta: pending while the kit refetches it after a save. */
    readonly meta: QueryMeta
}) {
    const [plan, send] = usePageModel(plannerPage)
    const [helpModal, sendHelp] = createModel({
        init: Modal.Closed as Modal,
        update: updateHelpModal,
    })

    return (
        <Stack gap="md">
            <Match on={plan().availability}>
                {{
                    Available: () => (
                        <PlannerEditorCard
                            plan={plan()}
                            server={props.plan}
                            send={send}
                            sendHelp={sendHelp}
                            meta={props.meta}
                        />
                    ),
                    Blocked: (blocked) => <BlockedPanel blocked={blocked} />,
                }}
            </Match>

            <Dialog
                open={isHelpOpen(helpModal())}
                title="Foldkit State Machine + Effect 4.2 Architecture"
                onClose={() => sendHelp({ _tag: 'Closed' })}
            >
                <Text variant="muted">
                    This planner uses zero booleans and zero raw signals/effects
                    in page code. SaveState models Clean, Dirty, SavingCurrent,
                    SavingStale and Rebasing, so edits made mid-flight
                    automatically reschedule autosave without racing, and a lost
                    race keeps your edits on top of the newer server version.
                </Text>
                <Text variant="muted">
                    The PersistDraft command calls a Solid 2.0 &quot;use
                    server&quot; function that validates the payload with Effect
                    4.2 Schema and returns a plain JSON Result&lt;GearPlan,
                    SaveDraftError&gt; — keeping Effect 100% out of the browser
                    bundle.
                </Text>
                <Stack direction="row" justify="end">
                    <Button
                        variant="primary"
                        onClick={() => sendHelp({ _tag: 'Closed' })}
                    >
                        Got it
                    </Button>
                </Stack>
            </Dialog>
        </Stack>
    )
}
