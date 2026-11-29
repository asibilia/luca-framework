import type { DraftComment } from './drafts-file'
import type { GitHubThread } from './github-conversation'
import type { LineCounts } from './load-pull-request'
import {
    mapLanesHtml,
    mapOffCanvasHtml,
    mapPanelsHtml,
    mapSvgHtml,
} from './map-boxes'
import { mapHeaderHtml } from './map-header'
import { buildMapModel, linkLine, type MapWalkState } from './map-model'
import { MAP_SCRIPT } from './map-script'
import { page } from './webview-html'

import type { Story } from '../../engine/src/story/story-schema'

/**
 * The flow Map panel (#776, section 4): mockup A (lanes, stop boxes,
 * walk line, links, side panels) with mockup C's "you are here" header.
 */

export { linkLine, type MapWalkState }

export type MapHtmlInput = {
    story: Story
    line_counts: LineCounts | null
    state: MapWalkState
    approved_files: string[]
    drafts: DraftComment[]
    github_threads: GitHubThread[]
}

const STYLE = `<style>
:root { color-scheme: light dark; scroll-padding-top: calc(var(--action-bar-height, 0px) + 12px); }
body { margin: 0; padding: 12px; font-family: var(--vscode-font-family, sans-serif); font-size: var(--vscode-font-size, 13px); color: var(--vscode-foreground); background: var(--vscode-editor-background); }
.map-header { position: sticky; top: 0; z-index: 5; border: 1px solid var(--vscode-panel-border, #666); border-radius: 6px; padding: 10px 12px; margin-bottom: 12px; background: var(--vscode-sideBar-background, var(--vscode-editor-background)); }
.action-row { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; margin-bottom: 8px; }
.bar-label { font-weight: 600; margin: 0 4px; }
.action-row button { font: inherit; padding: 4px 10px; border-radius: 4px; cursor: pointer; border: 1px solid var(--vscode-button-border, transparent); background: var(--vscode-button-secondaryBackground, #3a3d41); color: var(--vscode-button-secondaryForeground, #fff); }
.action-row button:hover { background: var(--vscode-button-secondaryHoverBackground, #45494e); }
.action-row button:focus-visible { outline: 2px solid var(--vscode-focusBorder, #3794ff); outline-offset: 2px; }
.action-row .bar-primary, .action-row .bar-send { background: var(--vscode-button-background, #0078d4); color: var(--vscode-button-foreground, #fff); font-weight: 600; }
.action-row .bar-primary:hover, .action-row .bar-send:hover { background: var(--vscode-button-hoverBackground, #026ec1); }
.action-row .looks-good-on { background: var(--vscode-testing-iconPassed, #3fb950); color: var(--vscode-editor-background, #1e1e1e); font-weight: 600; }
.action-row .looks-good-on:hover { background: color-mix(in srgb, var(--vscode-testing-iconPassed, #3fb950) 85%, #000); }
.bar-send { margin-left: auto; }
.drafts-pill { border-radius: 8px; padding: 0 6px; margin-left: 4px; background: var(--vscode-charts-purple, #b392f0); color: var(--vscode-editor-background, #1e1e1e); font-size: 0.85em; }
.progress-strip { display: flex; gap: 2px; margin-bottom: 4px; }
.strip-seg { flex: 1; height: 6px; padding: 0; border: none; border-radius: 2px; cursor: pointer; background: var(--vscode-panel-border, #444); }
.strip-seg[data-strip-state="looks_good"] { background: var(--vscode-testing-iconPassed, #3fb950); }
.strip-seg[data-strip-state="current"] { background: var(--vscode-focusBorder, #3794ff); }
.strip-seg[data-strip-state="has_drafts"] { background: var(--vscode-charts-purple, #b392f0); }
.strip-seg[data-strip-state="walked"] { background: var(--vscode-disabledForeground, #888); }
.strip-seg[data-strip-state="unchanged"] { opacity: 0.4; }
.strip-seg[data-here="true"] { outline: 1px solid var(--vscode-focusBorder, #3794ff); outline-offset: 1px; }
.strip-legend { font-size: 0.85em; opacity: 0.85; margin-bottom: 6px; }
.status-line { font-weight: 600; font-size: 1.05em; }
.progress-line { opacity: 0.85; margin-top: 4px; }
.where-to-look { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; margin-top: 8px; }
.map-layout { display: grid; grid-template-columns: minmax(0, 1fr) 280px; gap: 12px; align-items: start; }
.canvas-stage { position: relative; }
.flow-svg { position: absolute; inset: 0; z-index: 1; pointer-events: none; overflow: visible; }
.walk-seg { fill: none; stroke: var(--vscode-textLink-foreground, #3794ff); stroke-width: 2; }
.walk-seg[data-walked="false"] { stroke-dasharray: 4 4; opacity: 0.65; }
.link-edge { fill: none; stroke: var(--vscode-descriptionForeground, #888); stroke-width: 1.5; opacity: 0.2; }
.link-edge.lit { stroke: var(--vscode-focusBorder, #007acc); stroke-width: 2; opacity: 0.9; }
.lanes { position: relative; display: grid; grid-template-columns: repeat(var(--lane-count, 1), minmax(0, 1fr)); gap: 12px; align-items: start; }
.lane { border: 1px solid var(--vscode-panel-border, #666); border-radius: 6px; padding: 8px; background: var(--vscode-sideBar-background, transparent); }
.lane-title { position: relative; z-index: 2; margin: 0 0 4px; font-size: 1em; }
.lane-note { position: relative; z-index: 2; margin: 0 0 8px; opacity: 0.8; font-size: 0.9em; }
.lane-boxes { display: flex; flex-direction: column; gap: 8px; }
.stop-box { position: relative; z-index: 2; border: 1px solid var(--vscode-panel-border, #666); border-radius: 5px; padding: 8px; cursor: pointer; background: var(--vscode-editor-background); }
.stop-box[data-state="left"] { opacity: 0.7; }
.stop-box[data-state="left"] .bar-fill { background: transparent; }
.stop-box[data-state="current"] { border-color: var(--vscode-focusBorder, #3794ff); box-shadow: 0 0 0 1px var(--vscode-focusBorder, #3794ff); }
.stop-box[data-state="done"] { border-left: 3px solid var(--vscode-disabledForeground, #888); }
.stop-box[data-state="done"] .bar-fill { width: 100% !important; background: var(--vscode-disabledForeground, #888); }
.stop-box[data-state="unchanged"] { opacity: 0.55; }
.stop-box[data-has-drafts="true"]:not([data-looks-good="true"]) { border-left: 3px solid var(--vscode-charts-purple, #b392f0); }
.stop-box[data-looks-good="true"] { border-left: 3px solid var(--vscode-testing-iconPassed, #3fb950); background: color-mix(in srgb, var(--vscode-testing-iconPassed, #3fb950) 10%, var(--vscode-editor-background)); }
.stop-box[data-looks-good="true"] .bar-fill { width: 100% !important; background: var(--vscode-testing-iconPassed, #3fb950); }
.badge-current { border-color: var(--vscode-focusBorder, #3794ff); color: var(--vscode-focusBorder, #3794ff); }
.badge-good { border-color: var(--vscode-testing-iconPassed, #3fb950); color: var(--vscode-testing-iconPassed, #3fb950); }
.badge-drafts { border-color: var(--vscode-charts-purple, #b392f0); color: var(--vscode-charts-purple, #b392f0); }
.badge-walked { border-color: var(--vscode-disabledForeground, #888); color: var(--vscode-disabledForeground, #888); }
.looks-good-on { color: var(--vscode-testing-iconPassed, #3fb950); }
.stop-box[data-selected] { outline: 2px solid var(--vscode-textLink-foreground, #3794ff); }
.box-badges { display: flex; flex-wrap: wrap; gap: 4px; margin-bottom: 4px; }
.badge { display: inline-block; border: 1px solid var(--vscode-panel-border, #666); border-radius: 3px; padding: 1px 5px; font-size: 0.8em; }
.box-title { font-weight: 600; }
.box-file { opacity: 0.8; font-size: 0.9em; word-break: break-all; }
.box-metrics { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 4px; font-size: 0.85em; }
.bar-track { height: 4px; border-radius: 2px; background: var(--vscode-panel-border, #444); margin-top: 6px; overflow: hidden; }
.bar-fill { height: 100%; background: var(--vscode-textLink-foreground, #3794ff); }
.loose-files { margin: 6px 0 0; padding-left: 16px; font-size: 0.85em; }
.noise-fold { margin-top: 6px; font-size: 0.85em; }
.off-canvas { margin-top: 12px; }
.side-panel { border: 1px solid var(--vscode-panel-border, #666); border-radius: 6px; padding: 10px; background: var(--vscode-sideBar-background, transparent); }
.panel-actions { display: flex; flex-direction: column; gap: 6px; margin-top: 10px; }
.link-btn { background: none; border: none; padding: 0; color: var(--vscode-textLink-foreground, #3794ff); cursor: pointer; text-decoration: underline; font: inherit; }
.muted { opacity: 0.75; }
@media (max-width: 900px) {
    .map-layout { grid-template-columns: 1fr; }
    .lanes { grid-template-columns: 1fr; }
}
</style>`

/** The flow Map panel's HTML. */
export const mapHtml = ({
    story,
    line_counts,
    state,
    approved_files,
    drafts,
    github_threads,
}: MapHtmlInput): string => {
    const model = buildMapModel({
        story,
        line_counts,
        state,
        approved_files,
        drafts,
    })
    const header = mapHeaderHtml({
        story,
        model,
        state,
        approved_files,
        drafts,
        github_threads,
    })
    const lanes = mapLanesHtml({
        story,
        model,
        line_counts,
        github_threads,
    })
    const svg = mapSvgHtml({ story, model })
    const off_canvas = mapOffCanvasHtml({ model })
    const panels = mapPanelsHtml({ story, model })

    return page({
        title: `Map of #${story.pr_number}`,
        body: [
            STYLE,
            header,
            '<div class="map-layout">',
            '<div class="map-main">',
            '<div class="canvas-stage">',
            svg,
            lanes,
            '</div>',
            off_canvas,
            '</div>',
            panels,
            '</div>',
        ]
            .filter((part) => part !== '')
            .join('\n'),
        script: MAP_SCRIPT,
    })
}
