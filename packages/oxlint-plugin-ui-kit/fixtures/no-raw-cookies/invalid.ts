export const a = () => document.cookie; // expect
export const b = (v: string) => {
  document.cookie = v; // expect
};
export const c = (h: Headers) => h.set("Set-Cookie", "x=1"); // expect
export const d = { "set-cookie": "x=1" }; // expect
export const e = () => cookieStore.get("sid"); // expect
export const f = () => window.cookieStore; // expect
export const g = (h: Headers) => h.append(`SET-COOKIE`, "y"); // expect
