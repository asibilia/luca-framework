/**
 * Type proof: a page is on the closed kit, so a plain HTML tag is a type
 * error (plain tags belong in app components, `src/components/`).
 */
export const ShellClosedKitPage = () => (
    // @ts-expect-error a plain tag is not in the closed kit's JSX
    <div>plain tag</div>
)
