import { DECOY_SPECS } from './ci-tools-decoys'
import type { DecoySpec } from './ci-tools-decoys'

import { GH_TOOLS } from '../../packages/engine/src/ci-triage/gh-tools'
import type { GhTool } from '../../packages/engine/src/ci-triage/gh-tools'

/**
 * The 40-tool catalog the all-LLM and round-1 System One pipelines of the
 * CI triage bench (#814) pick from: `luca ci-triage`'s 8 read-only `gh`
 * tools, and 32 decoys that return "not available in this POC", so picking
 * tools is as big a choice as in Cloudflare's System One demo.
 */

/** What a decoy says. */
export const DECOY_RESULT = 'not available in this POC'

/** A catalog tool: a real `gh` tool, or a decoy. */
export type CiTool = GhTool & { real: boolean }

const decoyTool = ({
    name,
    description,
    properties,
    required,
}: DecoySpec): CiTool => ({
    name,
    description,
    parameters: { type: 'object', properties, required },
    real: false,
    run: async () => DECOY_RESULT,
})

/** All 40 tools: the 8 real ones first, then the decoys. */
export const CI_TOOLS: CiTool[] = [
    ...GH_TOOLS.map((tool) => ({ ...tool, real: true })),
    ...DECOY_SPECS.map(decoyTool),
]

/** A tool by name, or `undefined`. */
export const findTool = (name: string): CiTool | undefined =>
    CI_TOOLS.find((tool) => tool.name === name)
