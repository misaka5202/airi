/**
 * Build the browser half.
 *
 * The Harness client loader expects one file that calls
 * `window.__ModuleLoader__.load({ id, factory(require) })` and returns the
 * plugin object. esbuild bundles `src/client/index.jsx` as CommonJS with
 * `react` left external, then this script wraps the bundle in the loader
 * frame. Run with `npm run build`.
 */
import { build } from 'esbuild'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const root = join(here, '..')
const packageJson = JSON.parse(await readFile(join(root, 'package.json'), 'utf8'))

const result = await build({
  entryPoints: [join(root, 'src/client/index.jsx')],
  bundle: true,
  write: false,
  format: 'cjs',
  platform: 'browser',
  target: ['chrome110', 'firefox115', 'safari16'],
  external: ['react', 'react-dom'],
  jsx: 'transform',
  jsxFactory: 'React.createElement',
  jsxFragment: 'React.Fragment',
  legalComments: 'none',
  logLevel: 'warning',
})

const bundle = result.outputFiles[0].text
const body = bundle
  .split('\n')
  .map((line) => (line === '' ? line : `    ${line}`))
  .join('\n')

const wrapped = `window.__ModuleLoader__.load({
  id: ${JSON.stringify(packageJson.name)},
  factory(require) {
    const module = { exports: {} };
    const exports = module.exports;
${body}
    return module.exports.default;
  },
});
`

await mkdir(root, { recursive: true })
const target = join(root, 'client.js')
await writeFile(target, wrapped, 'utf8')
console.log(`built ${target} (${wrapped.length} bytes)`)
