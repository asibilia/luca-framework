/** @jsxImportSource @alecsibilia/ui-kit/ui/html */
/**
 * Type proof: an app component takes plain HTML and SVG tags and `class`,
 * but a `style` attribute is a type error (style with app stylesheet
 * classes over token variables).
 */
export const ShellBadge = (props: { readonly label: string }) => (
    <span class="shell-badge">
        <svg viewBox="0 0 10 10" aria-hidden="true">
            <circle cx="5" cy="5" r="4" />
        </svg>
        {/* @ts-expect-error app components take no style attribute */}
        <b style="color: red">{props.label}</b>
    </span>
)
