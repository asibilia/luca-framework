#!/usr/bin/env bun
/**
 * `luca`: the command people run, with subcommands:
 *
 *   luca init [--skip-muninndb] [--skip-skills]
 *                                  sets up this computer, once, then
 *                                  the repo in this folder
 *   luca setup [--base <branch>]   gets the repo in this folder ready
 *   luca upgrade [--to <version>]  moves to another version of Luca
 *   luca doctor [--fix]            checks this computer and repo; --fix
 *                                  fixes what's safe
 *   luca models                    scores each routed role's model from
 *                                  this repo's runs
 *   luca check [--only <names>] [--skip-slow]
 *                                  runs this repo's .luca/config.json
 *                                  checks, as this repo's gate does
 *   luca ci-triage <pr-url | owner/repo#N> [--run <id>] [--cutoff <n>]
 *                  [--clef-model <id>] [--json]
 *                                  says why a PR's CI is red, and whether
 *                                  to rerun or fix it, with a code-or-setup
 *                                  hint for a fix (Clef decides; "not sure"
 *                                  below the cutoff). Read-only
 *   luca hook <anything>           does nothing, quietly
 *
 * `luca hook` is for old Luca (v13), whose global Claude Code hook runs
 * `luca hook stage-gate` before every edit, write, and shell call: it exits
 * 0 and prints nothing, so that hook never blocks. It loads nothing else.
 *
 * `luca --help` prints the usage and exits 0; an unknown subcommand prints
 * it and exits 2.
 */

const USAGE = `Usage: luca <command>

Commands:
  init [--skip-muninndb] [--skip-skills]
                            Set up this computer for Luca (once), then the repo you're in
  setup [--base <branch>]   Get the repo in this folder ready for Luca
  upgrade [--to <version>]  Move to the newest Luca on your channel, or to <version>
  doctor [--fix]            Check this computer and repo; --fix fixes what's safe
  models                    Score each routed role's model from this repo's runs
  check [--only <names>] [--skip-slow]
                            Run this repo's .luca/config.json checks (test, slow_test, types, lint)
  ci-triage <pr-url | owner/repo#N> [--run <id>] [--cutoff <n>] [--clef-model <id>] [--json]
                            Say why a PR's CI is red, and whether to rerun or fix it (read-only).
                            Clef decides rerun or fix; a fix gets a hint (code or CI setup), never a decision.
                            Below --cutoff (default 0.74) it says "not sure" and shows Clef's probabilities.
                            --clef-model: @cf/cloudflare/clef (default) or @cf/cloudflare/clef-flash`

const main = async (): Promise<number> => {
    const [command, ...rest] = Bun.argv.slice(2)
    switch (command) {
        case 'hook':
            return 0
        case 'init': {
            const { initCommand } = await import('./init-command')
            return initCommand({ argv: rest })
        }
        case 'setup': {
            const { setupCommand } = await import('./setup-command')
            return setupCommand({ argv: rest })
        }
        case 'upgrade': {
            const { upgradeCommand } = await import('./upgrade-command')
            return upgradeCommand({ argv: rest })
        }
        case 'doctor': {
            const { doctorCommand } = await import('./doctor-command')
            return doctorCommand({ argv: rest })
        }
        case 'models': {
            const { modelsCommand } = await import('./models-command')
            return modelsCommand({ argv: rest })
        }
        case 'check': {
            const { checkCommand } = await import('./check-command')
            return checkCommand({ argv: rest })
        }
        case 'ci-triage': {
            const { ciTriageCommand } = await import('./ci-triage-command')
            return ciTriageCommand({ argv: rest })
        }
        case '--help':
        case '-h':
        case 'help':
            console.log(USAGE)
            return 0
        default:
            console.error(USAGE)
            return 2
    }
}

process.exit(await main())
