import { definePageModel } from "@alecsibilia/ui-kit/logic";

// The table has a client section: a persisted model can survive inside it.
export const draftPage = definePageModel({ name: "draft", persist: true, init: { n: 0 }, update: (m: { n: number }) => m });
