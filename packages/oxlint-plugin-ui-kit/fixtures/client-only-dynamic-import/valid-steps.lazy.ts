// A lazy chunk split over several `.lazy` files: static imports between them stay in the chunk.
import { SNIPPETS } from './valid-snippets.lazy.ts'

export const STEPS = [SNIPPETS]
