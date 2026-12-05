import {
    Badge,
    Button,
    Card,
    Grid,
    Spinner,
    Stack,
    StatTile,
    Text,
} from '@alecsibilia/ui-kit/ui'
import { Match, Query } from '@alecsibilia/ui-kit/view'

import type {
    CharacterSource,
    CharacterSourceMsg,
} from '../models/character-source.model.ts'
import { formatClock } from '../models/format.model.ts'
import { plannerQueries } from '../queries/planner.queries.ts'
import type { CharacterLoadError } from '../schemas/planner.schema.ts'

interface CharacterSourceProps {
    readonly source: CharacterSource
    readonly send: (msg: CharacterSourceMsg) => void
}

/** Break / Fix control: every action is a Message to the character-source model. */
export function CharacterSourceControl(props: CharacterSourceProps) {
    return (
        <Match on={props.source}>
            {{
                Linked: () => (
                    <Button
                        size="sm"
                        variant="danger"
                        testId="break-character-btn"
                        onClick={() => props.send({ _tag: 'BreakRequested' })}
                    >
                        Break character
                    </Button>
                ),
                Broken: (broken) => (
                    <Stack direction="row" gap="xs" align="center">
                        <Badge tone="danger">{`Reading ${broken.characterId}`}</Badge>
                        <Button
                            size="sm"
                            testId="break-again-btn"
                            onClick={() =>
                                props.send({ _tag: 'BreakRequested' })
                            }
                        >
                            Break again
                        </Button>
                        <Button
                            size="sm"
                            variant="primary"
                            testId="fix-character-btn"
                            onClick={() => props.send({ _tag: 'FixRequested' })}
                        >
                            Fix character
                        </Button>
                    </Stack>
                ),
            }}
        </Match>
    )
}

/** In-place error view for the Character panel (not just a notice). */
export function CharacterMissingPanel(props: {
    readonly error: Extract<
        CharacterLoadError,
        { readonly _tag: 'CharacterNotFound' }
    >
    readonly send: (msg: CharacterSourceMsg) => void
}) {
    return (
        <Stack gap="sm">
            <Stack direction="row" justify="between" align="center" gap="xs">
                <Badge tone="danger">CharacterNotFound</Badge>
                <Text variant="mono">{props.error.character_id}</Text>
            </Stack>
            <Grid columns={2}>
                <StatTile
                    label="Requested id"
                    value={props.error.character_id}
                    hint="No profile on this realm"
                />
                <StatTile
                    label="Planner"
                    value="Blocked"
                    hint="Told via listen() (Way 2)"
                />
            </Grid>
            <Text variant="muted">{props.error.message}</Text>
            <Stack direction="row" justify="end">
                <Button
                    size="sm"
                    variant="primary"
                    testId="character-panel-fix-btn"
                    onClick={() => props.send({ _tag: 'FixRequested' })}
                >
                    Fix character
                </Button>
            </Stack>
        </Stack>
    )
}

/**
 * Character Overview card. Its own `<Query>` + its own error views (Way 1):
 * reads the same registry query + input as `CharacterBadge`, and `<AppScope>`
 * dedupes them into one server call.
 */
export function CharacterOverviewPanel(props: CharacterSourceProps) {
    return (
        <Card
            tone="accent"
            title="Character Overview"
            testId="character-card"
            badge={<Badge tone="success">Server read · ~40ms</Badge>}
        >
            <Query
                query={plannerQueries.character}
                input={props.source.characterId}
                pending={<Spinner label="Loading character..." />}
                ok={(char) => (
                    <Stack gap="sm">
                        <Stack
                            direction="row"
                            justify="between"
                            align="center"
                            gap="xs"
                        >
                            <Badge tone="info">{`Read in ${char.latency_ms}ms`}</Badge>
                            <Text variant="mono">
                                {formatClock(char.loaded_at)}
                            </Text>
                        </Stack>
                        <Grid columns={2}>
                            <StatTile
                                label={char.name}
                                value={char.ilvl}
                                hint={char.spec}
                            />
                            <StatTile
                                label="Realm & Guild"
                                value={char.guild}
                                hint={char.realm}
                            />
                        </Grid>
                    </Stack>
                )}
                error={{
                    CharacterNotFound: (e) => (
                        <CharacterMissingPanel error={e} send={props.send} />
                    ),
                    ValidationFailed: (e) => (
                        <Text variant="muted">{e.message}</Text>
                    ),
                    Unexpected: (e) => <Text variant="muted">{e.message}</Text>,
                }}
            />
        </Card>
    )
}

/**
 * Header badge reading the SAME character query + input as the Character
 * panel, with its own in-place error badge. Proves Way 1 dedupe.
 */
export function CharacterBadge(props: { readonly characterId: string }) {
    return (
        <Query
            query={plannerQueries.character}
            input={props.characterId}
            pending={<Badge tone="neutral">Character…</Badge>}
            ok={(char) => (
                <Badge tone="success">{`${char.name} · ilvl ${char.ilvl}`}</Badge>
            )}
            error={{
                CharacterNotFound: (e) => (
                    <Badge tone="danger">{`No character "${e.character_id}"`}</Badge>
                ),
                ValidationFailed: () => (
                    <Badge tone="danger">Invalid character id</Badge>
                ),
                Unexpected: () => (
                    <Badge tone="danger">Character offline</Badge>
                ),
            }}
        />
    )
}
