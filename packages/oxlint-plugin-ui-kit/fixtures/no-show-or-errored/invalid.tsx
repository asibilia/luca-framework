import { Show, Errored } from "@alecsibilia/ui-kit/view"; // expect 2
export const A = (p: any) => <Stack><Show when={p.open}><Text>x</Text></Show></Stack>; // expect
export const B = (p: any) => <Show when={p.open} fallback={null} />; // expect
export const C = (p: any) => <Errored fallback={null}><Text>x</Text></Errored>; // expect
