/**
 * Build the client half into `client.js`.
 *
 * The bundle is CommonJS with React external, wrapped in the loader frame the
 * Harness evaluates: the frame owns `require`, so the bundle reaches React
 * through the factory instead of bundling a second copy.
 *
 * Run with `node scripts/build-client.mjs`.
 */
import { execFileSync } from 'node:child_process'
import { existsSync, readdirSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = dirname(fileURLToPath(import.meta.url))
const ROOT = join(HERE, '..')
const ENTRY = join(ROOT, 'src', 'client', 'index.jsx')
const INTERMEDIATE = join(ROOT, '.client.bundle.cjs')
const OUT = join(ROOT, 'client.js')

/** esbuild ships with the AIRI checkout, so the bundle needs no dependency. */
function findEsbuild() {
  const store = join(ROOT, '..', 'node_modules', '.pnpm')
  if (existsSync(store)) {
    const hit = readdirSync(store).filter(name => name.startsWith('esbuild@')).sort().pop()
    if (hit) {
      const binary = join(store, hit, 'node_modules', 'esbuild', 'bin', 'esbuild')
      if (existsSync(binary))
        return binary
    }
  }
  return process.env.ESBUILD_BINARY
}

const esbuild = findEsbuild()
if (!esbuild)
  throw new Error('no esbuild binary found; set ESBUILD_BINARY')

const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'))

// The shipped `bin/esbuild` is a Node script with a shebang, which Windows
// cannot execute directly.
const args = [
  ENTRY,
  '--bundle',
  '--format=cjs',
  '--platform=browser',
  '--target=es2022',
  '--jsx=transform', // the loader hands us react, not react/jsx-runtime
  '--external:react',
  `--outfile=${INTERMEDIATE}`,
  '--log-level=warning',
]

// The shipped `bin/esbuild` is a Node script with a shebang, which Windows
// cannot execute directly.
execFileSync(process.execPath, [esbuild, ...args], { stdio: 'inherit' })

const bundle = readFileSync(INTERMEDIATE, 'utf8')
unlinkSync(INTERMEDIATE)

const header = `// Built from src/client/index.jsx by scripts/build-client.mjs. Do not edit.
window.__ModuleLoader__.load({
  id: ${JSON.stringify(pkg.name)},
  factory(require) {
    const module = { exports: {} }
    const exports = module.exports
`

const footer = `
    const panel = module.exports.default
    const label = module.exports.navLabel || 'AIRI bridge'
    return {
      inject: ['slots'],
      apply(ctx) {
        if (!ctx.slots || typeof ctx.slots.inject !== 'function' || typeof ctx.slots.register !== 'function') {
          console.error('[airi-bridge] slots service unavailable; settings section not registered')
          return
        }
        try {
          ctx.slots.inject('settings.section', () =>
            ctx.slots.register(
              { name: 'settings.section', id: 'airi-bridge', order: 26, label: () => label },
              panel,
            ),
          )
        }
        catch (error) {
          console.error('[airi-bridge] settings registration failed:', error)
        }
      },
    }
  },
})
`

writeFileSync(OUT, header + bundle + footer, 'utf8')
console.log(`built ${OUT}`)
