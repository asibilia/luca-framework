import { createLiveRooms, type LiveRoomsHooks } from "@alecsibilia/ui-kit/live/server";
import { defineRoom } from "./single-room.ts";
import { LIVE_ROOMS } from "./live-rooms.ts";
import { resolveUser } from "./auth.ts";

export const rooms = createLiveRooms({ decl: LIVE_ROOMS, hooks: {
  resolveUser,
  types: {
    page: { key: (k: string) => k === "home" }, // expect
    plan: {
      authorize: () => true, // expect
      docs: { notes: { seed: async () => undefined } },
    },
    board: {
      authorize(_user: unknown, _room: unknown, _action: string) { // expect
        return true;
      },
      docs: {},
    },
  },
} });

export const Lobby = defineRoom("lobby", { presence: true }); // expect

// Hooks kept in a server module, typed as the kit's hooks.
export const hooks: LiveRoomsHooks<typeof LIVE_ROOMS, unknown> = {
  resolveUser,
  types: {
    page: { key: () => true }, // expect
  },
};

export const hooks2 = {
  resolveUser,
  types: {
    plan: { docs: {} }, // expect
  },
} satisfies LiveRoomsHooks<typeof LIVE_ROOMS, unknown>;
