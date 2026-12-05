export const EPOCH = new Date(0);
export const LAUNCH = new Date("2026-01-01T00:00:00Z");
export const handler = () => ({ at: Date.now(), id: crypto.randomUUID(), now: new Date() });
export function roll() { return Math.random(); }
