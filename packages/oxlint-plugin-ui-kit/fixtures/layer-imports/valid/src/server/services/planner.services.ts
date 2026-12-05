import { Session } from "@alecsibilia/ui-kit/server";
import { roomHub } from "@alecsibilia/ui-kit/live/server";
import { LIVE_ROOMS } from "../../live-rooms.ts";
export const PlanRepo = { get: (x: unknown) => [x, Session, roomHub, LIVE_ROOMS] };
