/**
 * Control panel for the bridge.
 *
 * One static document with no build step and no dependency: the bridge has to
 * stay usable when the stage app is down, so the page reads JSON endpoints that
 * the plugin already serves.
 *
 * @module @airi-dsh/bridge/ui
 */

/** Base path the page posts to, relative to wherever it was served from. */
export const UI_HTML = `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>AIRI bridge</title>
<style>
  :root { color-scheme: dark light; --bg:#12131a; --panel:#1b1d27; --line:#2c2f3d; --text:#e6e8f0; --muted:#9aa1b5; --accent:#7aa2ff; --ok:#5fd3a2; --warn:#ffb86b; }
  @media (prefers-color-scheme: light) { :root { --bg:#f6f7fb; --panel:#ffffff; --line:#e2e5ee; --text:#1b1d27; --muted:#5b6478; } }
  * { box-sizing: border-box; }
  body { margin:0; padding:28px 20px 48px; background:var(--bg); color:var(--text); font:14px/1.55 ui-sans-serif,system-ui,"Segoe UI",Roboto,"Noto Sans SC",sans-serif; }
  main { max-width: 720px; margin: 0 auto; display: grid; gap: 16px; }
  h1 { font-size: 18px; margin: 0 0 4px; }
  .sub { color: var(--muted); font-size: 13px; }
  section { background: var(--panel); border:1px solid var(--line); border-radius: 14px; padding:16px 18px; }
  section h2 { font-size: 13px; letter-spacing:.08em; text-transform: uppercase; color: var(--muted); margin:0 0 12px; font-weight:600; }
  label { display:block; font-size:13px; color: var(--muted); margin-bottom:6px; }
  select, input { width:100%; padding:9px 11px; border-radius:9px; border:1px solid var(--line); background: var(--bg); color: var(--text); font: inherit; }
  .row { display:flex; gap:10px; align-items:center; flex-wrap:wrap; }
  .row > * { flex: 0 1 auto; }
  button { padding:9px 14px; border-radius:9px; border:1px solid var(--line); background: var(--panel); color: var(--text); font: inherit; cursor:pointer; }
  button.primary { border-color: var(--accent); color: var(--accent); }
  button.danger { border-color: var(--warn); color: var(--warn); }
  button:disabled { opacity: .45; cursor: not-allowed; }
  code { font: 12px/1.5 ui-monospace,SFMono-Regular,Consolas,monospace; background: color-mix(in srgb, var(--line) 55%, transparent); padding: 2px 6px; border-radius: 6px; }
  .kv { display:grid; grid-template-columns: 96px 1fr; gap: 6px 12px; font-size: 13px; }
  .kv dt { color: var(--muted); }
  .kv dd { margin:0; word-break: break-all; }
  .dot { width:8px; height:8px; border-radius:50%; display:inline-block; margin-right:6px; background: var(--muted); }
  .dot.ok { background: var(--ok); }
  .dot.warn { background: var(--warn); }
  #log { font:12px/1.5 ui-monospace,SFMono-Regular,Consolas,monospace; white-space:pre-wrap; max-height:180px; overflow:auto; color: var(--muted); }
</style>
</head>
<body>
<main>
  <header>
    <h1>AIRI bridge</h1>
    <div class="sub">Harness 模型 → AIRI：无需在 AIRI 里配模型。<br>这条桥只转发文本，皮套、发声、语音识别仍由 AIRI 自己负责。</div>
  </header>

  <section>
    <h2>转发模型</h2>
    <label for="model">模型 id（留空则跟随 Harness 当前选择，可手填任意模型）</label>
    <input id="model" list="model-list" placeholder="例如 deepseek-v4.1-flash">
    <datalist id="model-list"></datalist>
    <div class="row" style="margin-top:12px">
      <button class="primary" id="save-model">保存</button>
      <button id="follow">跟随 Harness</button>
      <span class="sub" id="model-hint"></span>
    </div>
  </section>

  <section>
    <h2>Electron 皮套</h2>
    <div class="kv" style="margin-bottom:12px">
      <dt>状态</dt><dd><span class="dot" id="pet-dot"></span><span id="pet-state">读取中…</span></dd>
      <dt>进程</dt><dd id="pet-pid">—</dd>
      <dt>启动命令</dt><dd id="pet-cmd">—</dd>
    </div>
    <label for="pet-cmd-input">启动命令（保存在本机的桥状态里，不进仓库）</label>
    <input id="pet-cmd-input" placeholder="pnpm -F @proj-airi/stage-tamagotchi dev">
    <label for="pet-cwd-input" style="margin-top:8px">工作目录（留空用当前目录）</label>
    <input id="pet-cwd-input" placeholder="C:\path\to\airi">
    <div class="row" style="margin-top:10px">
      <button id="pet-save">保存命令</button>
      <span class="sub">进程输出写在桥状态目录的 airi.log</span>
    </div>
    <div class="row" style="margin-top:12px">
      <button class="primary" id="pet-start">启动</button>
      <button id="pet-restart">强制重启</button>
      <button class="danger" id="pet-stop">关闭</button>
    </div>
    <div class="sub" id="pet-hint" style="margin-top:10px"></div>
  </section>

  <section>
    <h2>桥</h2>
    <div class="kv">
      <dt>Base URL</dt><dd><code id="base">—</code></dd>
      <dt>当前模型</dt><dd id="current">—</dd>
      <dt>Persona</dt><dd id="persona">—</dd>
    </div>
  </section>

  <section>
    <h2>操作日志</h2>
    <div id="log">—</div>
  </section>
</main>
<script>
(function () {
  var logEl = document.getElementById('log')
  function log(message) {
    var line = new Date().toLocaleTimeString() + '  ' + message
    logEl.textContent = logEl.textContent === '—' ? line : line + '\\n' + logEl.textContent
  }
  function api(path, init) {
    return fetch(path, Object.assign({ headers: { 'content-type': 'application/json' } }, init || {}))
      .then(function (response) {
        return response.json().then(function (body) {
          if (!response.ok) throw new Error(body && body.error ? body.error : 'HTTP ' + response.status)
          return body
        })
      })
  }

  var state = null
  function render(data) {
    state = data
    var input = document.getElementById('model')
    var list = document.getElementById('model-list')
    var chosen = data.model || ''
    list.innerHTML = ''
    var seen = {}
    ;(data.models || []).forEach(function (item) {
      if (seen[item.id]) return
      seen[item.id] = true
      var option = document.createElement('option')
      option.value = item.id
      option.label = item.label || item.id
      list.appendChild(option)
    })
    if (document.activeElement !== input)
      input.value = chosen
    document.getElementById('model-hint').textContent = chosen
      ? '固定到该模型'
      : (data.current && data.current.ok ? ('跟随 Harness：' + (data.current.model || '')) : '跟随 Harness')
    document.getElementById('base').textContent = data.bridgeBaseUrl || '—'
    document.getElementById('current').textContent = data.current && data.current.ok ? (data.current.label || data.current.model) : ('不可用：' + (data.current && data.current.error || 'unknown'))
    document.getElementById('persona').textContent = data.persona ? data.persona : '空（由 AIRI 角色卡决定）'
    var pet = data.airi || {}
    document.getElementById('pet-dot').className = 'dot ' + (pet.running ? 'ok' : (pet.enabled ? '' : 'warn'))
    document.getElementById('pet-state').textContent = pet.running ? ('运行中 (pid ' + pet.pid + ')') : (pet.enabled ? '未运行' : '未启用（config 没有指定启动命令）')
    document.getElementById('pet-pid').textContent = pet.pid ? String(pet.pid) : '—'
    var line = pet.command ? (pet.command + ' ' + (pet.args || []).join(' ')) : '—'
    document.getElementById('pet-cmd').textContent = line
    if (document.activeElement !== document.getElementById('pet-cmd-input'))
      document.getElementById('pet-cmd-input').value = pet.command || ''
    if (document.activeElement !== document.getElementById('pet-cwd-input'))
      document.getElementById('pet-cwd-input').value = pet.cwd || ''
    document.getElementById('pet-start').disabled = !pet.enabled || pet.running
    document.getElementById('pet-restart').disabled = !pet.enabled || !pet.running
    document.getElementById('pet-stop').disabled = !pet.running
  }

  function refresh() {
    return api('./ui/state').then(render).catch(function (error) { log('读取状态失败：' + error.message) })
  }

  document.getElementById('save-model').addEventListener('click', function () {
    var value = document.getElementById('model').value
    api('./ui/model', { method: 'POST', body: JSON.stringify({ model: value }) })
      .then(function (body) { render(body); log('转发模型改为：' + (value || '跟随 Harness')) })
      .catch(function (error) { log('保存失败：' + error.message) })
  })
  document.getElementById('follow').addEventListener('click', function () {
    document.getElementById('model').value = ''
    document.getElementById('save-model').click()
  })
  document.getElementById('pet-save').addEventListener('click', function () {
    var command = document.getElementById('pet-cmd-input').value.trim()
    if (!command) { log('启动命令不能为空'); return }
    var parts = command.split(/\s+/)
    api('./ui/airi', {
      method: 'POST',
      body: JSON.stringify({ action: 'configure', command: parts[0], args: parts.slice(1), cwd: document.getElementById('pet-cwd-input').value.trim() }),
    })
      .then(function (body) { render(body); log('启动命令已保存') })
      .catch(function (error) { log('保存命令失败：' + error.message) })
  })
  ;['start', 'restart', 'stop'].forEach(function (action) {
    document.getElementById('pet-' + action).addEventListener('click', function () {
      api('./ui/airi', { method: 'POST', body: JSON.stringify({ action: action }) })
        .then(function (body) { render(body); log('Electron ' + action + ' 完成') })
        .catch(function (error) { log('Electron ' + action + ' 失败：' + error.message); refresh() })
    })
  })
  refresh()
})()
</script>
</body>
</html>
`
