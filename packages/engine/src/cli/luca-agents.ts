import { mkdir } from 'node:fs/promises'
import { basename, dirname, join } from 'node:path'

/**
 * Luca's own Claude Code subagents, such as the product advocate
 * (`luca-product-advocate`, #846). Each is one `<name>.md` file in the
 * package's `agents/` folder, next to `skills/` (`packages/engine/agents/`
 * in the repo). `luca init`, `luca upgrade` and `luca doctor --fix` copy
 * them to `~/.claude/agents/` along with Luca's skills (see
 * `installLucaSkills`), so they work in any repo, and `luca doctor` checks
 * each copy is the one the installed Luca ships.
 *
 * Which agents there are comes from that folder, not a list in the code. A
 * copy writes over Luca's own earlier copy; it never deletes, and never
 * touches other agents.
 */

/** Where Claude Code finds a user's own subagents. */
export const claudeAgentsDir = ({ home }: { home: string }): string =>
    join(home, '.claude', 'agents')

/** Luca's agents folder: beside its skills folder. */
export const lucaAgentsDir = ({ skills_dir }: { skills_dir: string }): string =>
    join(dirname(skills_dir), 'agents')

/**
 * Luca's own agents in `agents_dir`, by name, sorted: each `<name>.md`.
 * None when the folder is missing.
 *
 * @example
 * await lucaAgents({ agents_dir }) // ['luca-product-advocate']
 */
export const lucaAgents = async ({
    agents_dir,
}: {
    agents_dir: string
}): Promise<string[]> => {
    try {
        const files = await Array.fromAsync(
            new Bun.Glob('*.md').scan({ cwd: agents_dir, onlyFiles: true })
        )
        return files.map((file) => basename(file, '.md')).toSorted()
    } catch {
        return []
    }
}

/** How one installed agent differs from the one Luca ships. */
export type AgentDrift = {
    agent: string
    state: 'ok' | 'missing' | 'changed'
}

/**
 * How each of Luca's agents in `~/.claude/agents` differs from the one in
 * `agents_dir`. None when `agents_dir` has no agents. Read-only.
 */
export const agentDrift = async ({
    home,
    agents_dir,
}: {
    home: string
    agents_dir: string
}): Promise<AgentDrift[]> => {
    const drift: AgentDrift[] = []
    for (const agent of await lucaAgents({ agents_dir })) {
        const installed = Bun.file(
            join(claudeAgentsDir({ home }), `${agent}.md`)
        )
        if (!(await installed.exists())) {
            drift.push({ agent, state: 'missing' })
            continue
        }
        const shipped = Bun.file(join(agents_dir, `${agent}.md`))
        const same = (await installed.text()) === (await shipped.text())
        drift.push({ agent, state: same ? 'ok' : 'changed' })
    }
    return drift
}

/**
 * Copies each of Luca's agents whose installed copy is missing or differs
 * into `~/.claude/agents`. Returns the names it wrote. Throws on a failed
 * write (`installLucaSkills` catches it).
 *
 * @example
 * await installLucaAgents({ home: homedir(), agents_dir }) // ['luca-product-advocate']
 */
export const installLucaAgents = async ({
    home,
    agents_dir,
}: {
    home: string
    agents_dir: string
}): Promise<string[]> => {
    const written: string[] = []
    for (const { agent, state } of await agentDrift({ home, agents_dir })) {
        if (state === 'ok') continue
        const target = join(claudeAgentsDir({ home }), `${agent}.md`)
        await mkdir(dirname(target), { recursive: true })
        await Bun.write(target, Bun.file(join(agents_dir, `${agent}.md`)))
        written.push(agent)
    }
    return written
}
