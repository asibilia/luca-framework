import { Badge, Button, DataTable, Section, Text } from '@alecsibilia/ui-kit/ui'

import {
    type ArchitectureContent,
    type ArchitectureModel,
    type ArchitectureMsg,
    type ControlMapRow,
} from '../models/architecture.model.ts'

export interface WorkbenchProps {
    readonly content: ArchitectureContent
    readonly state: ArchitectureModel
    readonly send: (msg: ArchitectureMsg) => void
}

/** Step 0: "What Controls What" table with an Inspect button per row. */
export function ArchitectureOverview(props: WorkbenchProps) {
    return (
        <Section
            title="Step 0 · What Controls What on the / Live Demo"
            description={`Click Inspect on any row to jump directly to its full-width editable source file, or click Next to walk through all ${props.content.steps.length} steps in order.`}
        >
            <DataTable<ControlMapRow>
                rows={props.content.controlMap}
                rowKey={(row) => row.id}
                columns={[
                    {
                        key: 'section',
                        label: 'Demo Panel on /',
                        render: (row) => (
                            <Text variant="strong">{row.demoSection}</Text>
                        ),
                    },
                    {
                        key: 'mode',
                        label: 'Rendering Mode',
                        render: (row) => (
                            <Badge tone="info">{row.renderingMode}</Badge>
                        ),
                    },
                    {
                        key: 'primitives',
                        label: 'Controlling Primitives',
                        render: (row) => (
                            <Text variant="mono">{row.primitives}</Text>
                        ),
                    },
                    {
                        key: 'files',
                        label: 'Source Files',
                        render: (row) => (
                            <Text variant="subtle">{row.sourceFiles}</Text>
                        ),
                    },
                    {
                        key: 'action',
                        label: 'Inspect',
                        render: (row) => (
                            <Button
                                size="sm"
                                variant="primary"
                                testId={`inspect-${row.id}`}
                                onClick={() =>
                                    props.send({
                                        _tag: 'JumpedToSnippet',
                                        snippetId: row.targetSnippetId,
                                        snippets: props.content.snippets,
                                    })
                                }
                            >
                                Inspect →
                            </Button>
                        ),
                    },
                ]}
            />
        </Section>
    )
}
