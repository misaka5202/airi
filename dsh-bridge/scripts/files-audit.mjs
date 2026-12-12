/**
 * Checks that every module the bridge imports is actually packed.
 *
 * `npm pack` keeps only what `package.json` `files` names. A module added to
 * `index.js` without a `files` entry installs fine from a linked directory and
 * fails at boot from a tarball, with `ERR_MODULE_NOT_FOUND` on the first import.
 * This happened with `asr.js`, `observe.js`, `inner.js`, `timeline.js` and
 * `search.js`: the profile pinned a tarball, so the installed copy could not
 * start, and the difference stayed hidden because the install script copies the
 * loose files instead of the package.
 *
 * Usage: node scripts/files-audit.mjs
 */

import { readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = dirname(fileURLToPath(import.meta.url))
const ROOT = join(HERE, '..')

const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'))
const files = new Set(pkg.files ?? [])

/** Modules the entry points load with a relative path. */
function importedModules(names) {
  const found = new Set()
  for (const name of names) {
    let source
    try {
      source = readFileSync(join(ROOT, name), 'utf8')
    }
    catch {
      continue
    }
    for (const match of source.matchAll(/from '(\.\/[^']+?)'/gu))
      found.add(match[1].replace('./', ''))
  }
  return found
}

/** Whether `files` keeps this path: exact entry, or a `dir/*` glob's prefix. */
function packed(name) {
  if (files.has(name))
    return true
  for (const entry of files) {
    if (!entry.includes('*'))
      continue
    const prefix = entry.slice(0, entry.indexOf('*'))
    if (name.startsWith(prefix))
      return true
  }
  return false
}

const entries = ['index.js', 'client.js']
const missing = [...importedModules(entries)].filter(name => !packed(name))

if (missing.length > 0) {
  console.error(`files-audit: packed copy would miss ${missing.join(', ')}`)
  console.error('files-audit: add each module to package.json "files"')
  process.exit(1)
}

console.log(`files-audit: ${[...importedModules(entries)].length} imported modules are all in files`)
