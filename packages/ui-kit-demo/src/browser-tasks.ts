import { defineBrowserTasks } from '@alecsibilia/ui-kit/logic'

/**
 * The browser task table: heavy browser-only work, one chunk per task,
 * loaded the first time a model runs it (`runTask`). `workers` names the
 * worker scripts a task starts (`liveDemoUpgradeRank` is
 * `browser-tasks/live-demo-upgrade-rank.worker.ts`), so `ui-kit prerender`
 * writes each its own CSP.
 */
export const browserTasks = defineBrowserTasks({
    liveDemoUpgradeRank: {
        load: () =>
            import('./browser-tasks/live-demo-upgrade-rank.task.lazy.ts'),
        workers: { liveDemoUpgradeRank: { wasm: false } },
    },
})
