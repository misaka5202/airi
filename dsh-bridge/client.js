// Built from src/client/index.jsx by scripts/build-client.mjs. Do not edit.
window.__ModuleLoader__.load({
  id: "@airi-dsh/bridge",
  factory(require) {
    const module = { exports: {} }
    const exports = module.exports
var __create = Object.create;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getProtoOf = Object.getPrototypeOf;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
  // If the importer is in node compatibility mode or this is not an ESM
  // file that has been converted to a CommonJS file using a Babel-
  // compatible transform (i.e. "__esModule" has not been set), then set
  // "default" to the CommonJS "module.exports" for node compatibility.
  isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: true }) : target,
  mod
));
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

// src/client/index.jsx
var index_exports = {};
__export(index_exports, {
  default: () => BridgeSettings,
  navLabel: () => navLabel
});
module.exports = __toCommonJS(index_exports);
var import_react = __toESM(require("react"), 1);

// src/client/i18n.js
var messages = {
  en: {
    nav: "AIRI bridge",
    loading: "Reading the bridge state\u2026",
    retry: "Retry",
    tabOverview: "Overview",
    tabModel: "Model",
    tabVoice: "Voice",
    voiceHeading: "Local voice",
    voiceHint: "The list reads local entries plus public Hugging Face repositories that publish GPT-SoVITS weights. ModelScope is not queried.",
    voiceSearch: "Search voices\u2026",
    voiceSourceAll: "All sources",
    voiceSourceLocal: "Local",
    voiceSourceHuggingFace: "Hugging Face",
    voiceEmpty: "No voice matches this search.",
    voiceUse: "Use",
    voiceCurrent: "Current voice",
    voiceNone: "no voice selected",
    voiceRepo: "repository",
    voiceNeedsWeights: "needs the downloaded weights and a reference clip",
    voiceFormHeading: "Register a local voice",
    voiceId: "Id",
    voiceRefAudio: "Reference audio path",
    voicePromptText: "Reference text",
    voicePromptLang: "Reference language",
    voiceGptWeights: "GPT weights path",
    voiceSovitsWeights: "SoVITS weights path",
    voiceSave: "Save voice",
    voiceSaved: "Voice saved.",
    ttsHeading: "TTS backend",
    ttsBackend: "Backend",
    ttsReachable: "reachable",
    ttsUnreachable: "unreachable",
    ttsStartCommand: "start command",
    ttsStartHint: "shell command that starts the backend",
    ttsStart: "start backend",
    ttsStop: "stop backend",
    ttsStopped: "backend stopped",
    ttsIdle: "stop after idle (minutes)",
    ttsStarting: "starting\u2026",
    voiceImport: "download",
    voiceImporting: "downloading voice",
    voiceSaving: "registering",
    voiceDir: "voice folder",
    voiceDirHint: "where downloaded weights land",
    voiceProxy: "download proxy",
    voiceFfmpeg: "ffmpeg",
    ttsDisabled: "disabled",
    voiceLoading: "Reading the voice catalogue\u2026",
    tabApp: "AIRI window",
    bridgeState: "Bridge",
    bridgeReady: "serving the Harness model",
    followHost: "the Harness selection",
    intro: "AIRI runs as its own app and chats through the model this Harness already selected. This page changes what the bridge forwards and controls the AIRI window.",
    modelHeading: "Forwarded model",
    currentModel: "Harness model",
    forwardModel: "Forward",
    forwardPlaceholder: "leave empty to follow the Harness",
    save: "Save",
    follow: "Follow Harness",
    modelHint: "The bridge lists the model ids the provider registry can name. A provider that loads its list on demand stays empty here, so a typed id is accepted too.",
    appHeading: "AIRI window",
    appState: "State",
    running: "running (pid {pid})",
    stopped: "stopped",
    notConfigured: "no launch command saved",
    command: "Command",
    commandPlaceholder: "electron apps/stage-tamagotchi",
    workdir: "Workdir",
    workdirPlaceholder: "the AIRI checkout",
    saveCommand: "Save command",
    commandSaved: "Launch command saved.",
    start: "Start",
    restart: "Restart",
    stop: "Stop",
    started: "AIRI is starting. The window shows a progress bar until the stage app loads.",
    restarted: "AIRI restarted.",
    stoppedAction: "AIRI stopped.",
    appHint: "The command is an executable plus arguments, started without a shell. A development launch shows the build progress bar, a production launch shows only the transparent character window.",
    bridgeHeading: "Bridge",
    baseUrl: "Base URL",
    persona: "Persona",
    personaEmpty: "empty, the AIRI character card owns it",
    version: "Version",
    refresh: "Refresh",
    devNote: "Output of the launched app goes to the bridge state directory (airi.log)."
  },
  zh: {
    nav: "AIRI \u6865",
    loading: "\u6B63\u5728\u8BFB\u53D6\u6865\u72B6\u6001\u2026",
    retry: "\u91CD\u8BD5",
    tabOverview: "\u6982\u89C8",
    tabModel: "\u6A21\u578B",
    tabVoice: "\u97F3\u8272",
    voiceHeading: "\u672C\u5730\u97F3\u8272",
    voiceHint: "\u5217\u8868\u6765\u81EA\u672C\u5730\u767B\u8BB0\u9879\u4E0E\u516C\u5F00\u7684 Hugging Face \u4ED3\u5E93\uFF08\u53D1\u5E03 GPT-SoVITS \u6743\u91CD\u7684\u90A3\u4E9B\uFF09\u3002\u4E0D\u518D\u67E5\u8BE2\u9B54\u642D\u3002",
    voiceSearch: "\u641C\u7D22\u97F3\u8272\u2026",
    voiceSourceAll: "\u5168\u90E8\u6765\u6E90",
    voiceSourceLocal: "\u672C\u5730",
    voiceSourceHuggingFace: "Hugging Face",
    voiceEmpty: "\u6CA1\u6709\u5339\u914D\u7684\u97F3\u8272\u3002",
    voiceUse: "\u4F7F\u7528",
    voiceCurrent: "\u5F53\u524D\u97F3\u8272",
    voiceNone: "\u5C1A\u672A\u9009\u62E9\u97F3\u8272",
    voiceRepo: "\u4ED3\u5E93",
    voiceNeedsWeights: "\u9700\u5148\u4E0B\u8F7D\u6743\u91CD\u4E0E\u53C2\u8003\u97F3\u9891",
    voiceFormHeading: "\u767B\u8BB0\u672C\u5730\u97F3\u8272",
    voiceId: "\u6807\u8BC6",
    voiceRefAudio: "\u53C2\u8003\u97F3\u9891\u8DEF\u5F84",
    voicePromptText: "\u53C2\u8003\u6587\u672C",
    voicePromptLang: "\u53C2\u8003\u8BED\u79CD",
    voiceGptWeights: "GPT \u6743\u91CD\u8DEF\u5F84",
    voiceSovitsWeights: "SoVITS \u6743\u91CD\u8DEF\u5F84",
    voiceSave: "\u4FDD\u5B58\u97F3\u8272",
    voiceSaved: "\u97F3\u8272\u5DF2\u4FDD\u5B58\u3002",
    ttsHeading: "TTS \u540E\u7AEF",
    ttsBackend: "\u540E\u7AEF",
    ttsReachable: "\u53EF\u8FDE\u901A",
    ttsUnreachable: "\u4E0D\u53EF\u8FDE\u901A",
    ttsStartCommand: "\u542F\u52A8\u547D\u4EE4",
    ttsStartHint: "\u542F\u52A8\u540E\u7AEF\u7684 shell \u547D\u4EE4",
    ttsStart: "\u542F\u52A8\u540E\u7AEF",
    ttsStop: "\u505C\u6B62\u540E\u7AEF",
    ttsStopped: "\u540E\u7AEF\u5DF2\u505C\u6B62",
    ttsIdle: "\u7A7A\u95F2\u540E\u81EA\u52A8\u505C\u6B62\uFF08\u5206\u949F\uFF09",
    ttsStarting: "\u6B63\u5728\u542F\u52A8\u2026",
    voiceImport: "\u4E0B\u8F7D",
    voiceImporting: "\u6B63\u5728\u4E0B\u8F7D\u97F3\u8272",
    voiceSaving: "\u767B\u8BB0\u4E2D",
    voiceDir: "\u97F3\u8272\u76EE\u5F55",
    voiceDirHint: "\u4E0B\u8F7D\u7684\u6743\u91CD\u5B58\u653E\u4F4D\u7F6E",
    voiceProxy: "\u4E0B\u8F7D\u4EE3\u7406",
    voiceFfmpeg: "ffmpeg \u8DEF\u5F84",
    ttsDisabled: "\u5DF2\u5173\u95ED",
    voiceLoading: "\u6B63\u5728\u8BFB\u53D6\u97F3\u8272\u76EE\u5F55\u2026",
    tabApp: "AIRI \u7A97\u53E3",
    bridgeState: "\u6865",
    bridgeReady: "\u6B63\u5728\u63D0\u4F9B\u5BBF\u4E3B\u6A21\u578B",
    followHost: "\u8DDF\u968F\u5BBF\u4E3B\u9009\u62E9",
    intro: "AIRI \u4EE5\u81EA\u5DF1\u7684\u8FDB\u7A0B\u8FD0\u884C\uFF0C\u901A\u8FC7\u5BBF\u4E3B\u673A\u5DF2\u9009\u597D\u7684\u6A21\u578B\u804A\u5929\u3002\u8FD9\u4E00\u9875\u51B3\u5B9A\u6865\u8F6C\u53D1\u54EA\u4E2A\u6A21\u578B\uFF0C\u5E76\u63A7\u5236 AIRI \u7A97\u53E3\u3002",
    modelHeading: "\u8F6C\u53D1\u6A21\u578B",
    currentModel: "\u5BBF\u4E3B\u6A21\u578B",
    forwardModel: "\u8F6C\u53D1",
    forwardPlaceholder: "\u7559\u7A7A\u5219\u8DDF\u968F\u5BBF\u4E3B\u9009\u62E9",
    save: "\u4FDD\u5B58",
    follow: "\u8DDF\u968F\u5BBF\u4E3B",
    modelHint: "\u8FD9\u91CC\u53EA\u5217\u51FA\u6A21\u578B\u4E2D\u8F6C\u7AD9\u80FD\u62A5\u51FA id \u7684\u6761\u76EE\uFF1B\u6309\u9700\u52A0\u8F7D\u5217\u8868\u7684\u63D0\u4F9B\u5546\u4F1A\u663E\u793A\u4E3A\u7A7A\uFF0C\u56E0\u6B64\u4E5F\u53EF\u4EE5\u76F4\u63A5\u624B\u586B\u6A21\u578B id\u3002",
    appHeading: "AIRI \u7A97\u53E3",
    appState: "\u72B6\u6001",
    running: "\u8FD0\u884C\u4E2D\uFF08pid {pid}\uFF09",
    stopped: "\u5DF2\u505C\u6B62",
    notConfigured: "\u5C1A\u672A\u4FDD\u5B58\u542F\u52A8\u547D\u4EE4",
    command: "\u547D\u4EE4",
    commandPlaceholder: "electron apps/stage-tamagotchi",
    workdir: "\u5DE5\u4F5C\u76EE\u5F55",
    workdirPlaceholder: "AIRI \u4ED3\u5E93\u8DEF\u5F84",
    saveCommand: "\u4FDD\u5B58\u547D\u4EE4",
    commandSaved: "\u542F\u52A8\u547D\u4EE4\u5DF2\u4FDD\u5B58\u3002",
    start: "\u542F\u52A8",
    restart: "\u5F3A\u5236\u91CD\u542F",
    stop: "\u5173\u95ED",
    started: "AIRI \u6B63\u5728\u542F\u52A8\uFF0C\u76AE\u5957\u52A0\u8F7D\u5B8C\u6210\u524D\u7A97\u53E3\u4E0A\u53EA\u6709\u8FDB\u5EA6\u6761\u3002",
    restarted: "AIRI \u5DF2\u91CD\u542F\u3002",
    stoppedAction: "AIRI \u5DF2\u5173\u95ED\u3002",
    appHint: "\u547D\u4EE4\u662F\u300C\u53EF\u6267\u884C\u6587\u4EF6 + \u53C2\u6570\u300D\uFF0C\u4E0D\u7ECF shell \u76F4\u63A5\u542F\u52A8\u3002\u5F00\u53D1\u6A21\u5F0F\u4F1A\u5148\u6784\u5EFA\u524D\u7AEF\uFF0C\u90A3\u4E2A\u9636\u6BB5\u6709\u5E95\u90E8\u8FDB\u5EA6\u6761\uFF1B\u751F\u4EA7\u6A21\u5F0F\u53EA\u5269\u900F\u660E\u76AE\u5957\u7A97\u53E3\u3002",
    bridgeHeading: "\u6865",
    baseUrl: "Base URL",
    persona: "Persona",
    personaEmpty: "\u7A7A\uFF0C\u7531 AIRI \u89D2\u8272\u5361\u51B3\u5B9A",
    version: "\u7248\u672C",
    refresh: "\u5237\u65B0",
    devNote: "\u88AB\u542F\u52A8\u5E94\u7528\u7684\u8F93\u51FA\u5199\u5728\u6865\u7684\u72B6\u6001\u76EE\u5F55\u91CC\uFF08airi.log\uFF09\u3002"
  }
};
function createT() {
  const language = String(typeof navigator !== "undefined" && navigator.language || "");
  const table = language.toLowerCase().startsWith("zh") ? messages.zh : messages.en;
  return (key, values) => {
    const text = table[key] ?? messages.en[key] ?? key;
    if (!values)
      return text;
    return text.replace(/\{(\w+)\}/g, (match, name) => name in values ? String(values[name]) : match);
  };
}

// src/client/panel.css.js
var PANEL_CSS = `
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
`;

// src/client/index.jsx
var PANEL_BASE = "/airi-pet/api/panel";
var t = createT();
var navLabel = t("nav");
async function request(path, init) {
  const response = await fetch(`${PANEL_BASE}${path}`, {
    headers: { "content-type": "application/json" },
    ...init
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok)
    throw new Error(body.error ? String(body.error) : `HTTP ${response.status}`);
  return body;
}
var TABS = [
  { id: "overview", label: "tabOverview" },
  { id: "model", label: "tabModel" },
  { id: "voice", label: "tabVoice" },
  { id: "app", label: "tabApp" }
];
function Row({ label, children }) {
  return /* @__PURE__ */ import_react.default.createElement("div", { className: "airi-row" }, /* @__PURE__ */ import_react.default.createElement("span", { className: "airi-label" }, label), children);
}
function useBridge() {
  const [state, setState] = import_react.default.useState(null);
  const [error, setError] = import_react.default.useState(null);
  const [note, setNote] = import_react.default.useState(null);
  const [busy, setBusy] = import_react.default.useState(false);
  const apply = (body) => {
    setState(body);
    return body;
  };
  const refresh = import_react.default.useCallback(async () => {
    try {
      apply(await request("/state"));
      setError(null);
    } catch (failure) {
      setError(failure.message);
    }
  }, []);
  import_react.default.useEffect(() => {
    refresh();
  }, [refresh]);
  const run = import_react.default.useCallback(async (path, body, success) => {
    setBusy(true);
    setNote(null);
    try {
      apply(await request(path, { method: "POST", body: JSON.stringify(body) }));
      setError(null);
      setNote(success);
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  }, []);
  return { state, error, note, busy, refresh, run };
}
function OverviewTab({ state, note, error, busy, refresh }) {
  const current = state.current?.ok ? state.current.label ?? state.current.model : state.current?.error ?? "-";
  return /* @__PURE__ */ import_react.default.createElement("div", { className: "airi-tabpanel" }, /* @__PURE__ */ import_react.default.createElement(Row, { label: t("bridgeState") }, /* @__PURE__ */ import_react.default.createElement("span", { className: "airi-value" }, t("bridgeReady"))), /* @__PURE__ */ import_react.default.createElement(Row, { label: t("currentModel") }, /* @__PURE__ */ import_react.default.createElement("span", { className: "airi-value" }, current)), /* @__PURE__ */ import_react.default.createElement(Row, { label: t("forwardModel") }, /* @__PURE__ */ import_react.default.createElement("span", { className: "airi-value" }, state.model ? state.model : t("followHost"))), /* @__PURE__ */ import_react.default.createElement("div", { className: "airi-sep" }), /* @__PURE__ */ import_react.default.createElement(Row, { label: t("baseUrl") }, /* @__PURE__ */ import_react.default.createElement("span", { className: "airi-value" }, state.bridgeBaseUrl ?? "-")), /* @__PURE__ */ import_react.default.createElement(Row, { label: t("persona") }, /* @__PURE__ */ import_react.default.createElement("span", { className: "airi-value" }, state.persona ? state.persona : t("personaEmpty"))), /* @__PURE__ */ import_react.default.createElement(Row, { label: t("version") }, /* @__PURE__ */ import_react.default.createElement("span", { className: "airi-value" }, state.version ?? "-")), note && /* @__PURE__ */ import_react.default.createElement("p", { className: "airi-note" }, note), error && /* @__PURE__ */ import_react.default.createElement("p", { className: "airi-error" }, error), /* @__PURE__ */ import_react.default.createElement("div", { className: "airi-row" }, /* @__PURE__ */ import_react.default.createElement("button", { type: "button", className: "airi-button", disabled: busy, onClick: refresh }, t("refresh"))), /* @__PURE__ */ import_react.default.createElement("p", { className: "airi-hint" }, t("devNote")));
}
function ModelTab({ state, note, error, busy, run }) {
  const [model, setModel] = import_react.default.useState(state.model ?? "");
  const models = state.models ?? [];
  const current = state.current?.ok ? state.current.label ?? state.current.model : state.current?.error ?? "-";
  import_react.default.useEffect(() => {
    setModel(state.model ?? "");
  }, [state.model]);
  return /* @__PURE__ */ import_react.default.createElement("div", { className: "airi-tabpanel" }, /* @__PURE__ */ import_react.default.createElement(Row, { label: t("currentModel") }, /* @__PURE__ */ import_react.default.createElement("span", { className: "airi-value" }, current)), /* @__PURE__ */ import_react.default.createElement("p", { className: "airi-hint" }, t("modelHint")), /* @__PURE__ */ import_react.default.createElement("div", { className: "airi-row" }, /* @__PURE__ */ import_react.default.createElement(
    "input",
    {
      className: "airi-input",
      value: model,
      list: "airi-model-options",
      placeholder: t("forwardPlaceholder"),
      onChange: (event) => setModel(event.target.value)
    }
  ), /* @__PURE__ */ import_react.default.createElement("datalist", { id: "airi-model-options" }, models.map((item) => /* @__PURE__ */ import_react.default.createElement("option", { key: item.id, value: item.id }))), /* @__PURE__ */ import_react.default.createElement(
    "button",
    {
      type: "button",
      className: "airi-button is-primary",
      disabled: busy || model.trim() === "",
      onClick: () => run("/model", { model: model.trim() }, t("saved"))
    },
    t("save")
  ), /* @__PURE__ */ import_react.default.createElement(
    "button",
    {
      type: "button",
      className: "airi-button",
      disabled: busy || (state.model ?? "") === "",
      onClick: () => {
        setModel("");
        run("/model", { model: "" }, t("saved"));
      }
    },
    t("follow")
  )), models.length > 0 && /* @__PURE__ */ import_react.default.createElement("div", { className: "airi-row" }, models.map((item) => /* @__PURE__ */ import_react.default.createElement(
    "button",
    {
      key: item.id,
      type: "button",
      className: "airi-button",
      disabled: busy,
      onClick: () => {
        setModel(item.id);
        run("/model", { model: item.id }, t("saved"));
      }
    },
    item.label ?? item.id
  ))), note && /* @__PURE__ */ import_react.default.createElement("p", { className: "airi-note" }, note), error && /* @__PURE__ */ import_react.default.createElement("p", { className: "airi-error" }, error));
}
function AppTab({ state, note, error, busy, run }) {
  const pet = state.airi ?? {};
  const [command, setCommand] = import_react.default.useState("");
  const [cwd, setCwd] = import_react.default.useState("");
  import_react.default.useEffect(() => {
    const parts = [pet.command ?? "", ...pet.args ?? []].filter(Boolean);
    setCommand(parts.join(" "));
    setCwd(pet.cwd ?? "");
  }, [pet.command, pet.cwd, JSON.stringify(pet.args ?? [])]);
  const saveCommand = () => {
    const parts = command.trim().split(/\s+/).filter(Boolean);
    run("/airi", { action: "configure", command: parts[0], args: parts.slice(1), cwd: cwd.trim() }, t("commandSaved"));
  };
  return /* @__PURE__ */ import_react.default.createElement("div", { className: "airi-tabpanel" }, /* @__PURE__ */ import_react.default.createElement(Row, { label: t("appState") }, /* @__PURE__ */ import_react.default.createElement("span", { className: "airi-value" }, pet.running ? t("running", { pid: pet.pid }) : t("stopped"))), pet.lastExit && /* @__PURE__ */ import_react.default.createElement(Row, { label: "last exit" }, /* @__PURE__ */ import_react.default.createElement("span", { className: "airi-value" }, pet.lastExit)), /* @__PURE__ */ import_react.default.createElement("div", { className: "airi-row" }, /* @__PURE__ */ import_react.default.createElement("button", { type: "button", className: "airi-button is-primary", disabled: busy || pet.running, onClick: () => run("/airi", { action: "start" }, t("started")) }, t("start")), /* @__PURE__ */ import_react.default.createElement("button", { type: "button", className: "airi-button", disabled: busy || !pet.running, onClick: () => run("/airi", { action: "restart" }, t("restarted")) }, t("restart")), /* @__PURE__ */ import_react.default.createElement("button", { type: "button", className: "airi-button is-danger", disabled: busy || !pet.running, onClick: () => run("/airi", { action: "stop" }, t("stoppedAction")) }, t("stop"))), /* @__PURE__ */ import_react.default.createElement("div", { className: "airi-sep" }), /* @__PURE__ */ import_react.default.createElement(Row, { label: t("command") }, /* @__PURE__ */ import_react.default.createElement("input", { className: "airi-input", value: command, placeholder: t("commandPlaceholder"), onChange: (event) => setCommand(event.target.value) })), /* @__PURE__ */ import_react.default.createElement(Row, { label: t("workdir") }, /* @__PURE__ */ import_react.default.createElement("input", { className: "airi-input", value: cwd, placeholder: t("workdirPlaceholder"), onChange: (event) => setCwd(event.target.value) })), /* @__PURE__ */ import_react.default.createElement("div", { className: "airi-row" }, /* @__PURE__ */ import_react.default.createElement("button", { type: "button", className: "airi-button", disabled: busy || command.trim() === "", onClick: saveCommand }, t("saveCommand"))), /* @__PURE__ */ import_react.default.createElement("p", { className: "airi-hint" }, t("appHint")), note && /* @__PURE__ */ import_react.default.createElement("p", { className: "airi-note" }, note), error && /* @__PURE__ */ import_react.default.createElement("p", { className: "airi-error" }, error));
}
var EMPTY_VOICE = {
  id: "",
  name: "",
  refAudioPath: "",
  promptText: "",
  promptLang: "auto",
  gptWeightsPath: "",
  sovitsWeightsPath: ""
};
function VoiceTab({ state, note, error, busy, run }) {
  const [voices, setVoices] = import_react.default.useState([]);
  const [loading, setLoading] = import_react.default.useState(true);
  const [query, setQuery] = import_react.default.useState("");
  const [source, setSource] = import_react.default.useState("all");
  const [draft, setDraft] = import_react.default.useState(EMPTY_VOICE);
  const [tts, setTts] = import_react.default.useState(null);
  const [command, setCommand] = import_react.default.useState(state.tts?.startCommand ?? "");
  const [starting, setStarting] = import_react.default.useState(false);
  const [startMsg, setStartMsg] = import_react.default.useState(null);
  const [job, setJob] = import_react.default.useState(null);
  const [voiceDir, setVoiceDir] = import_react.default.useState("");
  const [proxy, setProxy] = import_react.default.useState("");
  const [ffmpeg, setFfmpeg] = import_react.default.useState("");
  const [idleMinutes, setIdleMinutes] = import_react.default.useState("15");
  import_react.default.useEffect(() => {
    request("/voice/import").then((body) => {
      setVoiceDir(body.dir ?? "");
      setProxy(body.proxy ?? "");
      setFfmpeg(body.ffmpeg ?? "");
    }).catch(() => {
    });
  }, [state.version]);
  const saveVoiceDir = import_react.default.useCallback(async () => {
    try {
      const body = await request("/voice/config", { method: "POST", body: JSON.stringify({ voicesDir: voiceDir, proxy, ffmpeg }) });
      setVoiceDir(body.dir ?? "");
      setProxy(body.proxy ?? "");
      setFfmpeg(body.ffmpeg ?? "");
      setStartMsg(t("saved"));
    } catch (failure) {
      setStartMsg(failure.message);
    }
  }, [voiceDir, proxy]);
  const importRepo = import_react.default.useCallback(async (repo) => {
    setStartMsg(`${t("voiceImporting")} ${repo}`);
    try {
      const body = await request("/voice/import", { method: "POST", body: JSON.stringify({ repo }) });
      setJob(body.job);
    } catch (failure) {
      setStartMsg(failure.message);
    }
  }, []);
  const loadTts = import_react.default.useCallback(() => {
    request("/tts").then((body) => {
      setTts(body.tts);
      if (Number.isFinite(body.tts?.idleStopMinutes))
        setIdleMinutes(String(body.tts.idleStopMinutes));
    }).catch(() => {
    });
  }, []);
  const stopBackend = import_react.default.useCallback(async () => {
    try {
      await request("/tts/stop", { method: "POST" });
      setStartMsg(t("ttsStopped"));
    } catch (failure) {
      setStartMsg(failure.message);
    } finally {
      loadTts();
    }
  }, [loadTts]);
  const saveIdle = import_react.default.useCallback(async () => {
    try {
      const body = await request("/tts/config", { method: "POST", body: JSON.stringify({ idleStopMinutes: Number(idleMinutes) }) });
      setIdleMinutes(String(body.idleStopMinutes));
      setStartMsg(t("saved"));
    } catch (failure) {
      setStartMsg(failure.message);
    }
  }, [idleMinutes]);
  const startBackend = import_react.default.useCallback(async () => {
    setStarting(true);
    setStartMsg(t("ttsStarting"));
    try {
      await request("/tts/start", { method: "POST", body: JSON.stringify({ command }) });
      setStartMsg(null);
    } catch (failure) {
      setStartMsg(failure.message);
    } finally {
      setStarting(false);
      loadTts();
    }
  }, [command, loadTts]);
  const load = import_react.default.useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ source });
      if (query.trim() !== "")
        params.set("q", query.trim());
      const body = await request(`/voices?${params.toString()}`);
      setVoices(body.items ?? []);
    } catch {
      setVoices([]);
    } finally {
      setLoading(false);
    }
  }, [query, source]);
  import_react.default.useEffect(() => {
    const timer = setTimeout(load, 250);
    return () => clearTimeout(timer);
  }, [load]);
  import_react.default.useEffect(() => {
    if (!job || job.phase === "done" || job.phase === "failed")
      return void 0;
    const timer = setInterval(async () => {
      try {
        const body = await request("/voice/import");
        setJob(body.job);
        if (body.job?.phase === "done") {
          setStartMsg(null);
          await load();
        }
      } catch {
      }
    }, 1500);
    return () => clearInterval(timer);
  }, [job, load]);
  import_react.default.useEffect(() => {
    loadTts();
  }, [state.version, loadTts]);
  const current = state.tts?.voice ?? null;
  const saveVoice = () => {
    const voice = { ...draft, id: draft.id.trim() || draft.name.trim() };
    run("/voice", { voice }, t("voiceSaved")).then(() => {
      setDraft(EMPTY_VOICE);
      load();
    });
  };
  const backend = tts?.enabled ? `${tts.baseUrl ?? ""} \xB7 ${tts.reachable ? t("ttsReachable") : t("ttsUnreachable")}` : t("ttsDisabled");
  return /* @__PURE__ */ import_react.default.createElement("div", { className: "airi-tabpanel" }, /* @__PURE__ */ import_react.default.createElement(Row, { label: t("ttsHeading") }, /* @__PURE__ */ import_react.default.createElement("span", { className: "airi-value" }, backend)), /* @__PURE__ */ import_react.default.createElement(Row, { label: t("voiceDir") }, /* @__PURE__ */ import_react.default.createElement("input", { className: "airi-input", value: voiceDir, placeholder: t("voiceDirHint"), onChange: (event) => setVoiceDir(event.target.value) })), /* @__PURE__ */ import_react.default.createElement(Row, { label: t("voiceProxy") }, /* @__PURE__ */ import_react.default.createElement("input", { className: "airi-input", value: proxy, placeholder: "http://127.0.0.1:7890", onChange: (event) => setProxy(event.target.value) }), /* @__PURE__ */ import_react.default.createElement("button", { className: "airi-btn", type: "button", onClick: saveVoiceDir }, t("save"))), /* @__PURE__ */ import_react.default.createElement(Row, { label: t("voiceFfmpeg") }, /* @__PURE__ */ import_react.default.createElement("input", { className: "airi-input", value: ffmpeg, placeholder: "ffmpeg", onChange: (event) => setFfmpeg(event.target.value) })), /* @__PURE__ */ import_react.default.createElement(Row, { label: t("ttsStartCommand") }, /* @__PURE__ */ import_react.default.createElement("input", { className: "airi-input", value: command, placeholder: t("ttsStartHint"), onChange: (event) => setCommand(event.target.value) }), /* @__PURE__ */ import_react.default.createElement("button", { className: "airi-btn", type: "button", disabled: starting, onClick: startBackend }, t("ttsStart")), /* @__PURE__ */ import_react.default.createElement("button", { className: "airi-btn", type: "button", onClick: stopBackend }, t("ttsStop"))), /* @__PURE__ */ import_react.default.createElement(Row, { label: t("ttsIdle") }, /* @__PURE__ */ import_react.default.createElement("input", { className: "airi-input", type: "number", min: "0", max: "1440", value: idleMinutes, onChange: (event) => setIdleMinutes(event.target.value) }), /* @__PURE__ */ import_react.default.createElement("button", { className: "airi-btn", type: "button", onClick: saveIdle }, t("save"))), startMsg && /* @__PURE__ */ import_react.default.createElement(Row, { label: "" }, /* @__PURE__ */ import_react.default.createElement("span", { className: "airi-note" }, startMsg)), /* @__PURE__ */ import_react.default.createElement(Row, { label: t("voiceCurrent") }, /* @__PURE__ */ import_react.default.createElement("span", { className: "airi-value" }, current ?? t("voiceNone"))), /* @__PURE__ */ import_react.default.createElement("div", { className: "airi-sep" }), /* @__PURE__ */ import_react.default.createElement(Row, { label: t("voiceHeading") }, /* @__PURE__ */ import_react.default.createElement("input", { className: "airi-input", value: query, placeholder: t("voiceSearch"), onChange: (event) => setQuery(event.target.value) }), /* @__PURE__ */ import_react.default.createElement("select", { className: "airi-input", value: source, onChange: (event) => setSource(event.target.value) }, /* @__PURE__ */ import_react.default.createElement("option", { value: "all" }, t("voiceSourceAll")), /* @__PURE__ */ import_react.default.createElement("option", { value: "local" }, t("voiceSourceLocal")), /* @__PURE__ */ import_react.default.createElement("option", { value: "huggingface" }, t("voiceSourceHuggingFace")))), job && (job.phase === "listing" || job.phase === "downloading" || job.phase === "saving") && /* @__PURE__ */ import_react.default.createElement("p", { className: "airi-hint" }, job.repo, job.file ? ` \xB7 ${job.file} ${Math.round(job.done / (job.total || 1) * 100)}%` : "", job.phase === "saving" ? ` \xB7 ${t("voiceSaving")}` : ""), job?.phase === "failed" && /* @__PURE__ */ import_react.default.createElement("p", { className: "airi-error" }, job.repo, ": ", job.error), loading && /* @__PURE__ */ import_react.default.createElement("p", { className: "airi-hint" }, t("voiceLoading")), !loading && voices.length === 0 && /* @__PURE__ */ import_react.default.createElement("p", { className: "airi-hint" }, t("voiceEmpty")), !loading && voices.length > 0 && /* @__PURE__ */ import_react.default.createElement("div", { className: "airi-voices" }, voices.map((item) => /* @__PURE__ */ import_react.default.createElement("div", { key: item.id, className: `airi-voice${item.id === current ? " is-active" : ""}` }, /* @__PURE__ */ import_react.default.createElement("span", { className: "airi-voice-name", title: item.name }, item.name), /* @__PURE__ */ import_react.default.createElement("span", { className: "airi-voice-meta" }, item.source === "huggingface" ? t("voiceRepo") : t("voiceSourceLocal"), item.source === "huggingface" && item.downloads ? ` \xB7 ${item.downloads}` : ""), /* @__PURE__ */ import_react.default.createElement(
    "button",
    {
      type: "button",
      className: "airi-button",
      disabled: busy || item.id === current,
      onClick: () => item.source === "huggingface" ? importRepo(item.repo ?? item.name) : run("/voice", { id: item.id }, t("saved")).then(load)
    },
    item.source === "huggingface" ? t("voiceImport") : t("voiceUse")
  ), /* @__PURE__ */ import_react.default.createElement(
    "button",
    {
      type: "button",
      className: "airi-button",
      title: t("voiceNeedsWeights"),
      onClick: () => setDraft({
        ...EMPTY_VOICE,
        id: item.repo ? item.repo.split("/").pop() : item.id,
        name: item.repo ? item.repo.split("/").pop() : item.name,
        refAudioPath: item.refAudioPath ?? "",
        promptText: item.promptText ?? "",
        promptLang: item.promptLang ?? "auto",
        gptWeightsPath: item.gptWeightsPath ?? "",
        sovitsWeightsPath: item.sovitsWeightsPath ?? ""
      })
    },
    t("voiceSave")
  )))), /* @__PURE__ */ import_react.default.createElement("div", { className: "airi-sep" }), /* @__PURE__ */ import_react.default.createElement("p", { className: "airi-hint" }, t("voiceHint")), /* @__PURE__ */ import_react.default.createElement(Row, { label: t("voiceFormHeading") }, /* @__PURE__ */ import_react.default.createElement("span", { className: "airi-value" }, draft.name || "-")), /* @__PURE__ */ import_react.default.createElement(Row, { label: t("voiceId") }, /* @__PURE__ */ import_react.default.createElement("input", { className: "airi-input", value: draft.id, onChange: (event) => setDraft({ ...draft, id: event.target.value }) })), /* @__PURE__ */ import_react.default.createElement(Row, { label: t("voiceRefAudio") }, /* @__PURE__ */ import_react.default.createElement("input", { className: "airi-input", value: draft.refAudioPath, onChange: (event) => setDraft({ ...draft, refAudioPath: event.target.value }) })), /* @__PURE__ */ import_react.default.createElement(Row, { label: t("voicePromptText") }, /* @__PURE__ */ import_react.default.createElement("input", { className: "airi-input", value: draft.promptText, onChange: (event) => setDraft({ ...draft, promptText: event.target.value }) })), /* @__PURE__ */ import_react.default.createElement(Row, { label: t("voiceGptWeights") }, /* @__PURE__ */ import_react.default.createElement("input", { className: "airi-input", value: draft.gptWeightsPath, onChange: (event) => setDraft({ ...draft, gptWeightsPath: event.target.value }) })), /* @__PURE__ */ import_react.default.createElement(Row, { label: t("voiceSovitsWeights") }, /* @__PURE__ */ import_react.default.createElement("input", { className: "airi-input", value: draft.sovitsWeightsPath, onChange: (event) => setDraft({ ...draft, sovitsWeightsPath: event.target.value }) })), /* @__PURE__ */ import_react.default.createElement("div", { className: "airi-row" }, /* @__PURE__ */ import_react.default.createElement("button", { type: "button", className: "airi-button is-primary", disabled: busy || draft.refAudioPath.trim() === "", onClick: saveVoice }, t("voiceSave"))), note && /* @__PURE__ */ import_react.default.createElement("p", { className: "airi-note" }, note), error && /* @__PURE__ */ import_react.default.createElement("p", { className: "airi-error" }, error), /* @__PURE__ */ import_react.default.createElement(VoiceLog, null));
}
function VoiceLog() {
  const [text, setText] = import_react.default.useState("");
  const [open, setOpen] = import_react.default.useState(false);
  import_react.default.useEffect(() => {
    if (!open)
      return;
    request("/tts").then((body) => setText(JSON.stringify(body, null, 2))).catch((reason) => setText(String(reason.message ?? reason)));
  }, [open]);
  return /* @__PURE__ */ import_react.default.createElement("details", { className: "airi-log", onToggle: (event) => setOpen(event.currentTarget.open) }, /* @__PURE__ */ import_react.default.createElement("summary", null, "TTS state"), /* @__PURE__ */ import_react.default.createElement("pre", { className: "airi-log-body" }, text));
}
function BridgeSettings() {
  const { state, error, note, busy, refresh, run } = useBridge();
  const [tab, setTab] = import_react.default.useState("overview");
  if (!state) {
    return /* @__PURE__ */ import_react.default.createElement("div", { className: "airi-tabbed" }, /* @__PURE__ */ import_react.default.createElement("style", null, PANEL_CSS), /* @__PURE__ */ import_react.default.createElement("div", { className: "airi-tabpanel" }, /* @__PURE__ */ import_react.default.createElement("p", { className: "airi-hint" }, error ?? t("loading")), error && /* @__PURE__ */ import_react.default.createElement("div", null, /* @__PURE__ */ import_react.default.createElement("button", { type: "button", className: "airi-button", onClick: refresh }, t("retry")))));
  }
  const shared = { state, note, error, busy, refresh, run };
  const panels = {
    overview: /* @__PURE__ */ import_react.default.createElement(OverviewTab, { ...shared }),
    model: /* @__PURE__ */ import_react.default.createElement(ModelTab, { ...shared }),
    voice: /* @__PURE__ */ import_react.default.createElement(VoiceTab, { ...shared }),
    app: /* @__PURE__ */ import_react.default.createElement(AppTab, { ...shared })
  };
  return /* @__PURE__ */ import_react.default.createElement("div", { className: "airi-tabbed" }, /* @__PURE__ */ import_react.default.createElement("style", null, PANEL_CSS), /* @__PURE__ */ import_react.default.createElement("div", { className: "airi-tabs", role: "tablist" }, TABS.map((item) => /* @__PURE__ */ import_react.default.createElement(
    "button",
    {
      key: item.id,
      type: "button",
      role: "tab",
      "aria-selected": tab === item.id,
      className: `airi-tab${tab === item.id ? " is-active" : ""}`,
      onClick: () => setTab(item.id)
    },
    t(item.label)
  ))), panels[tab]);
}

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
