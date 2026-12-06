// Not a fixture (no valid/invalid prefix): a server module to import.
export async function saveThing(raw: unknown) {
  "use server";
  return raw;
}
