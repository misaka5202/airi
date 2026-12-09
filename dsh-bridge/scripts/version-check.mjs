/**
 * Reports whether the installed copy of this bundle matches the repository.
 *
 * The bridge runs inside the Harness process. Replacing files in the profile's
 * node_modules does not reload it, so a run can keep answering from code from
 * several versions ago. Printing both versions at check time is the cheapest
 * way to notice that before a test result is trusted.
 */

import { readFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'

const here = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'))
const installedPath = join(homedir(), '.dsh', 'profiles', 'desktop', 'node_modules', '@airi-dsh', 'bridge', 'package.json')

let installed = null
try {
  installed = JSON.parse(readFileSync(installedPath, 'utf8'))
}
catch {}

if (installed === null) {
  console.log(`version-check: repository ${here.version}, no installed copy at ${installedPath}`)
  process.exit(0)
}

if (installed.version === here.version) {
  console.log(`version-check: repository and installed copy are both ${here.version}`)
  process.exit(0)
}

console.warn(`version-check: repository ${here.version}, installed ${installed.version} — restart the Harness after copying the files`)
process.exit(process.env.STRICT === '1' ? 1 : 0)
