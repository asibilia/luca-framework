const CLOCK = new Intl.DateTimeFormat("en-US", { hour: "2-digit" }); // expect
const COUNT = new Intl.NumberFormat(); // expect
const DEFAULT = Intl.DateTimeFormat(undefined, { timeZone: "UTC" }); // expect
export const a = (ms: number) => new Date(ms).toLocaleTimeString("en-US"); // expect
export const b = (ms: number) => new Date(ms).toLocaleString("en-US"); // expect
export const c = (n: number) => n.toLocaleString(); // expect
export const d = (d: Date, opts: Intl.DateTimeFormatOptions) => d.toLocaleDateString("en-US", opts); // expect
export const e = (n: number) => n.toLocaleString("en-US", { hour: "numeric" }); // expect
export const used = [CLOCK, COUNT, DEFAULT];
