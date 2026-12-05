import { sessionCookie } from "./valid-auth.server.ts";

export const respond = (id: string) => new Response(null, { headers: sessionCookie(id) });
export const settings = { cookieStore: "off", cookie: "name" };
export const read = (doc: { readonly cookie: string }) => doc.cookie;
