/**
 * Panel styles.
 *
 * The layout mirrors the tabbed card the OpenCode Bridge section uses, with
 * the same Harness theme tokens, so the two sections read as siblings.
 */
export const PANEL_CSS = `
.airi-tabbed {
  display: flex;
  flex-direction: column;
  border: 1px solid var(--dsw-alias-border-l2, rgba(0, 0, 0, 0.16));
  border-radius: 12px;
  background: var(--dsw-alias-bg-layer-1, transparent);
  overflow: hidden;
}
.airi-tabs {
  display: flex;
  align-items: flex-end;
  gap: 4px;
  padding: 8px 10px 0;
  border-bottom: 1px solid var(--dsw-alias-border-l2, rgba(0, 0, 0, 0.16));
  background: var(--dsw-alias-bg-layer-2, rgba(127, 127, 127, 0.06));
  overflow-x: auto;
}
.airi-tab {
  position: relative;
  bottom: -1px;
  max-width: 260px;
  padding: 6px 14px;
  font: inherit;
  font-size: 12px;
  color: var(--dsw-alias-label-secondary, inherit);
  background: transparent;
  border: 1px solid transparent;
  border-radius: 8px 8px 0 0;
  cursor: pointer;
  white-space: nowrap;
}
.airi-tab.is-active {
  font-weight: 600;
  color: var(--dsw-alias-label-primary, inherit);
  background: var(--dsw-alias-bg-layer-1, transparent);
  border-color: var(--dsw-alias-border-l2, rgba(0, 0, 0, 0.16));
  border-bottom-color: var(--dsw-alias-bg-layer-1, transparent);
}
.airi-tabpanel {
  padding: 14px;
  display: flex;
  flex-direction: column;
  gap: 12px;
  font-size: 13px;
  line-height: 1.6;
}
.airi-row {
  display: flex;
  gap: 10px;
  align-items: center;
  flex-wrap: wrap;
}
.airi-label {
  min-width: 96px;
  color: var(--dsw-alias-label-secondary, inherit);
}
.airi-value { word-break: break-all; }
.airi-input {
  flex: 1 1 240px;
  padding: 6px 9px;
  font: inherit;
  font-size: 13px;
  color: inherit;
  background: var(--dsw-alias-bg-layer-2, rgba(127, 127, 127, 0.06));
  border: 1px solid var(--dsw-alias-border-l2, rgba(0, 0, 0, 0.16));
  border-radius: 8px;
}
.airi-button {
  padding: 6px 12px;
  font: inherit;
  font-size: 12px;
  color: inherit;
  background: transparent;
  border: 1px solid var(--dsw-alias-border-l2, rgba(0, 0, 0, 0.16));
  border-radius: 8px;
  cursor: pointer;
}
.airi-button:disabled { opacity: 0.45; cursor: default; }
.airi-button.is-primary {
  color: var(--dsw-alias-accent-primary, inherit);
  border-color: var(--dsw-alias-accent-primary, currentColor);
}
.airi-button.is-danger {
  color: var(--dsw-alias-accent-warning, inherit);
  border-color: var(--dsw-alias-accent-warning, currentColor);
}
.airi-hint { margin: 0; font-size: 12px; color: var(--dsw-alias-label-tertiary, inherit); }
.airi-note { margin: 0; font-size: 12px; color: var(--dsw-alias-accent-success, inherit); }
.airi-error { margin: 0; font-size: 12px; color: var(--dsw-alias-accent-warning, inherit); }
.airi-sep { height: 1px; background: var(--dsw-alias-border-l2, rgba(0, 0, 0, 0.16)); }
.airi-log {
  font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
  font-size: 11px;
  max-height: 140px;
  overflow: auto;
  white-space: pre-wrap;
  color: var(--dsw-alias-label-tertiary, inherit);
}
`
