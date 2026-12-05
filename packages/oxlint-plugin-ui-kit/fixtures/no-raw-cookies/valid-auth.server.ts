// The auth module (allowed by the fixture's `allow` option) owns the cookie.
export const sessionCookie = (id: string) => ({ "Set-Cookie": `sid=${id}; HttpOnly; Secure; SameSite=Lax; Path=/` });
export const clear = (headers: Headers) => headers.append("set-cookie", "sid=; Max-Age=0; Path=/");
