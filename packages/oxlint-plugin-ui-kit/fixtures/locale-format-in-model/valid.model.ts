const CLOCK = new Intl.DateTimeFormat("en-US", { hour: "2-digit", minute: "2-digit", timeZone: "UTC" });
const COUNT = new Intl.NumberFormat("en-US");
const DATE_OPTIONS = { dateStyle: "medium", timeZone: "UTC" } as const;
export const formatClock = (ms: number) => CLOCK.format(ms);
export const formatCount = (n: number) => COUNT.format(n);
export const formatNumber = (n: number) => n.toLocaleString("en-US", { maximumFractionDigits: 1 });
export const formatDay = (ms: number) => new Date(ms).toLocaleDateString("en-GB", DATE_OPTIONS);
export const formatStamp = (ms: number) => new Date(ms).toLocaleString("en-US", { timeZone: "UTC" });
export const ago = (n: number) => new Intl.RelativeTimeFormat("en-US").format(n, "minute");
