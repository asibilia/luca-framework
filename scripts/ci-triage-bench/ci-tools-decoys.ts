/**
 * The 32 decoy tools of the CI triage POC (#814): real-looking tools that
 * return "not available in this POC", so picking tools is as big a choice
 * as in Cloudflare's System One demo (40 tools). None of them does anything.
 */

/** A JSON Schema property: its type and what it is. */
type Prop = { type: 'string' | 'integer'; description: string }

/** One decoy: name, description, parameters, required parameters. */
export type DecoySpec = {
    name: string
    description: string
    properties: Record<string, Prop>
    required: string[]
}

const s = (description: string): Prop => ({ type: 'string', description })
const n = (description: string): Prop => ({ type: 'integer', description })

const REPO = s('The repository, as owner/name.')

export const DECOY_SPECS: DecoySpec[] = [
    // Deploys
    {
        name: 'list_deploys',
        description:
            'List recent deploys of a service to an environment, newest first, with status and commit.',
        properties: {
            service: s('The service name.'),
            environment: s('production, staging or preview.'),
        },
        required: ['service'],
    },
    {
        name: 'get_deploy',
        description:
            'Get one deploy: commit, author, status, start and end time, and the steps it ran.',
        properties: { deploy_id: s('The deploy id.') },
        required: ['deploy_id'],
    },
    {
        name: 'get_deploy_logs',
        description: 'Read the build and runtime logs of one deploy.',
        properties: { deploy_id: s('The deploy id.') },
        required: ['deploy_id'],
    },
    {
        name: 'rollback_deploy',
        description: 'Roll a service back to the deploy before the given one.',
        properties: { deploy_id: s('The deploy to roll back from.') },
        required: ['deploy_id'],
    },
    // Issues
    {
        name: 'search_issues',
        description:
            'Search issues and pull requests in a repository by text, label or state.',
        properties: {
            repo: REPO,
            query: s('GitHub search text, e.g. "flaky label:bug".'),
        },
        required: ['repo', 'query'],
    },
    {
        name: 'get_issue',
        description: 'Get one issue with its body, labels and comments.',
        properties: { repo: REPO, number: n('The issue number.') },
        required: ['repo', 'number'],
    },
    {
        name: 'create_issue',
        description: 'Open a new issue in a repository.',
        properties: {
            repo: REPO,
            title: s('The title.'),
            body: s('The body, in Markdown.'),
        },
        required: ['repo', 'title'],
    },
    {
        name: 'add_issue_comment',
        description: 'Post a comment on an issue or pull request.',
        properties: {
            repo: REPO,
            number: n('The issue or PR number.'),
            body: s('The comment.'),
        },
        required: ['repo', 'number', 'body'],
    },
    // Observability
    {
        name: 'query_logs',
        description:
            'Query production application logs of a service with a search expression over a time range.',
        properties: {
            service: s('The service name.'),
            query: s('The search expression.'),
            since: s('How far back, e.g. "1h".'),
        },
        required: ['service', 'query'],
    },
    {
        name: 'get_sentry_issue',
        description:
            'Get a Sentry issue: the exception, stack trace, first and last seen, and event count.',
        properties: { issue_id: s('The Sentry issue id.') },
        required: ['issue_id'],
    },
    {
        name: 'list_sentry_issues',
        description: 'List the newest unresolved Sentry issues for a project.',
        properties: {
            project: s('The Sentry project slug.'),
            since: s('How far back, e.g. "24h".'),
        },
        required: ['project'],
    },
    {
        name: 'get_metrics',
        description:
            'Read a time series metric such as error rate, latency or CPU for a service.',
        properties: {
            metric: s('The metric name.'),
            since: s('How far back, e.g. "6h".'),
        },
        required: ['metric'],
    },
    {
        name: 'list_alerts',
        description: 'List firing and recently resolved alerts for a service.',
        properties: { service: s('The service name.') },
        required: ['service'],
    },
    // Repository
    {
        name: 'search_code',
        description: 'Search the code of a repository for a string or symbol.',
        properties: { repo: REPO, query: s('The text or symbol to find.') },
        required: ['repo', 'query'],
    },
    {
        name: 'get_file',
        description: 'Read a file of a repository at a commit, branch or tag.',
        properties: {
            repo: REPO,
            path: s('The file path.'),
            ref: s('A commit, branch or tag.'),
        },
        required: ['repo', 'path'],
    },
    {
        name: 'list_branches',
        description:
            'List the branches of a repository with their last commit.',
        properties: { repo: REPO },
        required: ['repo'],
    },
    {
        name: 'get_commit',
        description:
            'Get one commit: message, author, and the files it changed with their diffs.',
        properties: { repo: REPO, sha: s('The commit SHA.') },
        required: ['repo', 'sha'],
    },
    {
        name: 'blame_file',
        description:
            'Show who last changed each line of a file, and in which commit.',
        properties: {
            repo: REPO,
            path: s('The file path.'),
            ref: s('A commit, branch or tag.'),
        },
        required: ['repo', 'path'],
    },
    {
        name: 'compare_commits',
        description:
            'Compare two commits or branches: the commits between them and the changed files.',
        properties: {
            repo: REPO,
            base: s('The base ref.'),
            head: s('The head ref.'),
        },
        required: ['repo', 'base', 'head'],
    },
    // People
    {
        name: 'get_codeowners',
        description: 'Find the code owners of a path from the CODEOWNERS file.',
        properties: { repo: REPO, path: s('The file or folder path.') },
        required: ['repo', 'path'],
    },
    {
        name: 'get_oncall',
        description: 'Find who is on call for a team right now.',
        properties: { team: s('The team name.') },
        required: ['team'],
    },
    // Releases
    {
        name: 'list_releases',
        description:
            'List the releases of a repository with their tags and dates.',
        properties: { repo: REPO },
        required: ['repo'],
    },
    {
        name: 'get_release',
        description:
            'Get one release: its notes, assets and the commit it points at.',
        properties: { repo: REPO, tag: s('The release tag.') },
        required: ['repo', 'tag'],
    },
    {
        name: 'list_tags',
        description: 'List the tags of a repository.',
        properties: { repo: REPO },
        required: ['repo'],
    },
    // CI admin and misc
    {
        name: 'list_workflows',
        description:
            'List the GitHub Actions workflows of a repository and whether each is enabled.',
        properties: { repo: REPO },
        required: ['repo'],
    },
    {
        name: 'get_workflow_file',
        description: 'Read the YAML of a GitHub Actions workflow.',
        properties: {
            repo: REPO,
            workflow: s('The workflow file name or id.'),
        },
        required: ['repo', 'workflow'],
    },
    {
        name: 'rerun_failed_jobs',
        description: 'Rerun the failed jobs of a workflow run.',
        properties: { repo: REPO, run_id: n('The workflow run id.') },
        required: ['repo', 'run_id'],
    },
    {
        name: 'cancel_run',
        description: 'Cancel a workflow run that is still going.',
        properties: { repo: REPO, run_id: n('The workflow run id.') },
        required: ['repo', 'run_id'],
    },
    {
        name: 'list_dependabot_alerts',
        description: 'List open Dependabot security alerts of a repository.',
        properties: { repo: REPO },
        required: ['repo'],
    },
    {
        name: 'get_runner_status',
        description:
            'List the self-hosted runners of a repository, online or offline, with their labels.',
        properties: { repo: REPO },
        required: ['repo'],
    },
    {
        name: 'search_slack',
        description: 'Search team chat messages by text.',
        properties: { query: s('The text to find.') },
        required: ['query'],
    },
    {
        name: 'get_package_versions',
        description: 'List the published versions of an npm package.',
        properties: { package: s('The package name.') },
        required: ['package'],
    },
]
