import { Button, SubmitButton } from '../src/ui/index.ts'

/**
 * A view of `Button` and `SubmitButton` shapes for `button-shapes.test.ts`:
 * a plain button, a large full-width primary button with an edge, a small
 * default button with an edge, and a large full-width submit button.
 */
export function ButtonShapesView(_props: {
    readonly state: null
    readonly send: (msg: never) => void
}) {
    return (
        <section>
            <Button testId="plain">Plain</Button>
            <Button testId="cta" variant="primary" size="lg" fullWidth edge>
                Start
            </Button>
            <Button testId="secondary" size="sm" edge>
                Back
            </Button>
            <Button testId="medium" size="md">
                Medium
            </Button>
            <SubmitButton testId="submit" size="lg" fullWidth edge>
                Sign in
            </SubmitButton>
        </section>
    )
}
