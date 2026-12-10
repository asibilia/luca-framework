import { ShellMark } from '../components/shell-mark.component.tsx'

/**
 * The foot of every page: the demo's mark. Only the shell renders it, so
 * the mark's CSS proves a shell-only app component is styled on every
 * page (#979).
 */
export function ShellFooter() {
    return <ShellMark label="Built on @alecsibilia/ui-kit" />
}
