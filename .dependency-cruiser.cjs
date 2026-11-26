// Enforces the layer rules in ARCHITECTURE.md:
//   commands -> tasks -> actions -> adapter, never the other way round,
//   and nothing outside src/adapter imports Mineflayer.
// Run with: npm run lint:deps
const MINEFLAYER = '^node_modules/(mineflayer|mineflayer-pathfinder|prismarine-[a-z-]+|minecraft-protocol|minecraft-data|vec3)/'

module.exports = {
  forbidden: [
    {
      name: 'mineflayer-only-in-adapter',
      comment: 'Only src/adapter may import Mineflayer and its libraries.',
      severity: 'error',
      from: { path: '^src/', pathNot: '^src/adapter/' },
      to: { path: MINEFLAYER }
    },
    {
      name: 'commands-only-use-tasks',
      comment: 'Commands start and stop tasks. They never call actions or the adapter.',
      severity: 'error',
      from: { path: '^src/commands/' },
      to: { path: '^src/(actions|adapter)/' }
    },
    {
      name: 'tasks-not-commands',
      severity: 'error',
      from: { path: '^src/tasks/' },
      to: { path: '^src/commands/' }
    },
    {
      name: 'actions-not-tasks-or-commands',
      severity: 'error',
      from: { path: '^src/actions/' },
      to: { path: '^src/(tasks|commands)/' }
    },
    {
      name: 'adapter-is-the-bottom',
      comment: 'The adapter only depends on Mineflayer and its own types.',
      severity: 'error',
      from: { path: '^src/adapter/' },
      to: { path: '^src/(commands|tasks|actions|layout|events|context|config)' }
    },
    {
      name: 'shared-folders-stay-independent',
      comment: 'layout/ and events/ can be used by anyone, so they use no layer above the adapter types.',
      severity: 'error',
      from: { path: '^src/(layout|events)/' },
      to: { path: '^src/(commands|tasks|actions)/' }
    },
    {
      name: 'no-circular',
      severity: 'error',
      from: {},
      to: { circular: true }
    }
  ],
  options: {
    doNotFollow: { path: 'node_modules' },
    tsPreCompilationDeps: true,
    tsConfig: { fileName: 'tsconfig.json' }
  }
}
