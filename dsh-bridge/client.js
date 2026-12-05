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
    commandPlaceholder: "pnpm -F @proj-airi/stage-tamagotchi dev",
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
    appHint: "A development launch shows the build progress bar. A production launch (electron-vite preview or a packaged build) has none, so only the transparent character window appears.",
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
    commandPlaceholder: "pnpm -F @proj-airi/stage-tamagotchi dev",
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
    appHint: "\u5F00\u53D1\u6A21\u5F0F\u542F\u52A8\u4F1A\u5148\u6784\u5EFA\u524D\u7AEF\uFF0C\u90A3\u4E2A\u9636\u6BB5\u4F1A\u6709\u5E95\u90E8\u8FDB\u5EA6\u6761\uFF1B\u751F\u4EA7\u6A21\u5F0F\uFF08electron-vite preview \u6216\u6253\u5305\u540E\u7684\u5E94\u7528\uFF09\u6CA1\u6709\u8FDB\u5EA6\u6761\uFF0C\u53EA\u5269\u900F\u660E\u76AE\u5957\u7A97\u53E3\u3002",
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

// src/client/index.jsx
var PANEL_BASE = "/airi-pet/api/ui";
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
var styles = {
  root: { display: "flex", flexDirection: "column", gap: 18, fontSize: 13, lineHeight: 1.6 },
  card: { border: "1px solid var(--dsw-alias-border-secondary)", borderRadius: 12, padding: "16px 18px", display: "flex", flexDirection: "column", gap: 10 },
  heading: { fontSize: 12, letterSpacing: "0.08em", textTransform: "uppercase", color: "var(--dsw-alias-text-tertiary)", margin: 0 },
  row: { display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" },
  label: { color: "var(--dsw-alias-text-secondary)", minWidth: 96 },
  value: { wordBreak: "break-all" },
  input: { flex: "1 1 260px", padding: "7px 9px", borderRadius: 8, border: "1px solid var(--dsw-alias-border-secondary)", background: "transparent", color: "inherit", font: "inherit" },
  button: { padding: "6px 12px", borderRadius: 8, border: "1px solid var(--dsw-alias-border-secondary)", background: "transparent", color: "inherit", cursor: "pointer", font: "inherit" },
  primary: { borderColor: "var(--dsw-alias-accent-primary)", color: "var(--dsw-alias-accent-primary)" },
  danger: { borderColor: "var(--dsw-alias-accent-warning)", color: "var(--dsw-alias-accent-warning)" },
  muted: { color: "var(--dsw-alias-text-tertiary)" },
  log: { fontFamily: "ui-monospace, SFMono-Regular, Consolas, monospace", fontSize: 12, maxHeight: 160, overflow: "auto", whiteSpace: "pre-wrap", color: "var(--dsw-alias-text-tertiary)" }
};
function BridgeSettings() {
  const [state, setState] = import_react.default.useState(null);
  const [error, setError] = import_react.default.useState(null);
  const [note, setNote] = import_react.default.useState(null);
  const [model, setModel] = import_react.default.useState("");
  const [command, setCommand] = import_react.default.useState("");
  const [cwd, setCwd] = import_react.default.useState("");
  const [busy, setBusy] = import_react.default.useState(false);
  const apply = (body) => {
    setState(body);
    setModel(body.model ?? "");
    setCommand((body.airi?.command ?? "") + (body.airi?.args?.length ? ` ${body.airi.args.join(" ")}` : ""));
    setCwd(body.airi?.cwd ?? "");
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
  const run = async (action, body, success) => {
    setBusy(true);
    setNote(null);
    try {
      apply(await request(action, { method: "POST", body: JSON.stringify(body) }));
      setError(null);
      setNote(success);
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  };
  if (!state) {
    return /* @__PURE__ */ import_react.default.createElement("div", { style: styles.root }, /* @__PURE__ */ import_react.default.createElement("p", { style: styles.muted }, error ?? t("loading")), error && /* @__PURE__ */ import_react.default.createElement("button", { type: "button", style: styles.button, onClick: refresh }, t("retry")));
  }
  const pet = state.airi ?? {};
  const current = state.current?.ok ? state.current.label ?? state.current.model : state.current?.error ?? "-";
  return /* @__PURE__ */ import_react.default.createElement("div", { style: styles.root }, /* @__PURE__ */ import_react.default.createElement("p", { style: styles.muted }, t("intro")), /* @__PURE__ */ import_react.default.createElement("section", { style: styles.card }, /* @__PURE__ */ import_react.default.createElement("h3", { style: styles.heading }, t("modelHeading")), /* @__PURE__ */ import_react.default.createElement("div", { style: styles.row }, /* @__PURE__ */ import_react.default.createElement("span", { style: styles.label }, t("currentModel")), /* @__PURE__ */ import_react.default.createElement("span", { style: styles.value }, current)), /* @__PURE__ */ import_react.default.createElement("div", { style: styles.row }, /* @__PURE__ */ import_react.default.createElement("span", { style: styles.label }, t("forwardModel")), /* @__PURE__ */ import_react.default.createElement(
    "input",
    {
      style: styles.input,
      value: model,
      placeholder: t("forwardPlaceholder"),
      onChange: (event) => setModel(event.target.value)
    }
  ), /* @__PURE__ */ import_react.default.createElement("button", { type: "button", style: { ...styles.button, ...styles.primary }, disabled: busy, onClick: () => run("/model", { model }, t("saved")) }, t("save")), /* @__PURE__ */ import_react.default.createElement("button", { type: "button", style: styles.button, disabled: busy, onClick: () => {
    setModel("");
    run("/model", { model: "" }, t("saved"));
  } }, t("follow"))), /* @__PURE__ */ import_react.default.createElement("p", { style: styles.muted }, t("modelHint"))), /* @__PURE__ */ import_react.default.createElement("section", { style: styles.card }, /* @__PURE__ */ import_react.default.createElement("h3", { style: styles.heading }, t("appHeading")), /* @__PURE__ */ import_react.default.createElement("div", { style: styles.row }, /* @__PURE__ */ import_react.default.createElement("span", { style: styles.label }, t("appState")), /* @__PURE__ */ import_react.default.createElement("span", { style: styles.value }, pet.running ? t("running", { pid: pet.pid }) : pet.enabled ? t("stopped") : t("notConfigured"))), /* @__PURE__ */ import_react.default.createElement("div", { style: styles.row }, /* @__PURE__ */ import_react.default.createElement("span", { style: styles.label }, t("command")), /* @__PURE__ */ import_react.default.createElement(
    "input",
    {
      style: styles.input,
      value: command,
      placeholder: t("commandPlaceholder"),
      onChange: (event) => setCommand(event.target.value)
    }
  )), /* @__PURE__ */ import_react.default.createElement("div", { style: styles.row }, /* @__PURE__ */ import_react.default.createElement("span", { style: styles.label }, t("workdir")), /* @__PURE__ */ import_react.default.createElement(
    "input",
    {
      style: styles.input,
      value: cwd,
      placeholder: t("workdirPlaceholder"),
      onChange: (event) => setCwd(event.target.value)
    }
  )), /* @__PURE__ */ import_react.default.createElement("div", { style: styles.row }, /* @__PURE__ */ import_react.default.createElement(
    "button",
    {
      type: "button",
      style: styles.button,
      disabled: busy || command.trim() === "",
      onClick: () => {
        const parts = command.trim().split(/\s+/);
        run("/airi", { action: "configure", command: parts[0], args: parts.slice(1), cwd: cwd.trim() }, t("commandSaved"));
      }
    },
    t("saveCommand")
  ), /* @__PURE__ */ import_react.default.createElement("button", { type: "button", style: { ...styles.button, ...styles.primary }, disabled: busy || !pet.enabled || pet.running, onClick: () => run("/airi", { action: "start" }, t("started")) }, t("start")), /* @__PURE__ */ import_react.default.createElement("button", { type: "button", style: styles.button, disabled: busy || !pet.running, onClick: () => run("/airi", { action: "restart" }, t("restarted")) }, t("restart")), /* @__PURE__ */ import_react.default.createElement("button", { type: "button", style: { ...styles.button, ...styles.danger }, disabled: busy || !pet.running, onClick: () => run("/airi", { action: "stop" }, t("stoppedAction")) }, t("stop"))), /* @__PURE__ */ import_react.default.createElement("p", { style: styles.muted }, t("appHint"))), /* @__PURE__ */ import_react.default.createElement("section", { style: styles.card }, /* @__PURE__ */ import_react.default.createElement("h3", { style: styles.heading }, t("bridgeHeading")), /* @__PURE__ */ import_react.default.createElement("div", { style: styles.row }, /* @__PURE__ */ import_react.default.createElement("span", { style: styles.label }, t("baseUrl")), /* @__PURE__ */ import_react.default.createElement("span", { style: styles.value }, state.bridgeBaseUrl ?? "-")), /* @__PURE__ */ import_react.default.createElement("div", { style: styles.row }, /* @__PURE__ */ import_react.default.createElement("span", { style: styles.label }, t("persona")), /* @__PURE__ */ import_react.default.createElement("span", { style: styles.value }, state.persona ?? t("personaEmpty"))), /* @__PURE__ */ import_react.default.createElement("div", { style: styles.row }, /* @__PURE__ */ import_react.default.createElement("span", { style: styles.label }, t("version")), /* @__PURE__ */ import_react.default.createElement("span", { style: styles.value }, state.version ?? "-"))), note && /* @__PURE__ */ import_react.default.createElement("p", { style: { ...styles.muted, color: "var(--dsw-alias-accent-success)" } }, note), error && /* @__PURE__ */ import_react.default.createElement("p", { style: { ...styles.muted, color: "var(--dsw-alias-accent-warning)" } }, error), /* @__PURE__ */ import_react.default.createElement("div", { style: styles.row }, /* @__PURE__ */ import_react.default.createElement("button", { type: "button", style: styles.button, disabled: busy, onClick: refresh }, t("refresh"))), /* @__PURE__ */ import_react.default.createElement("div", { style: styles.log }, t("devNote")));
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
