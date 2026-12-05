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
}
.airi-tabs {
  display: flex;
  align-items: flex-end;
  gap: 4px;
  padding: 8px 10px 0;
  border-bottom: 1px solid var(--dsw-alias-border-l2, rgba(0, 0, 0, 0.16));
  background: var(--dsw-alias-bg-layer-2, rgba(127, 127, 127, 0.06));
  flex-wrap: wrap;
  border-radius: 12px 12px 0 0;
}
.airi-tab {
  position: relative;
  bottom: -1px;
  max-width: 100%;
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
  min-width: 0;
  box-sizing: border-box;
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

.airi-voices {
  display: flex;
  flex-direction: column;
  gap: 6px;
  max-height: 240px;
  overflow-y: auto;
  padding: 4px;
  border: 1px solid var(--dsw-alias-border-l2, rgba(0, 0, 0, 0.12));
  border-radius: 10px;
}
.airi-voice {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 6px 10px;
  border-radius: 8px;
  background: var(--dsw-alias-bg-layer-2, rgba(127, 127, 127, 0.05));
}
.airi-voice.is-active {
  outline: 2px solid var(--dsw-alias-brand-primary, #3b82f6);
  outline-offset: -2px;
}
.airi-voice-name {
  flex: 1 1 auto;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.airi-voice-meta {
  color: var(--dsw-alias-label-tertiary, rgba(127, 127, 127, 0.9));
  font-size: 11px;
  white-space: nowrap;
}
.airi-log summary {
  cursor: pointer;
  color: var(--dsw-alias-label-secondary, inherit);
  font-size: 12px;
}
.airi-log-body {
  max-height: 140px;
  overflow-y: auto;
  font: 12px/1.5 ui-monospace, SFMono-Regular, Consolas, monospace;
  white-space: pre-wrap;
  color: var(--dsw-alias-label-tertiary, rgba(127, 127, 127, 0.9));
}
`
