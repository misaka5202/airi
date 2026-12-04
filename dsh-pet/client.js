window.__ModuleLoader__.load({
  id: "@airi-dsh/pet",
  factory(require) {
    const module = { exports: {} };
    const exports = module.exports;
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
      default: () => index_default
    });
    module.exports = __toCommonJS(index_exports);

    // src/client/pet-overlay.jsx
    var React3 = __toESM(require("react"), 1);

    // src/client/face.jsx
    var React = __toESM(require("react"), 1);
    function PetFace({ size = 62, speaking = false }) {
      return /* @__PURE__ */ React.createElement(
        "svg",
        {
          className: "airi-pet-face",
          width: size,
          height: size,
          viewBox: "0 0 120 120",
          role: "img",
          "aria-label": speaking ? "AIRI \u6B63\u5728\u8BF4\u8BDD" : "AIRI"
        },
        /* @__PURE__ */ React.createElement("defs", null, /* @__PURE__ */ React.createElement("radialGradient", { id: "airi-pet-skin", cx: "38%", cy: "28%", r: "80%" }, /* @__PURE__ */ React.createElement("stop", { offset: "0%", stopColor: "#ffe6ef" }), /* @__PURE__ */ React.createElement("stop", { offset: "58%", stopColor: "#f7c6d8" }), /* @__PURE__ */ React.createElement("stop", { offset: "100%", stopColor: "#e8a3bf" })), /* @__PURE__ */ React.createElement("linearGradient", { id: "airi-pet-hair", x1: "0", y1: "0", x2: "0", y2: "1" }, /* @__PURE__ */ React.createElement("stop", { offset: "0%", stopColor: "#8fd0e8" }), /* @__PURE__ */ React.createElement("stop", { offset: "100%", stopColor: "#5fa8cd" }))),
        /* @__PURE__ */ React.createElement("ellipse", { cx: "60", cy: "110", rx: "30", ry: "5", fill: "rgba(16,32,64,.16)" }),
        /* @__PURE__ */ React.createElement("g", { className: "airi-pet-body-group" }, /* @__PURE__ */ React.createElement("path", { d: "M28 44c-6-12-4-22 4-24 7-2 14 4 18 12z", fill: "url(#airi-pet-hair)" }), /* @__PURE__ */ React.createElement("path", { d: "M92 44c6-12 4-22-4-24-7-2-14 4-18 12z", fill: "url(#airi-pet-hair)" }), /* @__PURE__ */ React.createElement("ellipse", { cx: "60", cy: "62", rx: "34", ry: "32", fill: "url(#airi-pet-skin)" }), /* @__PURE__ */ React.createElement(
          "path",
          {
            d: "M26 52c4-18 18-27 34-27s30 9 34 27c-8-8-20-12-34-12s-26 4-34 12z",
            fill: "url(#airi-pet-hair)"
          }
        ), /* @__PURE__ */ React.createElement("g", { className: "airi-pet-eye" }, /* @__PURE__ */ React.createElement("ellipse", { cx: "47", cy: "64", rx: "4.6", ry: "6.2", fill: "#2b3a55" }), /* @__PURE__ */ React.createElement("circle", { cx: "48.6", cy: "61.6", r: "1.6", fill: "#fff" })), /* @__PURE__ */ React.createElement("g", { className: "airi-pet-eye" }, /* @__PURE__ */ React.createElement("ellipse", { cx: "73", cy: "64", rx: "4.6", ry: "6.2", fill: "#2b3a55" }), /* @__PURE__ */ React.createElement("circle", { cx: "74.6", cy: "61.6", r: "1.6", fill: "#fff" })), /* @__PURE__ */ React.createElement("ellipse", { cx: "38", cy: "76", rx: "5", ry: "3", fill: "#f19ab8", opacity: ".7" }), /* @__PURE__ */ React.createElement("ellipse", { cx: "82", cy: "76", rx: "5", ry: "3", fill: "#f19ab8", opacity: ".7" }), /* @__PURE__ */ React.createElement(
          "path",
          {
            className: "airi-pet-mouth",
            d: speaking ? "M54 80q6 6 12 0q-6 4-12 0z" : "M56 79q4 3 8 0",
            fill: "none",
            stroke: "#8a4f66",
            strokeWidth: "2",
            strokeLinecap: "round"
          }
        ), /* @__PURE__ */ React.createElement("path", { d: "M60 96c-9 0-16-4-18-9 5-3 12-4 18-4s13 1 18 4c-2 5-9 9-18 9z", fill: "#d9e9f5" }))
      );
    }

    // src/client/styles.js
    var petStyles = `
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
    `;

    // src/client/api.js
    var BASE = "/airi-pet/api";
    async function getJson(path) {
      const response = await fetch(`${BASE}${path}`, {
        credentials: "same-origin",
        cache: "no-store"
      });
      const payload = await response.json().catch(() => null);
      if (!response.ok || payload?.ok === false)
        throw new Error(payload?.error ?? `HTTP ${response.status}`);
      return payload;
    }
    function fetchPetState() {
      return getJson("/state");
    }
    async function streamChat(history, { onDelta, onDone, onError, signal }) {
      let response;
      try {
        response = await fetch(`${BASE}/chat`, {
          method: "POST",
          credentials: "same-origin",
          cache: "no-store",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ history }),
          signal
        });
      } catch (error) {
        if (signal?.aborted)
          return;
        onError?.(error instanceof Error ? error.message : String(error));
        return;
      }
      if (!response.ok || !response.body) {
        const payload = await response.json().catch(() => null);
        onError?.(payload?.error ?? `HTTP ${response.status}`);
        return;
      }
      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let answer = "";
      try {
        for (; ; ) {
          const { done, value } = await reader.read();
          if (done)
            break;
          buffer += decoder.decode(value, { stream: true });
          let boundary = buffer.indexOf("\n\n");
          while (boundary !== -1) {
            const frame = buffer.slice(0, boundary).trim();
            buffer = buffer.slice(boundary + 2);
            boundary = buffer.indexOf("\n\n");
            if (!frame.startsWith("data:"))
              continue;
            let event;
            try {
              event = JSON.parse(frame.slice(5).trim());
            } catch {
              continue;
            }
            if (event.type === "delta" && typeof event.text === "string") {
              answer += event.text;
              onDelta?.(event.text);
            } else if (event.type === "error") {
              onError?.(String(event.message ?? "unknown error"));
            }
          }
        }
      } catch (error) {
        if (!signal?.aborted)
          onError?.(error instanceof Error ? error.message : String(error));
        return;
      }
      if (!signal?.aborted)
        onDone?.(answer);
    }

    // src/client/portal.jsx
    var React2 = __toESM(require("react"), 1);
    var createPortal;
    try {
      createPortal = require("react-dom").createPortal;
    } catch {
      createPortal = void 0;
    }
    function OverlayPortal({ children }) {
      const [host] = React2.useState(() => typeof document === "object" ? document.body : null);
      if (!createPortal || !host)
        return children;
      return createPortal(children, host);
    }

    // src/client/speech.js
    var RecognitionCtor = () => globalThis.SpeechRecognition ?? globalThis.webkitSpeechRecognition;
    function speechSupported() {
      return typeof RecognitionCtor() === "function";
    }
    function synthesisSupported() {
      return typeof globalThis.speechSynthesis?.speak === "function";
    }
    function startDictation({ lang = "zh-CN", onText, onState }) {
      const Ctor = RecognitionCtor();
      if (typeof Ctor !== "function")
        return { supported: false, stop() {
        } };
      const recognition = new Ctor();
      recognition.lang = lang;
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.maxAlternatives = 1;
      let stopped = false;
      let restartTimer;
      const scheduleRestart = () => {
        if (stopped)
          return;
        clearTimeout(restartTimer);
        restartTimer = setTimeout(() => {
          if (stopped)
            return;
          try {
            recognition.start();
          } catch {
          }
        }, 320);
      };
      recognition.onresult = (event) => {
        for (let index = event.resultIndex; index < event.results.length; index += 1) {
          const result = event.results[index];
          const text = result?.[0]?.transcript?.trim() ?? "";
          if (text === "")
            continue;
          onText(text, Boolean(result.isFinal));
        }
      };
      recognition.onstart = () => onState?.("listening");
      recognition.onerror = (event) => {
        if (event?.error === "not-allowed" || event?.error === "service-not-allowed")
          onState?.("error");
      };
      recognition.onend = () => {
        if (stopped) {
          onState?.("idle");
          return;
        }
        scheduleRestart();
      };
      try {
        recognition.start();
      } catch {
        onState?.("error");
      }
      return {
        supported: true,
        stop() {
          stopped = true;
          clearTimeout(restartTimer);
          try {
            recognition.stop();
          } catch {
          }
          onState?.("idle");
        }
      };
    }
    function stopSpeaking() {
      try {
        globalThis.speechSynthesis?.cancel();
      } catch {
      }
    }
    function speak(text, { lang = "zh-CN", onEnd } = {}) {
      if (!synthesisSupported() || text.trim() === "") {
        onEnd?.();
        return;
      }
      const synthesis = globalThis.speechSynthesis;
      synthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = lang;
      utterance.rate = 1.04;
      utterance.pitch = 1.06;
      utterance.onend = () => onEnd?.();
      utterance.onerror = () => onEnd?.();
      synthesis.speak(utterance);
    }

    // src/client/pet-overlay.jsx
    var STORAGE_KEY = "airi-pet:v1";
    var HISTORY_CAP = 40;
    var AWAKE_MS = 25e3;
    function loadStore() {
      try {
        return JSON.parse(globalThis.localStorage?.getItem(STORAGE_KEY) ?? "{}") ?? {};
      } catch {
        return {};
      }
    }
    function saveStore(value) {
      try {
        globalThis.localStorage?.setItem(STORAGE_KEY, JSON.stringify(value));
      } catch {
      }
    }
    var newId = () => Math.random().toString(36).slice(2, 10);
    function PetOverlay() {
      const booted = React3.useRef(loadStore());
      const [open, setOpen] = React3.useState(booted.current.open !== false);
      const [messages, setMessages] = React3.useState(() => Array.isArray(booted.current.messages) ? booted.current.messages : []);
      const [draft, setDraft] = React3.useState("");
      const [busy, setBusy] = React3.useState(false);
      const [speaking, setSpeaking] = React3.useState(false);
      const [wake, setWake] = React3.useState(Boolean(booted.current.wake));
      const [voiceOut, setVoiceOut] = React3.useState(booted.current.voiceOut !== false);
      const [listening, setListening] = React3.useState(false);
      const [interim, setInterim] = React3.useState("");
      const [state, setState] = React3.useState(null);
      const [error, setError] = React3.useState("");
      const [offset, setOffset] = React3.useState(() => ({
        right: Number(booted.current.offset?.right) || 24,
        bottom: Number(booted.current.offset?.bottom) || 24
      }));
      const [dragging, setDragging] = React3.useState(false);
      const dragRef = React3.useRef(null);
      const [idleHidden, setIdleHidden] = React3.useState(false);
      const messagesRef = React3.useRef(messages);
      const stateRef = React3.useRef(state);
      const awakeRef = React3.useRef(false);
      const awakeTimer = React3.useRef(0);
      const voiceOutRef = React3.useRef(voiceOut);
      const sendRef = React3.useRef(() => {
      });
      const logRef = React3.useRef(null);
      messagesRef.current = messages;
      stateRef.current = state;
      voiceOutRef.current = voiceOut;
      React3.useEffect(() => {
        saveStore({
          open,
          wake,
          voiceOut,
          offset,
          messages: messages.filter((message) => !message.pending && message.text.trim() !== "").slice(-HISTORY_CAP)
        });
      }, [open, wake, voiceOut, messages, offset]);
      const refreshState = React3.useCallback(() => {
        fetchPetState().then((next) => {
          setState(next);
          setError("");
        }).catch((failure) => setError(failure instanceof Error ? failure.message : String(failure)));
      }, []);
      React3.useEffect(() => {
        refreshState();
        const timer = setInterval(refreshState, 2e4);
        return () => clearInterval(timer);
      }, [refreshState]);
      React3.useEffect(() => {
        const node = logRef.current;
        if (node)
          node.scrollTop = node.scrollHeight;
      }, [messages, open]);
      const bumpAwake = React3.useCallback(() => {
        awakeRef.current = true;
        clearTimeout(awakeTimer.current);
        awakeTimer.current = setTimeout(() => {
          awakeRef.current = false;
        }, AWAKE_MS);
      }, []);
      const send = React3.useCallback(async (raw) => {
        const text = String(raw ?? "").trim();
        if (text === "")
          return;
        setError("");
        const assistantId = newId();
        const history = [
          ...messagesRef.current.filter((message) => !message.pending),
          { id: newId(), role: "user", text },
          { id: assistantId, role: "assistant", text: "", pending: true }
        ];
        messagesRef.current = history;
        setMessages(history);
        setBusy(true);
        const controller = new AbortController();
        const requestHistory = history.filter((message) => !message.pending && message.text.trim() !== "").map((message) => ({ role: message.role, text: message.text }));
        const patch = (update) => {
          const next = messagesRef.current.map((message) => message.id === assistantId ? update(message) : message);
          messagesRef.current = next;
          setMessages(next);
        };
        await streamChat(requestHistory, {
          signal: controller.signal,
          onDelta: (delta) => patch((message) => ({ ...message, text: message.text + delta })),
          onDone: (answer) => {
            patch((message) => ({ ...message, text: message.text || answer, pending: false }));
            setBusy(false);
            const reply = messagesRef.current.find((message) => message.id === assistantId)?.text ?? "";
            if (voiceOutRef.current && reply.trim() !== "") {
              setSpeaking(true);
              speak(reply, { onEnd: () => setSpeaking(false) });
            }
          },
          onError: (message) => {
            patch((entry) => ({ ...entry, pending: false, text: entry.text || "\uFF08\u6CA1\u80FD\u8FDE\u4E0A\u6A21\u578B\uFF09" }));
            setBusy(false);
            setError(message);
          }
        });
      }, []);
      sendRef.current = send;
      const onRecognized = React3.useCallback((text, isFinal) => {
        if (!isFinal) {
          setInterim(text);
          return;
        }
        setInterim("");
        const word = String(stateRef.current?.wakeWord || "\u5C0F\u7231").toLowerCase();
        const lower = text.toLowerCase();
        if (!awakeRef.current) {
          const at = lower.indexOf(word);
          if (at === -1)
            return;
          bumpAwake();
          setOpen(true);
          const rest = text.slice(at + word.length).replace(/^[\s，,。.!！?？、]+/, "");
          if (rest.trim().length >= 1)
            void sendRef.current(rest);
          return;
        }
        bumpAwake();
        void sendRef.current(text);
      }, [bumpAwake]);
      React3.useEffect(() => {
        if (!wake || !speechSupported()) {
          setListening(false);
          return void 0;
        }
        const session = startDictation({
          lang: "zh-CN",
          onText: onRecognized,
          onState: (next) => setListening(next === "listening")
        });
        return () => session.stop();
      }, [wake, onRecognized]);
      React3.useEffect(() => () => {
        clearTimeout(awakeTimer.current);
        stopSpeaking();
      }, []);
      const model = state?.model;
      const canVoice = speechSupported() && synthesisSupported();
      const lastAnswer = [...messages].reverse().find((message) => message.role === "assistant" && !message.pending)?.text ?? "";
      const hint = interim || lastAnswer || (listening ? "\u6211\u5728\u542C\uFF0C\u8BF4\u300C" + (state?.wakeWord ?? "\u5C0F\u7231") + "\u300D\u53EB\u6211" : "\u70B9\u6211\u5F00\u59CB\u804A\u5929");
      const onOrbPointerDown = (event) => {
        if (event.button !== 0)
          return;
        dragRef.current = {
          startX: event.clientX,
          startY: event.clientY,
          right: offset.right,
          bottom: offset.bottom,
          moved: false
        };
        event.currentTarget.setPointerCapture?.(event.pointerId);
        setDragging(true);
      };
      const onOrbPointerMove = (event) => {
        const drag = dragRef.current;
        if (!drag)
          return;
        const dx = event.clientX - drag.startX;
        const dy = event.clientY - drag.startY;
        if (!drag.moved && Math.hypot(dx, dy) < 4)
          return;
        drag.moved = true;
        setOffset({
          right: Math.max(8, Math.min(globalThis.innerWidth - 120, drag.right - dx)),
          bottom: Math.max(8, Math.min(globalThis.innerHeight - 120, drag.bottom - dy))
        });
      };
      const onOrbPointerUp = (event) => {
        const drag = dragRef.current;
        dragRef.current = null;
        setDragging(false);
        event.currentTarget.releasePointerCapture?.(event.pointerId);
        if (drag && !drag.moved)
          setOpen((value) => !value);
      };
      const submit = () => {
        const value = draft;
        setDraft("");
        void send(value);
      };
      return /* @__PURE__ */ React3.createElement(OverlayPortal, null, /* @__PURE__ */ React3.createElement(
        "div",
        {
          className: "airi-pet-root",
          "data-speaking": speaking ? "true" : "false",
          style: { right: `${offset.right}px`, bottom: `${offset.bottom}px` }
        },
        /* @__PURE__ */ React3.createElement("style", null, petStyles),
        open && /* @__PURE__ */ React3.createElement("section", { className: "airi-pet-panel", "aria-label": "AIRI \u684C\u5BA0" }, /* @__PURE__ */ React3.createElement("header", { className: "airi-pet-head" }, /* @__PURE__ */ React3.createElement(PetFace, { size: 30, speaking }), /* @__PURE__ */ React3.createElement("div", { style: { minWidth: 0 } }, /* @__PURE__ */ React3.createElement("div", { className: "airi-pet-title" }, "AIRI"), /* @__PURE__ */ React3.createElement("div", { className: "airi-pet-model", title: model?.label ?? "" }, model?.ok === false ? "\u6A21\u578B\u672A\u5C31\u7EEA" : model?.label ?? (model?.model ? `${model.provider ?? "DSH"} \xB7 ${model.model}` : "\u8BFB\u53D6\u6A21\u578B\u4E2D\u2026"))), /* @__PURE__ */ React3.createElement("div", { className: "airi-pet-head-actions" }, /* @__PURE__ */ React3.createElement(
          "button",
          {
            type: "button",
            className: "airi-pet-icon",
            "data-on": wake ? "true" : "false",
            title: wake ? "\u5173\u95ED\u8BED\u97F3\u5524\u9192" : "\u5F00\u542F\u8BED\u97F3\u5524\u9192",
            "aria-pressed": wake,
            onClick: () => {
              setWake((value) => !value);
              if (wake)
                setInterim("");
            }
          },
          listening ? "\u25C9" : "\u{1F399}"
        ), /* @__PURE__ */ React3.createElement(
          "button",
          {
            type: "button",
            className: "airi-pet-icon",
            "data-on": voiceOut ? "true" : "false",
            title: voiceOut ? "\u5173\u95ED\u6717\u8BFB" : "\u5F00\u542F\u6717\u8BFB",
            "aria-pressed": voiceOut,
            onClick: () => {
              if (voiceOut)
                stopSpeaking();
              setVoiceOut((value) => !value);
            }
          },
          voiceOut ? "\u{1F50A}" : "\u{1F507}"
        ), /* @__PURE__ */ React3.createElement("button", { type: "button", className: "airi-pet-icon", title: "\u6536\u8D77", onClick: () => setOpen(false) }, "\u2715"))), /* @__PURE__ */ React3.createElement("div", { className: "airi-pet-stage" }, /* @__PURE__ */ React3.createElement(PetFace, { size: 54, speaking: speaking || busy }), /* @__PURE__ */ React3.createElement("div", { className: "airi-pet-bubble" }, hint)), /* @__PURE__ */ React3.createElement("div", { className: "airi-pet-log", ref: logRef }, messages.length === 0 && /* @__PURE__ */ React3.createElement("div", { className: "airi-pet-empty" }, "\u5DF2\u63A5\u5165 DeepSeek Harness \u5F53\u524D\u6A21\u578B\uFF0C\u65E0\u9700\u586B\u5199\u4EFB\u4F55 API Key\u3002", wake ? "" : " \u6253\u5F00\u9EA6\u514B\u98CE\u540E\u53EF\u4EE5\u8BED\u97F3\u53EB\u9192\u6211\u3002"), messages.map((message) => /* @__PURE__ */ React3.createElement("div", { className: "airi-pet-row", "data-role": message.role, key: message.id }, /* @__PURE__ */ React3.createElement("div", { className: "airi-pet-msg", "data-pending": message.pending ? "true" : "false" }, message.text || (message.pending ? "\u2026" : ""))))), error !== "" && /* @__PURE__ */ React3.createElement("div", { className: "airi-pet-error" }, error), /* @__PURE__ */ React3.createElement("div", { className: "airi-pet-input" }, /* @__PURE__ */ React3.createElement(
          "textarea",
          {
            value: draft,
            placeholder: wake ? "\u8BF4\u8BDD\uFF0C\u6216\u76F4\u63A5\u8F93\u5165\u2026" : "\u8F93\u5165\u5185\u5BB9\uFF0C\u56DE\u8F66\u53D1\u9001",
            onChange: (event) => setDraft(event.target.value),
            onKeyDown: (event) => {
              if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
                event.preventDefault();
                submit();
              }
            }
          }
        ), /* @__PURE__ */ React3.createElement("button", { type: "button", className: "airi-pet-send", disabled: busy || draft.trim() === "", onClick: submit }, busy ? "\u2026" : "\u53D1\u9001"))),
        !open && !idleHidden && (lastAnswer || interim || listening) && /* @__PURE__ */ React3.createElement(
          "button",
          {
            type: "button",
            className: "airi-pet-idle",
            "data-tone": lastAnswer ? "answer" : "hint",
            title: "\u5C55\u5F00\u5BF9\u8BDD",
            onClick: () => {
              setIdleHidden(true);
              setOpen(true);
            }
          },
          interim || lastAnswer || `\u6211\u5728\u542C\uFF0C\u8BF4\u300C${state?.wakeWord ?? "\u5C0F\u7231"}\u300D\u53EB\u6211`
        ),
        /* @__PURE__ */ React3.createElement(
          "button",
          {
            type: "button",
            className: "airi-pet-orb",
            "data-busy": busy ? "true" : "false",
            "data-listening": listening ? "true" : "false",
            "data-dragging": dragging ? "true" : "false",
            title: canVoice ? "AIRI \u684C\u5BA0\uFF08\u53EF\u62D6\u52A8\uFF0C\u652F\u6301\u8BED\u97F3\uFF09" : "AIRI \u684C\u5BA0\uFF08\u53EF\u62D6\u52A8\uFF09",
            "aria-expanded": open,
            onPointerDown: onOrbPointerDown,
            onPointerMove: onOrbPointerMove,
            onPointerUp: onOrbPointerUp
          },
          /* @__PURE__ */ React3.createElement(PetFace, { size: 76, speaking: speaking || busy })
        )
      ));
    }

    // src/client/index.jsx
    var index_default = {
      inject: ["slots"],
      apply(ctx) {
        ctx.slots.inject("shell.overlay", () => ctx.slots.register({
          name: "shell.overlay",
          id: "airi-pet.overlay",
          order: 60
        }, PetOverlay));
      }
    };

    return module.exports.default;
  },
});
