"use server";
import { Schema } from "effect";
const Input = Schema.String;
export async function loadCharacter(id: string) { // expect
  return run(loadCharacterRaw(id));
}
export const savePlan = async (input: unknown) => { // expect
  const repo = getRepo();
  repo.audit(input);
  const plan = Schema.decodeUnknownSync(Input)(input);
  return repo.save(plan);
};
export async function logsFirst(id: unknown) { // expect
  console.info(`[server] logsFirst(${JSON.stringify(id)})`);
  return run(getThingProgram(id));
}
export async function destructured({ id }: { id: string }) { // expect
  return run(getThingProgram(id));
}
export default async function (x: unknown) { // expect
  return x;
}
