export const stamp = () => Date.now(); // expect
export const roll = () => Math.random(); // expect
export const now = () => new Date(); // expect
export const id = () => crypto.randomUUID(); // expect
export const load = () => fetch("/x"); // expect
export const later = (f: () => void) => setTimeout(f, 10); // expect
export const width = () => window.innerWidth; // expect
export const title = () => document.title; // expect
// Aliases: the impure member escapes, then is called unnamed.
const at = Date.now; // expect
export const stamp2 = () => at();
const { now: clock } = Date; // expect
export const stamp3 = () => clock();
const { random: rnd } = Math; // expect
export const roll2 = () => rnd();
const D = Date; // expect
export const stamp4 = () => D.now();
const get = fetch; // expect
export const load2 = () => get("/x");
export const stamp5 = () => globalThis.Date.now(); // expect
export const stamp6 = () => Date["now"](); // expect
export const tick = (f: () => void) => [f].map(setTimeout); // expect
export const stamp7 = () => {
  const { now } = Date; // expect
  return now();
};
