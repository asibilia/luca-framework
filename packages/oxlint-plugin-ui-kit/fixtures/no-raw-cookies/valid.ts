import { sessionCookie } from "./valid-auth.server.ts";

export const respond = (url: URL, id: string) => new Response(null, { headers: sessionCookie({ url, token: id }) });
export const settings = { cookieStore: "off", cookie: "name" };
export const read = (doc: { readonly cookie: string }) => doc.cookie;
