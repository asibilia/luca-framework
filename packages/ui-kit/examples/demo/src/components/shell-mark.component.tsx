/** @jsxImportSource @alecsibilia/ui-kit/ui/html */
import './shell-mark.component.css'

/**
 * The demo's mark: a ringed dot beside a label, at the foot of every page.
 * Only the shell uses it (through `views/shell-footer.tsx`), so its
 * stylesheet reaches the client CSS only through the kit's Vite plugin
 * (#979): no page or island imports it.
 */
export function ShellMark(props: { readonly label: string }) {
    return (
        <p class="shell-mark" data-testid="shell-mark">
            <svg class="shell-mark-dot" viewBox="0 0 10 10" aria-hidden="true">
                <circle cx="5" cy="5" r="4" />
            </svg>
            <span>{props.label}</span>
        </p>
    )
}
