/**
 * Styles for the pet overlay. Rendered as a <style> element by the component,
 * so unmounting the slot entry removes them. Colors come from the Harness
 * theme tokens with neutral fallbacks for older builds.
 */
export const petStyles = `
.airi-pet-root {
  position: fixed;
  right: 24px;
  bottom: 24px;
  z-index: 40;
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 12px;
  pointer-events: none;
  font-family: var(--dsh-font-family-sans, system-ui, "Segoe UI", sans-serif);
  color: var(--dsw-alias-text-primary, #1f2329);
}
.airi-pet-root > * { pointer-events: auto; }
.airi-pet-orb[data-dragging="true"] { cursor: grabbing; transition: none; }

.airi-pet-idle {
  max-width: 260px;
  padding: 8px 12px;
  border-radius: 14px 14px 4px 14px;
  background: var(--dsw-alias-bg-layer-1, #fff);
  border: 1px solid var(--dsw-alias-border-secondary, rgba(15, 23, 42, .1));
  box-shadow: 0 10px 24px rgba(15, 23, 42, .18);
  font-size: 13px;
  line-height: 1.45;
  color: var(--dsw-alias-text-primary, #1f2329);
  animation: airi-pet-rise .18s ease-out;
  cursor: pointer;
}
.airi-pet-idle[data-tone="hint"] { color: var(--dsw-alias-text-secondary, #64748b); }

.airi-pet-orb {
  position: relative;
  width: 76px;
  height: 76px;
  border: none;
  padding: 0;
  border-radius: 26px;
  background: radial-gradient(120% 120% at 30% 20%, var(--dsw-alias-brand-primary, #3f7dd8) 0%, #2b5ea8 60%, #1d3f74 100%);
  box-shadow: 0 12px 30px rgba(16, 32, 64, .35), inset 0 1px 0 rgba(255, 255, 255, .35);
  cursor: pointer;
  transition: transform .18s ease, box-shadow .18s ease;
}
.airi-pet-orb:hover { transform: translateY(-2px) scale(1.03); }
.airi-pet-orb:active { transform: translateY(0) scale(.98); }
.airi-pet-orb[data-busy="true"] { animation: airi-pet-breathe 1.6s ease-in-out infinite; }
.airi-pet-orb[data-listening="true"]::after {
  content: "";
  position: absolute;
  inset: -6px;
  border-radius: 30px;
  border: 2px solid var(--dsw-alias-brand-primary, #5b8ee6);
  animation: airi-pet-pulse 1.5s ease-out infinite;
}

.airi-pet-panel {
  width: 348px;
  max-width: calc(100vw - 32px);
  height: 470px;
  max-height: calc(100vh - 140px);
  display: flex;
  flex-direction: column;
  border-radius: 18px;
  overflow: hidden;
  background: var(--dsw-alias-bg-layer-1, #fff);
  border: 1px solid var(--dsw-alias-border-secondary, rgba(15, 23, 42, .1));
  box-shadow: 0 24px 60px rgba(15, 23, 42, .28);
  animation: airi-pet-rise .2s ease-out;
}

.airi-pet-head {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px 12px;
  border-bottom: 1px solid var(--dsw-alias-border-secondary, rgba(15, 23, 42, .08));
  background: var(--dsw-alias-bg-layer-2, rgba(248, 250, 252, .9));
}
.airi-pet-title { font-size: 13px; font-weight: 600; }
.airi-pet-model {
  font-size: 11px;
  opacity: .66;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  max-width: 150px;
}
.airi-pet-head-actions { margin-left: auto; display: flex; gap: 6px; }

.airi-pet-icon {
  width: 26px;
  height: 26px;
  display: grid;
  place-items: center;
  border-radius: 8px;
  border: 1px solid transparent;
  background: transparent;
  color: inherit;
  cursor: pointer;
  font-size: 13px;
  line-height: 1;
}
.airi-pet-icon:hover { background: var(--dsw-alias-bg-layer-3, rgba(15, 23, 42, .06)); }
.airi-pet-icon[data-on="true"] {
  background: var(--dsw-alias-brand-primary, #3f7dd8);
  color: #fff;
}
.airi-pet-icon[data-on="true"]:hover { background: var(--dsw-alias-brand-primary, #3f7dd8); }

.airi-pet-stage {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px 14px 4px;
}
.airi-pet-face { flex: 0 0 auto; }
.airi-pet-bubble {
  flex: 1 1 auto;
  min-height: 38px;
  font-size: 12px;
  line-height: 1.5;
  padding: 8px 10px;
  border-radius: 12px;
  background: var(--dsw-alias-bg-layer-2, rgba(240, 244, 250, .8));
  max-height: 76px;
  overflow: hidden;
  display: -webkit-box;
  -webkit-line-clamp: 3;
  -webkit-box-orient: vertical;
}

.airi-pet-log {
  flex: 1 1 auto;
  overflow-y: auto;
  padding: 8px 14px 12px;
  display: flex;
  flex-direction: column;
  gap: 8px;
  font-size: 13px;
  line-height: 1.55;
  scrollbar-width: thin;
}
.airi-pet-row { display: flex; }
.airi-pet-row[data-role="user"] { justify-content: flex-end; }
.airi-pet-msg {
  max-width: 86%;
  padding: 7px 11px;
  border-radius: 13px;
  white-space: pre-wrap;
  word-break: break-word;
}
.airi-pet-row[data-role="user"] .airi-pet-msg {
  background: var(--dsw-alias-brand-primary, #3f7dd8);
  color: #fff;
  border-bottom-right-radius: 5px;
}
.airi-pet-row[data-role="assistant"] .airi-pet-msg {
  background: var(--dsw-alias-bg-layer-2, rgba(15, 23, 42, .05));
  border-bottom-left-radius: 5px;
}
.airi-pet-row[data-role="assistant"] .airi-pet-msg[data-pending="true"] { opacity: .62; }
.airi-pet-empty { opacity: .55; font-size: 12px; text-align: center; padding: 18px 8px; }

.airi-pet-input {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 10px 12px 12px;
  border-top: 1px solid var(--dsw-alias-border-secondary, rgba(15, 23, 42, .08));
}
.airi-pet-input textarea {
  flex: 1 1 auto;
  resize: none;
  height: 36px;
  max-height: 88px;
  padding: 8px 10px;
  font: inherit;
  font-size: 13px;
  border-radius: 10px;
  color: inherit;
  background: var(--dsw-alias-bg-layer-2, rgba(15, 23, 42, .04));
  border: 1px solid var(--dsw-alias-border-secondary, rgba(15, 23, 42, .1));
}
.airi-pet-input textarea:focus {
  outline: 2px solid var(--dsw-alias-brand-primary, #3f7dd8);
  outline-offset: -1px;
}
.airi-pet-send {
  height: 36px;
  padding: 0 14px;
  border-radius: 10px;
  border: none;
  font: inherit;
  font-size: 13px;
  color: #fff;
  background: var(--dsw-alias-brand-primary, #3f7dd8);
  cursor: pointer;
}
.airi-pet-send:disabled { opacity: .5; cursor: default; }
.airi-pet-error { color: #d14343; font-size: 12px; padding: 0 14px 8px; }

@keyframes airi-pet-rise { from { opacity: 0; transform: translateY(8px) scale(.98); } to { opacity: 1; transform: none; } }
@keyframes airi-pet-breathe { 0%, 100% { transform: scale(1); } 50% { transform: scale(1.05); } }
@keyframes airi-pet-pulse { 0% { opacity: .8; transform: scale(.96); } 100% { opacity: 0; transform: scale(1.12); } }
@keyframes airi-pet-blink { 0%, 92%, 100% { transform: scaleY(1); } 96% { transform: scaleY(.08); } }
@keyframes airi-pet-talk { 0%, 100% { transform: scaleY(.45); } 50% { transform: scaleY(1.35); } }
@keyframes airi-pet-bob { 0%, 100% { transform: translateY(0); } 50% { transform: translateY(-2.5px); } }

.airi-pet-body-group { animation: airi-pet-bob 3.4s ease-in-out infinite; transform-origin: 60px 74px; }
.airi-pet-eye { animation: airi-pet-blink 5.2s ease-in-out infinite; transform-origin: center; }
.airi-pet-mouth { transform-origin: 60px 70px; }
.airi-pet-root[data-speaking="true"] .airi-pet-mouth { animation: airi-pet-talk .34s ease-in-out infinite; }

@media (prefers-reduced-motion: reduce) {
  .airi-pet-body-group, .airi-pet-eye, .airi-pet-root[data-speaking="true"] .airi-pet-mouth, .airi-pet-orb[data-busy="true"] { animation: none; }
}
`
