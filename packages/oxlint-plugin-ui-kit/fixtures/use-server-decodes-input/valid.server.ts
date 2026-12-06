"use server";
import { Schema } from "effect";
const Input = Schema.String;
export async function loadCharacter(raw: unknown) {
  const id = Schema.decodeUnknownSync(Input)(raw);
  return id;
}
export const savePlan = async (raw: unknown) => run(decodeInput({ schema: Input, what: "plan" })(raw));
// Delegate: the export hands its raw argument to a `*Program` (checked where it is defined).
export async function loadPlan(planId: string) {
  const layer = makeLayer(requestEnv());
  return runEffectResult({ effect: getPlanProgram(planId), layer });
}
export const ping = async () => "pong";
function internal(x: string) { return x; }
export const both = internal;
