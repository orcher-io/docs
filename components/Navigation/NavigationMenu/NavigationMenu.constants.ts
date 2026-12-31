// Derived from https://github.com/supabase/supabase; modified by The Orcher Authors. See NOTICE.
import type { GlobalMenuItems, NavMenuConstant } from '../Navigation.types'

export const GLOBAL_MENU_ITEMS: GlobalMenuItems = [
  [
    {
      label: 'Getting Started',
      icon: 'getting-started',
      href: '/guides/getting-started',
      level: 'gettingstarted',
    },
  ],
  [
    {
      label: 'Guides',
      menuItems: [
        [
          { label: 'Core Features' },
          {
            label: 'Guides Overview',
            icon: 'getting-started',
            description: 'All topics on one page',
            href: '/guides' as `/${string}`,
            level: 'guides',
          },
          {
            label: 'Understanding Orcher',
            icon: 'getting-started',
            description: 'What it does, and the words it uses',
            href: '/guides/core/understanding' as `/${string}`,
            level: 'core',
          },
          {
            label: 'Building Workflows',
            icon: 'edge-functions',
            description: 'Steps that survive crashes and restarts',
            href: '/guides/core/workflows' as `/${string}`,
            level: 'core',
          },
          {
            label: 'Defining Tasks',
            icon: 'functions',
            description: 'Work that is repeated until it succeeds',
            href: '/guides/core/tasks' as `/${string}`,
            level: 'core',
          },
          {
            label: 'Automatic Journaling',
            icon: 'database',
            description: 'What is written down for each run',
            href: '/guides/core/journaling' as `/${string}`,
            level: 'core',
          },
          {
            label: 'Managing State',
            icon: 'storage',
            description: 'Keep, read and change values',
            href: '/guides/core/state-management' as `/${string}`,
            level: 'core',
          },
          {
            label: 'Handling Events',
            icon: 'realtime',
            description: 'Wait for people and other systems',
            href: '/guides/core/events' as `/${string}`,
            level: 'core',
          },
          {
            label: 'Dealing with Errors',
            icon: 'troubleshooting',
            description: 'What happens when something fails',
            href: '/guides/core/error-handling' as `/${string}`,
            level: 'core',
          },
        ],
        [
          { label: 'Developer Patterns' },
          {
            label: 'Patterns Overview',
            icon: 'edge-functions',
            description: 'Which pattern fits your problem',
            href: '/guides/patterns' as `/${string}`,
            level: 'guides',
          },
          {
            label: 'Parent-Child Orchestration',
            icon: 'edge-functions',
            description: 'Let one workflow start others',
            href: '/guides/patterns/parent-child' as `/${string}`,
            level: 'guides',
          },
          {
            label: 'Saga & Compensation',
            icon: 'troubleshooting',
            description: 'Undo finished steps when one fails',
            href: '/guides/patterns/saga' as `/${string}`,
            level: 'guides',
          },
          {
            label: 'Fan-Out/Fan-In',
            icon: 'queues',
            description: 'Do many things at the same time',
            href: '/guides/patterns/fan-out-fan-in' as `/${string}`,
            level: 'guides',
          },
          {
            label: 'Long-Running Processes',
            icon: 'cron',
            description: 'Processes that take days or weeks',
            href: '/guides/patterns/long-running' as `/${string}`,
            level: 'guides',
          },
        ],

        [
          { label: 'Learning Paths' },
          {
            label: 'Data Engineers',
            icon: 'database',
            description: 'Pipelines that never load a batch twice',
            href: '/guides/learning/data-engineers' as `/${string}`,
            level: 'guides',
          },
          {
            label: 'Backend Engineers',
            icon: 'edge-functions',
            description: 'Backends that finish what they start',
            href: '/guides/learning/backend-engineers' as `/${string}`,
            level: 'guides',
          },
          {
            label: 'Platform Engineers',
            icon: 'platform',
            description: 'Run Orcher for your developers',
            href: '/guides/learning/platform-engineers' as `/${string}`,
            level: 'guides',
          },
        ],

      ],
    },
  ],
  [
    {
      label: 'Reference',
      menuItems: [
        [
          { label: 'SDK Documentation' },
          {
            label: 'SDK Overview',
            icon: 'code',
            description: 'Compare the five languages',
            href: '/guides/sdk' as `/${string}`,
            level: 'guides',
          },
          {
            label: 'Rust SDK',
            icon: 'code',
            description: 'Async Rust with typed tasks',
            href: '/guides/sdk/rust' as `/${string}`,
            level: 'guides',
          },
          {
            label: 'TypeScript SDK',
            icon: 'reference-javascript',
            description: 'For Node.js',
            href: '/guides/sdk/typescript' as `/${string}`,
            level: 'reference_typescript',
            },
          {
            label: 'Python SDK',
            icon: 'reference-python',
            description: 'Async functions and decorators',
            href: '/guides/sdk/python' as `/${string}`,
            level: 'guides',
            },
          {
            label: 'Go SDK',
            icon: 'code',
            description: 'Plain Go functions',
            href: '/guides/sdk/go' as `/${string}`,
            level: 'guides',
          },
          {
            label: 'Java SDK',
            icon: 'code',
            description: 'For Java 21 and later',
            href: '/guides/sdk/java' as `/${string}`,
            level: 'guides',
          },
        ],
        [
          { label: 'API & CLI' },
          {
            label: 'REST API',
            icon: 'rest',
            description: 'Start and control workflows over HTTP',
            href: '/guides/api' as `/${string}`,
            level: 'api',
          },
          {
            label: 'Command-Line Interface',
            icon: 'reference-cli',
            description: 'Work with runs from your terminal',
            href: '/guides/sdk/cli' as `/${string}`,
            level: 'cli',
          },
          {
            label: 'Configuration Reference',
            icon: 'telemetry',
            description: 'Every setting of the engine',
            href: '/guides/deployment/configuration' as `/${string}`,
            level: 'deployment',
          },
        ],
      ],
    },
  ],
  [
    {
      label: 'Operations',
      menuItems: [
        [
          { label: 'Running Orcher' },
          {
            label: 'Orchestrator Server',
            icon: 'platform',
            description: 'What the engine does and decides',
            href: '/guides/operations/orchestrator' as `/${string}`,
            level: 'operations',
          },
          {
            label: 'Worker Management',
            icon: 'edge-functions',
            description: 'Release code and handle busy hours',
            href: '/guides/operations/workers' as `/${string}`,
            level: 'operations',
          },
          {
            label: 'Queue Configuration',
            icon: 'queues',
            description: 'Send work to the right machines',
            href: '/guides/operations/queue' as `/${string}`,
            level: 'operations',
          },
          {
            label: 'Storage Setup',
            icon: 'storage',
            description: 'Size, clean-up and connections',
            href: '/guides/operations/storage' as `/${string}`,
            level: 'operations',
          },
        ],
        [
          { label: 'Observability' },
          {
            label: 'Metrics & Monitoring',
            icon: 'telemetry',
            description: 'Numbers and alerts with Prometheus',
            href: '/guides/observability/metrics' as `/${string}`,
            level: 'observability',
          },
          {
            label: 'Logging',
            icon: 'troubleshooting',
            description: 'Follow one run through your logs',
            href: '/guides/observability/logging' as `/${string}`,
            level: 'observability',
          },
          {
            label: 'Tracing',
            icon: 'telemetry',
            description: 'Spans with OpenTelemetry',
            href: '/guides/observability/tracing' as `/${string}`,
            level: 'observability',
          },
          {
            label: 'Debugging Workflows',
            icon: 'troubleshooting',
            description: 'Find out what happened to a run',
            href: '/guides/observability/debugging' as `/${string}`,
            level: 'observability',
          },
        ],
        [
          { label: 'Production Deployment' },
          {
            label: 'Docker Containers',
            icon: 'self-hosting',
            description: 'The engine with PostgreSQL',
            href: '/guides/deployment/docker' as `/${string}`,
            level: 'deployment',
          },
          {
            label: 'Kubernetes Clusters',
            icon: 'platform',
            description: 'Three engines as one cluster',
            href: '/guides/deployment/kubernetes' as `/${string}`,
            level: 'deployment',
          },
          {
            label: 'Cloud Platforms',
            icon: 'integrations',
            description: 'AWS, Google Cloud and Azure',
            href: '/guides/deployment/cloud' as `/${string}`,
            level: 'deployment',
          },
          {
            label: 'Configuration Guide',
            icon: 'telemetry',
            description: 'Every setting of the engine',
            href: '/guides/deployment/configuration' as `/${string}`,
            level: 'deployment',
          },
        ],
      ],
    },
  ],
]

export const gettingstarted: NavMenuConstant = {
  icon: 'getting-started',
  title: 'Getting Started',
  url: '/guides/getting-started',
  items: [
    { name: 'Overview', url: '/guides/getting-started' },
    { name: 'Features', url: '/guides/getting-started/features' },
    { name: 'Architecture', url: '/guides/getting-started/architecture' },
    { name: 'Quickstart', url: '/guides/getting-started/quickstart' },
    {
      name: 'Use Cases',
      items: [
        {
          name: 'Data Pipelines',
          url: '/guides/use-cases/data-processing',
        },
        {
          name: 'Payment Workflows',
          url: '/guides/use-cases/financial-workflows',
        },
        {
          name: 'Service Orchestration',
          url: '/guides/use-cases/distributed-systems',
        },
        {
          name: 'Background Jobs',
          url: '/guides/use-cases/background-tasks',
        },
        {
          name: 'Event Processing',
          url: '/guides/use-cases/event-driven',
        },
        { name: 'AI Agents', url: '/guides/use-cases/ai-agents' },
      ],
    },
    {
      name: 'Learning Paths',
      items: [
        {
          name: 'For Data Engineers',
          url: '/guides/learning/data-engineers',
          items: [
            { name: 'Overview', url: '/guides/learning/data-engineers' },
            { name: 'Import a File', url: '/guides/learning/data-engineers/etl-pipelines' },
            { name: 'Production', url: '/guides/learning/data-engineers/production' },
          ],
        },
        {
          name: 'For Backend Engineers',
          url: '/guides/learning/backend-engineers',
          items: [
            { name: 'Overview', url: '/guides/learning/backend-engineers' },
            { name: 'Core Concepts', url: '/guides/learning/backend-engineers/core-concepts' },
            { name: 'Building Patterns', url: '/guides/learning/backend-engineers/building-patterns' },
            { name: 'Distributed Systems', url: '/guides/learning/backend-engineers/distributed-systems' },
            { name: 'Production', url: '/guides/learning/backend-engineers/production' },
          ],
        },
        {
          name: 'For Platform Engineers',
          url: '/guides/learning/platform-engineers',
          items: [
            { name: 'Overview', url: '/guides/learning/platform-engineers' },
            { name: 'Understanding', url: '/guides/learning/platform-engineers/understanding' },
            { name: 'Deploying', url: '/guides/learning/platform-engineers/deploying' },
            { name: 'Scaling', url: '/guides/learning/platform-engineers/scaling' },
            { name: 'Operating', url: '/guides/learning/platform-engineers/operating' },
          ],
        },
      ],
    },
  ],
}

export const developerGuides: NavMenuConstant = {
  icon: 'edge-functions',
  title: 'Guides',
  url: '/guides',
  items: [
    { name: 'Overview', url: '/guides' },
    { name: 'Glossary', url: '/guides/resources/glossary' },
    {
      name: 'Core Features',
      items: [
        { name: 'Understanding Orcher', url: '/guides/core/understanding' },
        { name: 'Guarantees', url: '/guides/core/guarantees' },
        { name: 'Compatibility and Support', url: '/guides/core/compatibility' },
        {
          name: 'Building Workflows',
          url: '/guides/core/workflows',
          items: [
            { name: 'Overview', url: '/guides/core/workflows' },
            { name: 'Getting Started', url: '/guides/core/workflows/getting-started' },
            { name: 'Determinism', url: '/guides/core/workflows/determinism' },
            { name: 'Patterns', url: '/guides/core/workflows/patterns' },
            { name: 'Lifecycle', url: '/guides/core/workflows/lifecycle' },
            { name: 'Best Practices', url: '/guides/core/workflows/best-practices' },
          ],
        },
        {
          name: 'Defining Tasks',
          url: '/guides/core/tasks',
          items: [
            { name: 'Overview', url: '/guides/core/tasks' },
            { name: 'Getting Started', url: '/guides/core/tasks/getting-started' },
            { name: 'Configuration', url: '/guides/core/tasks/configuration' },
            { name: 'Rate Limits', url: '/guides/core/tasks/rate-limits' },
            { name: 'Streams and Usage', url: '/guides/core/tasks/streams' },
            { name: 'Idempotency', url: '/guides/core/tasks/idempotency' },
            { name: 'Testing', url: '/guides/core/tasks/testing' },
            { name: 'Best Practices', url: '/guides/core/tasks/best-practices' },
          ],
        },
        {
          name: 'Automatic Journaling',
          url: '/guides/core/journaling',
          items: [
            { name: 'Overview', url: '/guides/core/journaling' },
            { name: 'Versioning', url: '/guides/core/journaling/versioning' },
          ],
        },
        {
          name: 'Managing State',
          url: '/guides/core/state-management',
        },
        {
          name: 'Actors',
          url: '/guides/core/actors',
          items: [
            { name: 'Overview', url: '/guides/core/actors' },
            { name: 'State and Calls', url: '/guides/core/actors/defining-actors' },
          ],
        },
        {
          name: 'Handling Events',
          url: '/guides/core/events',
          items: [
            { name: 'Overview', url: '/guides/core/events' },
            { name: 'Receiving Events', url: '/guides/core/events/receiving-events' },
            { name: 'Sending Events', url: '/guides/core/events/sending-events' },
            { name: 'Patterns', url: '/guides/core/events/patterns' },
            { name: 'Best Practices', url: '/guides/core/events/best-practices' },
          ],
        },
        {
          name: 'Dealing with Errors',
          url: '/guides/core/error-handling',
          items: [
            { name: 'Overview', url: '/guides/core/error-handling' },
            { name: 'Error Codes', url: '/guides/core/error-handling/error-codes' },
          ],
        },
      ],
    },
    {
      name: 'Developer Patterns',
      items: [
        { name: 'Overview', url: '/guides/patterns' },
        { name: 'Parent-Child Orchestration', url: '/guides/patterns/parent-child' },
        { name: 'Saga & Compensation', url: '/guides/patterns/saga' },
        { name: 'Fan-Out/Fan-In', url: '/guides/patterns/fan-out-fan-in' },
        {
          name: 'Long-Running Processes',
          url: '/guides/patterns/long-running',
        },
      ],
    },

  ],
}

export const sdkDocumentation: NavMenuConstant = {
  icon: 'reference-javascript',
  title: 'Reference',
  url: '/guides/sdk',
  items: [
    { name: 'Overview', url: '/guides/sdk' },
    {
      name: 'SDK Documentation',
      items: [
        {
          name: 'Rust SDK',
          url: '/guides/sdk/rust',
          items: [
            { name: 'Overview', url: '/guides/sdk/rust' },
            { name: 'Workflows', url: '/guides/sdk/rust/workflows' },
            { name: 'Tasks', url: '/guides/sdk/rust/tasks' },
            { name: 'Client API', url: '/guides/sdk/rust/client' },
            { name: 'Worker', url: '/guides/sdk/rust/worker' },
            { name: 'Sessions', url: '/guides/sdk/rust/sessions' },
            { name: 'Actors', url: '/guides/sdk/rust/actors' },
            { name: 'Testing', url: '/guides/sdk/rust/testing' },
            { name: 'Patterns', url: '/guides/sdk/rust/patterns' },
          ],
        },
        {
          name: 'TypeScript SDK',
          url: '/guides/sdk/typescript',
          items: [
            { name: 'Overview', url: '/guides/sdk/typescript' },
            { name: 'Workflows', url: '/guides/sdk/typescript/workflows' },
            { name: 'Tasks', url: '/guides/sdk/typescript/tasks' },
            { name: 'Client API', url: '/guides/sdk/typescript/client' },
            { name: 'Worker', url: '/guides/sdk/typescript/worker' },
            { name: 'Sessions', url: '/guides/sdk/typescript/sessions' },
            { name: 'Actors', url: '/guides/sdk/typescript/actors' },
            { name: 'Testing', url: '/guides/sdk/typescript/testing' },
            { name: 'Patterns', url: '/guides/sdk/typescript/patterns' },
          ],
        },
        {
          name: 'Python SDK',
          url: '/guides/sdk/python',
          items: [
            { name: 'Overview', url: '/guides/sdk/python' },
            { name: 'Workflows', url: '/guides/sdk/python/workflows' },
            { name: 'Tasks', url: '/guides/sdk/python/tasks' },
            { name: 'Client API', url: '/guides/sdk/python/client' },
            { name: 'Worker', url: '/guides/sdk/python/worker' },
            { name: 'Sessions', url: '/guides/sdk/python/sessions' },
            { name: 'Actors', url: '/guides/sdk/python/actors' },
            { name: 'Testing', url: '/guides/sdk/python/testing' },
            { name: 'Patterns', url: '/guides/sdk/python/patterns' },
          ],
        },
        {
          name: 'Go SDK',
          url: '/guides/sdk/go',
          items: [
            { name: 'Overview', url: '/guides/sdk/go' },
            { name: 'Workflows', url: '/guides/sdk/go/workflows' },
            { name: 'Tasks', url: '/guides/sdk/go/tasks' },
            { name: 'Client API', url: '/guides/sdk/go/client' },
            { name: 'Worker', url: '/guides/sdk/go/worker' },
            { name: 'Logs, Metrics and Traces', url: '/guides/sdk/go/observability' },
            { name: 'Sessions', url: '/guides/sdk/go/sessions' },
            { name: 'Actors', url: '/guides/sdk/go/actors' },
            { name: 'Testing', url: '/guides/sdk/go/testing' },
            { name: 'Patterns', url: '/guides/sdk/go/patterns' },
          ],
        },
        {
          name: 'Java SDK',
          url: '/guides/sdk/java',
          items: [
            { name: 'Overview', url: '/guides/sdk/java' },
            { name: 'Workflows', url: '/guides/sdk/java/workflows' },
            { name: 'Tasks', url: '/guides/sdk/java/tasks' },
            { name: 'Client API', url: '/guides/sdk/java/client' },
            { name: 'Worker', url: '/guides/sdk/java/worker' },
            { name: 'Logs, Metrics and Traces', url: '/guides/sdk/java/observability' },
            { name: 'Sessions', url: '/guides/sdk/java/sessions' },
            { name: 'Actors', url: '/guides/sdk/java/actors' },
            { name: 'Testing', url: '/guides/sdk/java/testing' },
            { name: 'Patterns', url: '/guides/sdk/java/patterns' },
          ],
        },
      ],
    },
    {
      name: 'API & CLI',
      items: [
        {
          name: 'REST API',
          url: '/guides/api',
          items: [
            { name: 'Overview', url: '/guides/api' },
            { name: 'Authentication', url: '/guides/api/authentication' },
            { name: 'Workflows', url: '/guides/api/workflows' },
            { name: 'Batch Operations', url: '/guides/api/batch-operations' },
            { name: 'Schedules', url: '/guides/api/schedules' },
            { name: 'Queues & Workers', url: '/guides/api/task-queues' },
            { name: 'Namespaces', url: '/guides/api/namespaces' },
            { name: 'Health & System', url: '/guides/api/health' },
            { name: 'Errors & Limits', url: '/guides/api/errors-and-limits' },
          ],
        },
        {
          name: 'Command-Line Interface',
          url: '/guides/sdk/cli',
          items: [
            { name: 'Overview', url: '/guides/sdk/cli' },
            { name: 'Project & Dev', url: '/guides/sdk/cli/project' },
            { name: 'Workflows', url: '/guides/sdk/cli/workflows' },
            { name: 'Infrastructure', url: '/guides/sdk/cli/infrastructure' },
            { name: 'Configuration', url: '/guides/sdk/cli/configuration' },
            { name: 'Examples', url: '/guides/sdk/cli/examples' },
          ],
        },
        { name: 'Configuration Reference', url: '/guides/deployment/configuration' },
      ],
    },
  ],
}

export const operations: NavMenuConstant = {
  icon: 'platform',
  title: 'Operations',
  url: '/guides/operations/orchestrator',
  items: [
    { name: 'Security', url: '/guides/security' },
    { name: 'Payload Encryption', url: '/guides/security/payload-encryption' },
    {
      name: 'Running Orcher',
      items: [
        {
          name: 'Orchestrator Server',
          url: '/guides/operations/orchestrator',
          items: [
            { name: 'What the Engine Does', url: '/guides/operations/orchestrator' },
            { name: 'Settings', url: '/guides/deployment/configuration' },
            { name: 'Without Docker', url: '/guides/operations/orchestrator/deployment' },
            { name: 'Several Engines', url: '/guides/operations/orchestrator/high-availability' },
            { name: 'Upgrade, Roll Back and Restore', url: '/guides/operations/orchestrator/upgrades' },
            { name: 'Keep the Engine Healthy', url: '/guides/operations/orchestrator/monitoring' },
          ],
        },
        {
          name: 'Worker Management',
          url: '/guides/operations/workers',
          items: [
            { name: 'Run Workers in Production', url: '/guides/operations/workers' },
            { name: 'Create a Worker', url: '/guides/operations/workers/creating-a-worker' },
          ],
        },
        {
          name: 'Queue Configuration',
          url: '/guides/operations/queue',
          items: [{ name: 'Overview', url: '/guides/operations/queue' }],
        },
        {
          name: 'Storage Setup',
          url: '/guides/operations/storage',
          items: [
            { name: 'Overview', url: '/guides/operations/storage' },
          ],
        },
      ],
    },
    {
      name: 'Observability',
      items: [
        {
          name: 'Metrics & Monitoring',
          url: '/guides/observability/metrics',
          items: [
            { name: 'Overview', url: '/guides/observability/metrics' },
            { name: 'Metric Reference', url: '/guides/observability/metrics/reference' },
            { name: 'Prometheus', url: '/guides/observability/metrics/prometheus' },
            { name: 'Alerting', url: '/guides/observability/metrics/alerting' },
          ],
        },
        {
          name: 'Logging',
          url: '/guides/observability/logging',
          items: [{ name: 'Overview', url: '/guides/observability/logging' }],
        },
        {
          name: 'Tracing',
          url: '/guides/observability/tracing',
          items: [{ name: 'Overview', url: '/guides/observability/tracing' }],
        },
        {
          name: 'Debugging Workflows',
          url: '/guides/observability/debugging',
          items: [{ name: 'Overview', url: '/guides/observability/debugging' }],
        },
      ],
    },
    {
      name: 'Production Deployment',
      items: [
        {
          name: 'Docker Containers',
          url: '/guides/deployment/docker',
          items: [
            { name: 'Overview', url: '/guides/deployment/docker' },
            { name: 'Configuration', url: '/guides/deployment/docker/configuration' },
            { name: 'Production', url: '/guides/deployment/docker/production' },
            { name: 'Troubleshooting', url: '/guides/deployment/docker/troubleshooting' },
          ],
        },
        {
          name: 'Kubernetes Clusters',
          url: '/guides/deployment/kubernetes',
          items: [
            { name: 'Overview', url: '/guides/deployment/kubernetes' },
            { name: 'Install with Helm', url: '/guides/deployment/kubernetes/helm' },
            { name: 'Helm Values', url: '/guides/deployment/kubernetes/helm-values' },
            { name: 'PostgreSQL', url: '/guides/deployment/kubernetes/postgres' },
            { name: 'Manifests', url: '/guides/deployment/kubernetes/manifests' },
            { name: 'Autoscaling', url: '/guides/deployment/kubernetes/autoscaling' },
            { name: 'Production', url: '/guides/deployment/kubernetes/production' },
          ],
        },
        {
          name: 'Cloud Platforms',
          url: '/guides/deployment/cloud',
          items: [
            { name: 'Overview', url: '/guides/deployment/cloud' },
            { name: 'Managed Databases', url: '/guides/deployment/cloud/managed-databases' },
            { name: 'AWS, Google Cloud, Azure', url: '/guides/deployment/cloud/providers' },
          ],
        },
        {
          name: 'Configuration Guide',
          url: '/guides/deployment/configuration',
          items: [
            { name: 'Overview', url: '/guides/deployment/configuration' },
            { name: 'File Reference', url: '/guides/deployment/configuration/toml-reference' },
          ],
        },
      ],
    },
  ],
}

export const local_development: NavMenuConstant = {
  icon: 'dev-cli',
  title: 'Local Dev / CLI',
  url: '/guides/local-development',
  items: [
    { name: 'Overview', url: '/guides/local-development' },
    {
      name: 'Local development',
      url: undefined,
      items: [
        { name: 'Getting started', url: '/guides/local-development/getting-started' },
        {
          name: 'Workflow development',
          url: '/guides/local-development/workflow-development' as `/${string}`,
        },
        {
          name: 'Testing workflows',
          url: '/guides/local-development/testing-workflows' as `/${string}`,
        },
        {
          name: 'Configuration',
          url: '/guides/local-development/configuration' as `/${string}`,
        },
        {
          name: 'Debugging workflows',
          url: '/guides/local-development/debugging-workflows' as `/${string}`,
        },
      ],
    },
    {
      name: 'CLI',
      url: undefined,
      items: [{ name: 'CLI reference', url: '/guides/sdk/cli' }],
    },
  ],
}

