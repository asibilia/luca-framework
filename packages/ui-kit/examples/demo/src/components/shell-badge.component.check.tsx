/** @jsxImportSource @alecsibilia/ui-kit/ui/html */
/**
 * Type proof: an app component takes plain HTML and SVG tags and `class`,
 * but a `style` attribute is a type error (style with app stylesheet
 * classes over token variables), and so are the raw-HTML `innerHTML` prop
 * and the `<script>` and `<style>` elements (the kit writes every inline
 * script and style). `<iframe>` stays: the `frame` host list is for it.
 */
export const ShellBadge = (props: { readonly label: string }) => (
    <span class="shell-badge">
        <svg viewBox="0 0 10 10" aria-hidden="true">
            <circle cx="5" cy="5" r="4" />
        </svg>
        {/* @ts-expect-error app components take no style attribute */}
        <b style="color: red">{props.label}</b>
        {/* @ts-expect-error app components take no innerHTML */}
        <p innerHTML={props.label} />
        {/* @ts-expect-error app components render no <script> */}
        <script>{props.label}</script>
        {/* @ts-expect-error app components render no <style> */}
        <style>{props.label}</style>
        <iframe src="https://embed.example.com/" title="Embed" />
    </span>
)
