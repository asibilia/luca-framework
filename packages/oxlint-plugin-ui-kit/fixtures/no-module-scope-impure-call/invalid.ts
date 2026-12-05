const startedAt = Date.now(); // expect
export const BOOT = new Date(); // expect
const seed = Math.random(); // expect
const instance = crypto.randomUUID(); // expect
const t0 = performance.now(); // expect
export const all = [startedAt, seed, instance, t0];
