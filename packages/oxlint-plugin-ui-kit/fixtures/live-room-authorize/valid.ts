import { createLiveRooms, type LiveRoomsHooks } from "@alecsibilia/ui-kit/live/server";
import { defineRoom } from "./single-room.ts";
import { LIVE_ROOMS } from "./live-rooms.ts";
import { canEditPlan, planHooks, resolveUser, roomOptions } from "./auth.ts";

export const rooms = createLiveRooms({ decl: LIVE_ROOMS, hooks: {
  resolveUser,
  types: {
    // Public presence: anyone may join; no docs to edit.
    page: { authorize: () => true, key: (k: string) => k === "home" },
    plan: {
      authorize: (user, room, action, ctx) => canEditPlan(user, room, action, ctx),
      docs: { notes: { seed: async () => undefined } },
    },
    // Hooks built elsewhere: the rule cannot see them (the kit's types still require `authorize`).
    board: planHooks,
    other: { ...planHooks },
  },
} });

export const Lobby = defineRoom("lobby", { authorize: canEditPlan });
export const Other = defineRoom(roomOptions);

export const hooks: LiveRoomsHooks<typeof LIVE_ROOMS, unknown> = {
  resolveUser,
  types: {
    page: { key: (k: string) => k === "home", authorize: (_u, _r, action) => action === "join" },
    plan: { authorize: canEditPlan, docs: {} },
  },
};
export const fromHooks = createLiveRooms({ decl: LIVE_ROOMS, hooks });
