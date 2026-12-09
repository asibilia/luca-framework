/** @jsxImportSource @alecsibilia/ui-kit/ui/html */
import './theme-swatch.component.css'

/**
 * The theme's accent and the demo's brand color as two chips, beside a
 * label. Its classes are in its own stylesheet, theme-swatch.component.css.
 */
export function ThemeSwatch(props: { readonly label: string }) {
    return (
        <p class="theme-swatch" data-testid="theme-swatch">
            <span class="theme-swatch-chip theme-swatch-accent" />
            <span class="theme-swatch-chip theme-swatch-brand" />
            <span>{props.label}</span>
        </p>
    )
}
