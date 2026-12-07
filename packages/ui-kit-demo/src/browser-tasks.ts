import { defineBrowserTasks } from '@alecsibilia/ui-kit/logic'

/**
 * The browser task table: heavy browser-only work, one chunk per task,
 * loaded the first time a model runs it (`runTask`).
 */
export const browserTasks = defineBrowserTasks({
    liveDemoUpgradeRank: {
        load: () =>
            import('./browser-tasks/live-demo-upgrade-rank.task.lazy.ts'),
    },
})
