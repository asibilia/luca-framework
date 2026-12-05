import {
    Badge,
    Button,
    Card,
    DataTable,
    Divider,
    FeedbackList,
    Grid,
    Notice,
    Stack,
    StatTile,
    Text,
    TextArea,
} from '@alecsibilia/ui-kit/ui'
import { Match } from '@alecsibilia/ui-kit/view'

import type { WorkbenchProps } from './architecture-overview.tsx'

import {
    collectFeedbackComments,
    collectModifiedSnippets,
    feedbackListItems,
    isSubmitting,
    submitButtonLabel,
    submitStatusBadge,
    type ModifiedSnippetRow,
} from '../models/architecture.model.ts'

/** Final step: every comment and edit, notes, and the submit button. */
export function ArchitectureReview(props: WorkbenchProps) {
    const allComments = () =>
        collectFeedbackComments(props.content.snippets, props.state.drafts)
    const modifiedSnippets = (): readonly ModifiedSnippetRow[] =>
        collectModifiedSnippets(props.content.snippets, props.state.drafts)
    const statusBadge = () => submitStatusBadge(props.state.submitState)

    return (
        <Card
            tone="accent"
            title="Review & Submit Architecture Feedback"
            testId="review-submit-card"
            badge={
                <Badge tone={statusBadge().tone}>{statusBadge().label}</Badge>
            }
        >
            <Grid columns={3}>
                <StatTile
                    label="// FEEDBACK: Comments"
                    value={allComments().length}
                    hint="Click any item below to jump back"
                />
                <StatTile
                    label="Modified Files"
                    value={modifiedSnippets().length}
                    hint="Persisted in localStorage v15"
                />
                <StatTile
                    label="Target Output"
                    value="feedback/latest.json"
                    hint="Effect 4.2 FeedbackStore"
                />
            </Grid>

            <Match on={props.state.submitState}>
                {{
                    Idle: () => null,
                    Submitting: () => null,
                    Failed: () => null,
                    Submitted: (submitted) => (
                        <Notice
                            tone="success"
                            title="Feedback Written to Disk"
                            description={`Saved ${submitted.receipt.latest_path} & ${submitted.receipt.archive_path} (${submitted.receipt.comment_count} comments, ${submitted.receipt.modified_count} edited snippets). Tell the agent you sent feedback!`}
                        />
                    ),
                }}
            </Match>

            <Divider />

            <Stack gap="xs">
                <Text variant="strong">
                    All Extracted // FEEDBACK: Comments (Click to Jump to
                    Snippet)
                </Text>
                <FeedbackList
                    items={feedbackListItems(allComments())}
                    onSelect={(item) =>
                        props.send({
                            _tag: 'JumpedToSnippet',
                            snippetId: item.snippetId,
                            snippets: props.content.snippets,
                        })
                    }
                    emptyLabel="No // FEEDBACK: comments yet — step through any file and click + // FEEDBACK: to annotate."
                />
            </Stack>

            <Divider />

            <Stack gap="xs">
                <Text variant="strong">Modified Snippets</Text>
                <DataTable<ModifiedSnippetRow>
                    rows={modifiedSnippets()}
                    rowKey={(row) => row.snippet_id}
                    emptyLabel="No edited snippets yet."
                    columns={[
                        {
                            key: 'file',
                            label: 'File',
                            render: (row) => (
                                <Text variant="mono">{row.filename}</Text>
                            ),
                        },
                        {
                            key: 'jump',
                            label: 'Action',
                            render: (row) => (
                                <Button
                                    size="sm"
                                    onClick={() =>
                                        props.send({
                                            _tag: 'JumpedToSnippet',
                                            snippetId: row.snippet_id,
                                            snippets: props.content.snippets,
                                        })
                                    }
                                >
                                    Jump to Snippet →
                                </Button>
                            ),
                        },
                    ]}
                />
            </Stack>

            <Divider />

            <TextArea
                label="General DX / Architecture / Style Notes"
                testId="feedback-notes-input"
                value={props.state.notes}
                rows={5}
                placeholder="Overall impressions, ergonomics, naming, boilerplate you want eliminated..."
                onInput={(notes) => props.send({ _tag: 'NotesChanged', notes })}
            />

            <Stack direction="row" justify="end" gap="sm">
                <Button
                    variant="primary"
                    testId="submit-feedback-btn"
                    disabled={isSubmitting(props.state)}
                    onClick={() =>
                        props.send({
                            _tag: 'SubmitRequested',
                            snippets: props.content.snippets,
                        })
                    }
                >
                    {submitButtonLabel(props.state)}
                </Button>
            </Stack>
        </Card>
    )
}
