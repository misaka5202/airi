/** A small ring of events with timestamps, so a freeze can be read back. */
const entries = []
let sequence = 0

/**
 * Records one event.
 *
 * @param kind - short name, such as `turn-start`.
 * @param detail - extra fields kept with the event.
 */
export function note(kind, detail = {}) {
  sequence += 1
  entries.push({ n: sequence, at: new Date().toISOString(), kind, ...detail })
  if (entries.length > 200)
    entries.shift()
}

/** Every retained event, oldest first. */
export function timeline() {
  return entries
}
