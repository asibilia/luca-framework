import { navigate, pushUrl } from "@alecsibilia/ui-kit/view";
import { Link } from "@alecsibilia/ui-kit/ui";

export const a = "/architecture"; // expect
export const b = (id: string) => `/characters/${id}`; // expect
export const c = () => pushUrl("/"); // expect
export const d = () => pushUrl("/somewhere"); // expect
export const E = () => <Link href="/architecture">Docs</Link>; // expect
export const F = () => <Link to="/">Home</Link>; // expect
export const G = () => <Link href={"/elsewhere"}>Docs</Link>; // expect
export const h = () => Response.redirect("/characters/42"); // expect
export const i = () => navigate({ href: "/somewhere" }); // expect
export const j = () => navigate({ href: "/", replace: true }); // expect
