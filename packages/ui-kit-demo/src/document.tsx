import { DocumentShell } from '@alecsibilia/ui-kit/ui'
import {
    IslandScripts,
    PageNavigation,
    type View,
} from '@alecsibilia/ui-kit/view'

import { CLIENT_ENTRY } from './islands.ts'
import { routes } from './routes.ts'
import { siteHead } from './site.ts'

// The app's theme, after the kit's `/ui` styles so its tokens win.
import './theme.css'

/**
 * The document shell; each page's head comes from its route (`routes.ts`
 * `head`). `<PageNavigation>` adds the route table's speculation rules
 * (hover prefetch / prerender) and, on pages in a client-navigation section, the
 * client navigation data the island entry looks for. `<IslandScripts>` adds the hydration bootstrap and the island
 * client entry; the kit's page renderer drops both from a page that
 * rendered no island (it then ships no JS).
 */
export default function Document(props: { readonly children: View }) {
    return (
        <DocumentShell
            lang={siteHead.lang}
            head={
                <>
                    <PageNavigation routes={routes} />
                    <IslandScripts entry={CLIENT_ENTRY} />
                </>
            }
        >
            {props.children}
        </DocumentShell>
    )
}
