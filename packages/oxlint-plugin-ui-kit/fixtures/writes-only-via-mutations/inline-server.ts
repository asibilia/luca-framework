// Not a fixture: a plain-named file holding a function-level directive.
export async function loadThing(raw: unknown) {
  "use server";
  return raw;
}
