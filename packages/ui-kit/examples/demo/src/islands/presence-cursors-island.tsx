/**
 * Island (hydrated at load): the kit's live cursor overlay, as is. The
 * server renders an empty overlay; the room socket and pointer listeners
 * start once hydration settles. Props: `{ room }`, a room whose type
 * declares `cursors: true` (anything else is a type error at the
 * `<Island of>` use site).
 */
export { default } from '@alecsibilia/ui-kit/live/cursors'
