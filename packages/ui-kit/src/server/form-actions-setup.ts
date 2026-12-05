/**
 * Server-function runtime setup, side-effect imported by the Solid plugin's
 * server-function handler before any dispatch, on every surface (`vite dev`
 * and the Worker build): the kit's Vite plugin sets it as
 * `serverFunctions.serverSetup`.
 *
 * Installs the kit's no-JS form protocol (`formActionHandler`): a form post
 * to a server function's bare address (`fn.url`) decodes the `FormData`,
 * runs the function and answers `303` back to the page (or `_next` after
 * `Ok`) with Solid's encrypted one-shot flash cookie, which the next page
 * render replays (`locals.formFlash`). Config, not per-request state: set
 * once at module load.
 */
import { installFormActions } from './form-actions.ts'

installFormActions()
