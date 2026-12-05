import {
    Badge,
    Button,
    Card,
    CodeBlock,
    Grid,
    Header,
    Notice,
    Spinner,
    Stack,
    StepStrip,
    StickyBottomBar,
    Text,
    Toast,
} from '@alecsibilia/ui-kit/ui'
import { createModel, Island, Match, Query } from '@alecsibilia/ui-kit/view'

import { createArchitectureCommands } from '../commands/architecture.commands.ts'
import {
    collectFeedbackComments,
    collectModifiedSnippets,
    currentSnippetCode,
    initArchitecture,
    isFirstStep,
    isReviewStep,
    isSnippetModified,
    layerTone,
    nextStepButtonLabel,
    reviewCountTone,
    snippetFeedbackCount,
    stepAt,
    stepCardTitle,
    stepLabel,
    stepStripItems,
    submitStatusBadge,
    updateArchitecture,
    type ArchitectureContent,
} from '../models/architecture.model.ts'
import { architectureQueries } from '../queries/architecture.queries.ts'
import {
    ArchitectureOverview,
    type WorkbenchProps,
} from '../views/architecture-overview.tsx'
import { ArchitectureReview } from '../views/architecture-review.tsx'
/**
 * The active full-width editable snippet step. Stays mounted while the step
 * index changes (`<Match>` keeps the `Snippet` case): every binding reads
 * the current spec, and the CodeMirror surface rebuilds its editor when the
 * snippet id changes.
 */
function ArchitectureSnippetStep(
    props: WorkbenchProps & { readonly index: number }
) {
    const spec = () => stepAt(props.content.steps, props.index)
    const totalSnippets = () => props.content.steps.length

    return (
        <Stack gap="md">
            <Card
                tone="accent"
                title={stepCardTitle(
                    props.index,
                    totalSnippets(),
                    spec().title
                )}
                testId={`active-step-${spec().id}`}
                badge={
                    <Stack direction="row" gap="xs" align="center">
                        <Badge tone={layerTone(spec().layer)}>
                            {spec().layer}
                        </Badge>
                        <Badge tone="neutral">{spec().snippet.filename}</Badge>
                    </Stack>
                }
            >
                <Grid columns={2}>
                    <Notice
                        tone="info"
                        title="Controls on /"
                        description={spec().controlsOnDemo}
                    />
                    <Notice
                        tone="success"
                        title="Why It Is Structured This Way"
                        description={spec().why}
                    />
                </Grid>

                <Stack
                    direction="row"
                    justify="between"
                    align="center"
                    gap="sm"
                >
                    <Text variant="subtle">
                        Full-height editor (zero nested vertical scrollbars) —
                        click + // FEEDBACK: to annotate any line.
                    </Text>
                    <Stack direction="row" gap="xs">
                        <Button
                            size="sm"
                            testId="top-prev-btn"
                            onClick={() =>
                                props.send({
                                    _tag: 'PrevStep',
                                    totalSnippets: totalSnippets(),
                                })
                            }
                        >
                            ← Previous
                        </Button>
                        <Button
                            size="sm"
                            variant="primary"
                            testId="top-next-btn"
                            onClick={() =>
                                props.send({
                                    _tag: 'NextStep',
                                    totalSnippets: totalSnippets(),
                                })
                            }
                        >
                            {nextStepButtonLabel(props.index, totalSnippets())}
                        </Button>
                    </Stack>
                </Stack>
            </Card>

            <Island
                wake="load"
                load={() =>
                    import('./architecture-code-editor-island.lazy.tsx')
                }
                props={{
                    snippetId: spec().snippet.id,
                    filename: spec().snippet.filename,
                    startLine: spec().snippet.startLine,
                    originalCode: spec().snippet.code,
                    value: currentSnippetCode(
                        props.state.drafts,
                        spec().snippet
                    ),
                    modified: isSnippetModified(
                        props.state.drafts,
                        spec().snippet
                    ),
                    feedbackCount: snippetFeedbackCount(
                        props.state.drafts,
                        spec().snippet
                    ),
                }}
                send={props.send}
                fallback={
                    <CodeBlock
                        filename={spec().snippet.filename}
                        badge="Server HTML · Loading CodeMirror..."
                        code={spec().snippet.code}
                        startLine={spec().snippet.startLine}
                        testId={`fallback-${spec().snippet.id}`}
                    />
                }
            />
        </Stack>
    )
}

/** The stepped review workbench, once the snippet content has loaded. */
function ArchitectureWorkbench(props: {
    readonly content: ArchitectureContent
}) {
    const [state, send] = createModel({
        // init Command: read local drafts once in the browser, after hydration.
        init: initArchitecture,
        update: updateArchitecture,
        commands: createArchitectureCommands(),
    })

    const totalSnippets = () => props.content.steps.length
    const commentCount = () =>
        collectFeedbackComments(props.content.snippets, state().drafts).length
    const modifiedCount = () =>
        collectModifiedSnippets(props.content.snippets, state().drafts).length
    const statusBadge = () => submitStatusBadge(state().submitState)

    return (
        <Stack gap="md">
            <Header
                title="Architecture & Live Code Review Workbench"
                subtitle="Step through one full-width real source file at a time with zero nested scrollbars. Insert // FEEDBACK: comments anywhere, then review and submit to feedback/latest.json."
                badges={
                    <Stack direction="row" gap="xs">
                        <Badge tone="info">{`${totalSnippets()} Single-File Steps`}</Badge>
                        <Badge tone="violet">
                            CodeMirror 6 via &lt;Island&gt;
                        </Badge>
                        <Badge tone="success">
                            Zero solid-js Imports in App
                        </Badge>
                        <Badge tone={statusBadge().tone}>
                            {statusBadge().label}
                        </Badge>
                    </Stack>
                }
            />

            <Card title="Walkthrough Steps" testId="step-navigator-card">
                <StepStrip
                    items={stepStripItems(
                        state(),
                        props.content.steps,
                        commentCount()
                    )}
                    onSelect={(item) =>
                        send({
                            _tag: 'StepSelected',
                            step: item.step,
                            totalSnippets: totalSnippets(),
                        })
                    }
                />
            </Card>

            <Match on={state().toast}>
                {{
                    Hidden: () => null,
                    Saved: (t) => (
                        <Toast
                            tone="success"
                            message={t.message}
                            onDismiss={() => send({ _tag: 'ToastDismissed' })}
                        />
                    ),
                    Error: (t) => (
                        <Toast
                            tone="danger"
                            message={t.message}
                            onDismiss={() => send({ _tag: 'ToastDismissed' })}
                        />
                    ),
                }}
            </Match>

            <Match on={state().step}>
                {{
                    Overview: () => (
                        <ArchitectureOverview
                            content={props.content}
                            state={state()}
                            send={send}
                        />
                    ),
                    Snippet: (s) => (
                        <ArchitectureSnippetStep
                            content={props.content}
                            state={state()}
                            send={send}
                            index={s.index}
                        />
                    ),
                    Review: () => (
                        <ArchitectureReview
                            content={props.content}
                            state={state()}
                            send={send}
                        />
                    ),
                }}
            </Match>

            {/* Slim Sticky Bottom Bar across all steps */}
            <StickyBottomBar
                testId="step-bottom-bar"
                left={
                    <Button
                        size="sm"
                        testId="bottom-prev-btn"
                        disabled={isFirstStep(state())}
                        onClick={() =>
                            send({
                                _tag: 'PrevStep',
                                totalSnippets: totalSnippets(),
                            })
                        }
                    >
                        ← Prev
                    </Button>
                }
                center={
                    <Stack direction="row" gap="sm" align="center">
                        <Badge tone="info">
                            {stepLabel(state().step, totalSnippets())}
                        </Badge>
                        <Badge
                            tone={reviewCountTone(
                                commentCount(),
                                modifiedCount()
                            )}
                        >
                            {`${commentCount()} comments · ${modifiedCount()} edited`}
                        </Badge>
                    </Stack>
                }
                right={
                    <Stack direction="row" gap="xs" align="center">
                        <Button
                            size="sm"
                            testId="bottom-next-btn"
                            disabled={isReviewStep(state())}
                            onClick={() =>
                                send({
                                    _tag: 'NextStep',
                                    totalSnippets: totalSnippets(),
                                })
                            }
                        >
                            Next →
                        </Button>
                        <Button
                            size="sm"
                            variant="primary"
                            testId="bottom-review-btn"
                            disabled={isReviewStep(state())}
                            onClick={() =>
                                send({
                                    _tag: 'StepSelected',
                                    step: { _tag: 'Review' },
                                    totalSnippets: totalSnippets(),
                                })
                            }
                        >
                            Review & Submit
                        </Button>
                    </Stack>
                }
            />
        </Stack>
    )
}

/**
 * Island: the `/architecture` review workbench. The snippet content (real
 * `?raw` sources) is a lazy chunk behind `<Query>`: rendered at build time
 * (the page is prerendered) and adopted on hydration from the island's
 * payload; never in the client entry. CodeMirror is a nested client-only
 * island inside it.
 */
export default function ArchitectureIsland() {
    return (
        <Query
            query={architectureQueries.content}
            pending={
                <Card title="Architecture & Live Code Review Workbench">
                    <Spinner label="Loading source snippets..." />
                </Card>
            }
            ok={(content) => <ArchitectureWorkbench content={content} />}
        />
    )
}
