// @ts-check

// Where the site is served. Default: https://orcher.io/docs. Set
// NEXT_PUBLIC_BASE_PATH="" to serve from the root (e.g. docs.orcher.io).
// Both are inlined at build time, so set them before `next build`.
const basePath = process.env.NEXT_PUBLIC_BASE_PATH ?? "/docs";
const staticExport = process.env.NEXT_OUTPUT === "export";

/** @type {import('next').NextConfig} */
const nextConfig = {
  basePath,
  // The Docker image runs the self-contained server from `.next/standalone`;
  // `next start` (e.g. a Render Node service) uses the regular output.
  // NEXT_OUTPUT=export writes a static site to `out/`, for a static host
  // (e.g. GitHub Pages at docs.orcher.io): every page is listed at build
  // time, so nothing needs a server.
  output: staticExport
    ? "export"
    : process.env.NEXT_OUTPUT === "standalone"
      ? "standalone"
      : undefined,
  // A static host serves `/guides/x/index.html` for `/guides/x/`.
  trailingSlash: staticExport,
  images: {
    dangerouslyAllowSVG: false,
    // There is no image optimizer without a server.
    unoptimized: staticExport,
  },
  // Guides and code samples are read from disk at request time; make sure the
  // standalone server bundle carries them.
  outputFileTracingIncludes: {
    "/**": ["./content/**/*", "./samples/**/*.{rs,ts,py,toml,json}"],
  },
  transpilePackages: ["ui", "ui-patterns", "common", "icons", "next-mdx-remote"],
  // Headers and redirects need a server; a static host sets its own.
  ...(staticExport ? {} : { headers, redirects }),
};

/** Response headers, served by `next start` and the standalone server. */
async function headers() {
  return [
    {
      source: "/:path*",
      headers: [{ key: "X-Frame-Options", value: "DENY" }],
    },
  ];
}

/** Pages that moved, and `/` to the base path when there is one. */
async function redirects() {
  const moved = [
    {
      source: "/guides/resources",
      destination: "/guides/resources/glossary",
      permanent: true,
    },
    {
      source: "/guides/core/actors/using-actors",
      destination: "/guides/core/actors/defining-actors",
      permanent: true,
    },
    {
      source: "/guides/operations/orchestrator/configuration",
      destination: "/guides/deployment/configuration",
      permanent: true,
    },
    {
      source: "/guides/deployment/configuration/environments",
      destination: "/guides/deployment/configuration",
      permanent: true,
    },
    {
      source: "/guides/deployment/cloud/operations",
      destination: "/guides/deployment/cloud",
      permanent: true,
    },
    {
      source: "/guides/observability/debugging/replay",
      destination: "/guides/core/journaling",
      permanent: true,
    },
    {
      source: "/guides/observability/debugging/:page(logs|scenarios)",
      destination: "/guides/observability/debugging",
      permanent: true,
    },
    {
      source: "/guides/learning/data-engineers/:page(batch-processing|parallel-processing)",
      destination: "/guides/use-cases/data-processing",
      permanent: true,
    },
    {
      source: "/guides/use-cases/distributed-systems/:page(best-practices|multi-service-deployment)",
      destination: "/guides/use-cases/distributed-systems",
      permanent: true,
    },
    {
      source: "/guides/use-cases/distributed-systems/child-workflows",
      destination: "/guides/patterns/parent-child",
      permanent: true,
    },
    {
      source: "/guides/observability/logging/:page(structured-logging|viewing-logs|aggregation)",
      destination: "/guides/observability/logging",
      permanent: true,
    },
    {
      source: "/guides/use-cases/distributed-systems/event-gates",
      destination: "/guides/patterns/long-running",
      permanent: true,
    },
    {
      source: "/guides/use-cases/distributed-systems/saga-pattern",
      destination: "/guides/patterns/saga",
      permanent: true,
    },
    {
      source:
        "/guides/patterns/parent-child/:page(best-practices|dynamic-spawning|error-handling|event-coordination|hierarchical|map-reduce)",
      destination: "/guides/patterns/parent-child",
      permanent: true,
    },
    {
      source:
        "/guides/use-cases/event-driven/:page(best-practices|order-processing|pattern-detection|stream-aggregation)",
      destination: "/guides/use-cases/event-driven",
      permanent: true,
    },
    {
      source: "/guides/use-cases/event-driven/stateful-actors",
      destination: "/guides/core/actors",
      permanent: true,
    },
    {
      source:
        "/guides/use-cases/financial-workflows/:page(best-practices|fraud-detection|payment-processing|refund-processing|subscription-billing)",
      destination: "/guides/use-cases/financial-workflows",
      permanent: true,
    },
    {
      source:
        "/guides/use-cases/data-processing/:page(batch-processing|best-practices|data-validation|parallel-etl|scheduled-sync)",
      destination: "/guides/use-cases/data-processing",
      permanent: true,
    },
    {
      source: "/guides/core/journaling/replay-safety",
      destination: "/guides/core/workflows/determinism",
      permanent: true,
    },
    {
      source: "/guides/core/journaling/:page(how-it-works|best-practices)",
      destination: "/guides/core/journaling",
      permanent: true,
    },
    {
      source:
        "/guides/core/error-handling/:page(retry-compensation|resilience-patterns|dead-letter-queue|best-practices)",
      destination: "/guides/core/error-handling",
      permanent: true,
    },
    {
      source: "/guides/core/state-management/:page(basics|patterns|best-practices)",
      destination: "/guides/core/state-management",
      permanent: true,
    },
    {
      source: "/guides/use-cases/background-tasks/email-campaigns",
      destination: "/guides/patterns/fan-out-fan-in",
      permanent: true,
    },
    {
      source: "/guides/use-cases/background-tasks/scheduled-jobs",
      destination: "/guides/api/schedules",
      permanent: true,
    },
    {
      source: "/guides/use-cases/background-tasks/retry-backoff",
      destination: "/guides/core/tasks/configuration",
      permanent: true,
    },
    {
      source: "/guides/use-cases/background-tasks/:page(best-practices|content-processing)",
      destination: "/guides/use-cases/background-tasks",
      permanent: true,
    },
    {
      source: "/guides/patterns/long-running/approvals",
      destination: "/guides/core/events/patterns",
      permanent: true,
    },
    {
      source: "/guides/patterns/long-running/recurring-tasks",
      destination: "/guides/api/schedules",
      permanent: true,
    },
    {
      source:
        "/guides/patterns/long-running/:page(best-practices|order-fulfillment|trial-management)",
      destination: "/guides/patterns/long-running",
      permanent: true,
    },
    {
      source:
        "/guides/patterns/saga/:page(coordinator|parallel|forward-recovery|event-driven|best-practices)",
      destination: "/guides/patterns/saga",
      permanent: true,
    },
    {
      source:
        "/guides/patterns/fan-out-fan-in/:page(best-practices|dynamic|nested|partial-failures|rate-limiting)",
      destination: "/guides/patterns/fan-out-fan-in",
      permanent: true,
    },
    {
      source: "/guides/operations/queue/:page(configuration|monitoring)",
      destination: "/guides/operations/queue",
      permanent: true,
    },
    {
      source: "/guides/operations/queue/polling",
      destination: "/guides/operations/workers",
      permanent: true,
    },
    {
      source: "/guides/operations/workers/:page(connectivity|scaling|operations)",
      destination: "/guides/operations/workers",
      permanent: true,
    },
    {
      source: "/guides/operations/storage/:page(caching|operations)",
      destination: "/guides/operations/storage",
      permanent: true,
    },
  ];
  return basePath
    ? [
        ...moved,
        { source: "/", destination: basePath, basePath: false, permanent: false },
      ]
    : moved;
}

export default nextConfig;
