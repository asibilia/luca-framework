import { Button, LinkButton, SubmitButton } from '../src/ui/index.ts'

/**
 * A view of the button parts' looks and shapes for `button-shapes.test.ts`:
 * `Button` and `SubmitButton` plain and shaped, the success and dashed
 * variants, and `LinkButton` in each variant and shape.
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
            <Button testId="approve" variant="success" edge>
                Approve
            </Button>
            <SubmitButton testId="submit" size="lg" fullWidth edge>
                Sign in
            </SubmitButton>
            <SubmitButton testId="submit-success" variant="success">
                Approve
            </SubmitButton>
            <LinkButton testId="link-plain" href="/plain">
                Plain link
            </LinkButton>
            <LinkButton
                testId="link-cta"
                href="/sign-in"
                variant="primary"
                size="lg"
                fullWidth
                edge
            >
                Sign in
            </LinkButton>
            <LinkButton
                testId="link-danger"
                href="/d"
                variant="danger"
                size="sm"
            >
                Danger
            </LinkButton>
            <LinkButton testId="link-ghost" href="/g" variant="ghost">
                Ghost
            </LinkButton>
            <LinkButton testId="link-success" href="/s" variant="success" edge>
                Approve
            </LinkButton>
            <LinkButton
                testId="link-dashed"
                href="/blocks/new"
                variant="dashed"
                fullWidth
                edge
            >
                Add a BLOCK
            </LinkButton>
            <Button testId="dashed" variant="dashed" size="sm">
                Add
            </Button>
            <SubmitButton testId="submit-dashed" variant="dashed">
                Add
            </SubmitButton>
        </section>
    )
}
