export const A = () => <Stack class="p-4">x</Stack>; // expect
export const B = () => <Stack className="p-4">x</Stack>; // expect
export const C = () => <Stack style={{ color: "red" }}>x</Stack>; // expect
export const D = (p: any) => <Stack classList={{ on: p.on }}>x</Stack>; // expect
export const E = () => <Stack style:color="red">x</Stack>; // expect
