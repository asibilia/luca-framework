import { Effect } from "effect"; // expect
import * as Schema from "effect/Schema"; // expect
import { NodeRuntime } from "@effect/platform-node"; // expect
import { type Layer, Option } from "effect"; // expect
export { Exit } from "effect"; // expect
export * from "effect/Cause"; // expect
export const lazy = () => import("effect"); // expect
export const used = [Effect, Schema, NodeRuntime, Option] as unknown as Layer.Layer<never>;
