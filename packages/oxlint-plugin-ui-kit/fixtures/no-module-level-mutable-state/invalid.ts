let counter = 0; // expect
export var shared = 1; // expect
const cache = new Map<string, number>(); // expect
export const seen = new Set(); // expect
const queue: string[] = []; // expect
const registry: Record<string, number> = {}; // expect
const TABLE = { hits: 0, rows: [] as string[] };
export const hit = () => {
  TABLE.hits += 1; // expect
  TABLE.hits++; // expect
  TABLE.rows.push("x"); // expect
  delete (TABLE as any).hits; // expect
  Object.assign(TABLE, { hits: 0 }); // expect
};
