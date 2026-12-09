import { startIslands } from '@alecsibilia/ui-kit/client'

import { islands } from './islands.ts'
import { siteSettings } from './site.ts'

/**
 * The only JS a page runs: hydrate this page's islands (all in one pass at
 * load) and wake its lazy ones. Never renders the app root or a page.
 */
void startIslands({ table: islands, site: siteSettings })
