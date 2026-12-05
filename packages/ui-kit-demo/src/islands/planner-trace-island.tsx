import {
    Badge,
    Button,
    Card,
    CodeLog,
    Stack,
    Text,
} from '@alecsibilia/ui-kit/ui'
import { Match, usePageModel } from '@alecsibilia/ui-kit/view'

import {
    isTraceEmpty,
    traceCountLabel,
    tracePanelView,
    traceToggleLabel,
} from '../models/planner-trace.model.ts'
import { saveStateBadge } from '../models/planner.model.ts'
import { plannerPage, tracePage } from '../page-models/planner.page-model.ts'

/**
 * Island: the Message & Command trace. A separate island from the planner,
 * sharing two page models with it: the trace (the planner records every
 * Message into it) and the planner itself (its save state, shown here as
 * it changes). Proves cross-island state with no props and no bus.
 */
export default function TraceIsland() {
    const [trace, sendTrace] = usePageModel(tracePage)
    const [plan] = usePageModel(plannerPage)
    return (
        <Card
            title="Message & Command Trace"
            testId="trace-card"
            badge={
                <Stack direction="row" gap="xs" align="center">
                    <Badge
                        tone={saveStateBadge(plan().saveState).tone}
                        testId="trace-save-state"
                    >
                        {saveStateBadge(plan().saveState).label}
                    </Badge>
                    <Badge tone="violet">{traceCountLabel(trace())}</Badge>
                    <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => sendTrace({ _tag: 'PanelToggled' })}
                    >
                        {traceToggleLabel(trace())}
                    </Button>
                    <Button
                        size="sm"
                        variant="ghost"
                        disabled={isTraceEmpty(trace())}
                        onClick={() => sendTrace({ _tag: 'Cleared' })}
                    >
                        Clear
                    </Button>
                </Stack>
            }
        >
            <Text variant="muted">
                Every UI interaction dispatches a pure Message to updatePlan(),
                which returns typed Commands: the kit runs the saveDraft
                mutation (as a plain promise, so Saving... shows at once) and
                the timers. This card is its own island: it reads the page's
                planner and trace models (usePageModel), shared with the planner
                island. Character query failures elsewhere on the page arrive
                here too, as CharacterUnavailable / CharacterAvailable (Way 2
                listen).
            </Text>
            <Match on={tracePanelView(trace())}>
                {{
                    Expanded: () => (
                        <CodeLog
                            entries={trace().entries}
                            emptyLabel="Click any Equip/Remove button to watch Messages and Commands fire in real time."
                        />
                    ),
                    Collapsed: () => null,
                }}
            </Match>
        </Card>
    )
}
