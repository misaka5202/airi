import * as React from 'react'

/**
 * Mount point above the slot container.
 *
 * A slot may sit inside a transformed or clipped element, and a fixed child of
 * such an ancestor is positioned against that ancestor. Portalling to the body
 * keeps the pet anchored to the viewport. When the loader has no react-dom the
 * overlay renders in place, which is what the first builds did.
 */
let createPortal

try {
  createPortal = require('react-dom').createPortal
}
catch {
  createPortal = undefined
}

export function OverlayPortal({ children }) {
  const [host] = React.useState(() => (typeof document === 'object' ? document.body : null))

  if (!createPortal || !host)
    return children

  return createPortal(children, host)
}
