/** @jsxImportSource @solidjs/web */

import { Errored, type Element as SolidElement } from 'solid-js'

import { Button, Notice } from '../ui/index.ts'

/**
 * Page-level error boundary with the kit's default notice. Replaces raw
 * `<Errored>` in app code: the "Reset" action is kit-internal (no raw
 * `reset()` callback in app code), and the thrown value is logged, never
 * shown (only a fixed message reaches the page).
 *
 * @example
 * ```tsx
 * <PageBoundary>
 *   <Match on={nav().route}>{{ Home: () => <Home />, About: () => <About /> }}</Match>
 * </PageBoundary>
 * ```
 */
export function PageBoundary(props: {
    readonly children: SolidElement
}): SolidElement {
    return (
        <Errored
            fallback={(error, reset) => {
                console.error('[PageBoundary] Unexpected error:', error())
                return (
                    <Notice
                        tone="danger"
                        title="Unexpected Error"
                        description="Something went wrong while rendering this page."
                        action={
                            <Button
                                size="sm"
                                variant="primary"
                                onClick={() => reset()}
                            >
                                Reset
                            </Button>
                        }
                    />
                )
            }}
        >
            {props.children}
        </Errored>
    )
}
