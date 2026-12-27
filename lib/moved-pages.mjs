// @ts-check
/**
 * Guides that moved, from the old address to the new one. Add a line here when
 * a page goes away or gets another address. The server answers with a redirect
 * (next.config.mjs). A static host can't, so scripts/write-redirects.mjs
 * writes a small page at each old address that leads on.
 *
 * `:page(a|b)` in an old address stands for `a` and for `b`.
 *
 * @type {[from: string, to: string][]}
 */
export const MOVED_PAGES = [
  ['/guides/resources', '/guides/resources/glossary'],
  ['/guides/core/actors/using-actors', '/guides/core/actors/defining-actors'],
  ['/guides/operations/orchestrator/configuration', '/guides/deployment/configuration'],
  ['/guides/deployment/configuration/environments', '/guides/deployment/configuration'],
  ['/guides/deployment/cloud/operations', '/guides/deployment/cloud'],
  ['/guides/observability/debugging/replay', '/guides/core/journaling'],
  ['/guides/observability/debugging/:page(logs|scenarios)', '/guides/observability/debugging'],
  [
    '/guides/learning/data-engineers/:page(batch-processing|parallel-processing)',
    '/guides/use-cases/data-processing',
  ],
  [
    '/guides/use-cases/distributed-systems/:page(best-practices|multi-service-deployment)',
    '/guides/use-cases/distributed-systems',
  ],
  ['/guides/use-cases/distributed-systems/child-workflows', '/guides/patterns/parent-child'],
  [
    '/guides/observability/logging/:page(structured-logging|viewing-logs|aggregation)',
    '/guides/observability/logging',
  ],
  ['/guides/use-cases/distributed-systems/event-gates', '/guides/patterns/long-running'],
  ['/guides/use-cases/distributed-systems/saga-pattern', '/guides/patterns/saga'],
  [
    '/guides/patterns/parent-child/:page(best-practices|dynamic-spawning|error-handling|event-coordination|hierarchical|map-reduce)',
    '/guides/patterns/parent-child',
  ],
  [
    '/guides/use-cases/event-driven/:page(best-practices|order-processing|pattern-detection|stream-aggregation)',
    '/guides/use-cases/event-driven',
  ],
  ['/guides/use-cases/event-driven/stateful-actors', '/guides/core/actors'],
  [
    '/guides/use-cases/financial-workflows/:page(best-practices|fraud-detection|payment-processing|refund-processing|subscription-billing)',
    '/guides/use-cases/financial-workflows',
  ],
  [
    '/guides/use-cases/data-processing/:page(batch-processing|best-practices|data-validation|parallel-etl|scheduled-sync)',
    '/guides/use-cases/data-processing',
  ],
  ['/guides/core/journaling/replay-safety', '/guides/core/workflows/determinism'],
  ['/guides/core/journaling/:page(how-it-works|best-practices)', '/guides/core/journaling'],
  [
    '/guides/core/error-handling/:page(retry-compensation|resilience-patterns|dead-letter-queue|best-practices)',
    '/guides/core/error-handling',
  ],
  [
    '/guides/core/state-management/:page(basics|patterns|best-practices)',
    '/guides/core/state-management',
  ],
  ['/guides/use-cases/background-tasks/email-campaigns', '/guides/patterns/fan-out-fan-in'],
  ['/guides/use-cases/background-tasks/scheduled-jobs', '/guides/api/schedules'],
  ['/guides/use-cases/background-tasks/retry-backoff', '/guides/core/tasks/configuration'],
  [
    '/guides/use-cases/background-tasks/:page(best-practices|content-processing)',
    '/guides/use-cases/background-tasks',
  ],
  ['/guides/patterns/long-running/approvals', '/guides/core/events/patterns'],
  ['/guides/patterns/long-running/recurring-tasks', '/guides/api/schedules'],
  [
    '/guides/patterns/long-running/:page(best-practices|order-fulfillment|trial-management)',
    '/guides/patterns/long-running',
  ],
  [
    '/guides/patterns/saga/:page(coordinator|parallel|forward-recovery|event-driven|best-practices)',
    '/guides/patterns/saga',
  ],
  [
    '/guides/patterns/fan-out-fan-in/:page(best-practices|dynamic|nested|partial-failures|rate-limiting)',
    '/guides/patterns/fan-out-fan-in',
  ],
  ['/guides/operations/queue/:page(configuration|monitoring)', '/guides/operations/queue'],
  ['/guides/operations/queue/polling', '/guides/operations/workers'],
  [
    '/guides/operations/workers/:page(connectivity|scaling|operations)',
    '/guides/operations/workers',
  ],
  ['/guides/operations/storage/:page(caching|operations)', '/guides/operations/storage'],
  [
    '/guides/api/:page(best-practices|organizations|registry|system|tasks|users)',
    '/guides/api',
  ],
  [
    '/guides/observability/tracing/:page(best-practices|context-propagation|creating-spans)',
    '/guides/observability/tracing',
  ],
  ['/guides/operations/storage/redis', '/guides/operations/storage'],
]

/**
 * The same list with every old address written out.
 *
 * @returns {[from: string, to: string][]}
 */
export function movedPages() {
  return MOVED_PAGES.flatMap(([from, to]) => {
    const choice = from.match(/:\w+\(([^)]+)\)/)
    /** @type {string[]} */
    const sources = choice ? choice[1].split('|').map((page) => from.replace(choice[0], page)) : [from]
    return sources.map((source) => /** @type {[string, string]} */ ([source, to]))
  })
}
