import { createPageRenderer } from '@alecsibilia/ui-kit/render'
import manifest from 'virtual:solid-manifest'

import App from './app.tsx'
import Document from './document.tsx'

/**
 * Server entry: `<Document><App /></Document>` (all static HTML but the
 * islands). A whole page with no island gets no scripts at all.
 */
export const render = createPageRenderer({ manifest, Document, App })
