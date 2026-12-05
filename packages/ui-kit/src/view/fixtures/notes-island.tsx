/** A fixture notes island: the doc's room key as plain JSON. */
export interface NotesIslandProps {
    readonly boardId: string
}

export default function NotesIsland(props: NotesIslandProps) {
    return <p>{props.boardId}</p>
}
