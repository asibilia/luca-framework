import { type CommitConfig } from '@alecsibilia/commit'

const config: CommitConfig = {
    types: [
        { value: 'feat', label: '✨ A new feature' },
        { value: 'fix', label: '🐛 A bug fix' },
        { value: 'docs', label: '📚 Documentation only changes' },
        {
            value: 'style',
            label: '💎 Changes that do not affect the meaning of the code',
        },
        {
            value: 'refactor',
            label: '📦 A code change that neither fixes a bug nor adds a feature',
        },
        { value: 'test', label: '🚨 Adding missing tests' },
        {
            value: 'chore',
            label: '♻️ Changes to the build process or auxiliary tools',
        },
    ],
    scopes: [
        { value: 'engine', label: 'Luca v1 engine (packages/engine)' },
        { value: 'walk', label: 'Luca Walk, the VS Code app (packages/walk)' },
        {
            value: 'ui-kit',
            label: 'The UI kit, its lint plugin and demo (packages/ui-kit*, packages/oxlint-plugin-ui-kit)',
        },
        { value: 'config', label: 'Configuration' },
        { value: 'docs', label: 'Documentation' },
        { value: 'repo', label: 'Repository & Tooling' },
    ],
    git: {
        auto_add_all: true,
        auto_push: false,
    },
}

export default config
