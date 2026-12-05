/**
 * Copy for the settings section.
 *
 * The strings live here instead of `locale/*.json`, which the bundle manifest
 * uses for the plugin list: a settings section needs its label synchronously at
 * registration time, and asking the locale service to bind a namespace that the
 * engine has not registered yet throws.
 */

const messages = {
  en: {
    nav: 'AIRI bridge',
    loading: 'Reading the bridge state…',
    retry: 'Retry',
    intro: 'AIRI runs as its own app and chats through the model this Harness already selected. This page changes what the bridge forwards and controls the AIRI window.',
    modelHeading: 'Forwarded model',
    currentModel: 'Harness model',
    forwardModel: 'Forward',
    forwardPlaceholder: 'leave empty to follow the Harness',
    save: 'Save',
    follow: 'Follow Harness',
    modelHint: 'The bridge lists the model ids the provider registry can name. A provider that loads its list on demand stays empty here, so a typed id is accepted too.',
    appHeading: 'AIRI window',
    appState: 'State',
    running: 'running (pid {pid})',
    stopped: 'stopped',
    notConfigured: 'no launch command saved',
    command: 'Command',
    commandPlaceholder: 'pnpm -F @proj-airi/stage-tamagotchi dev',
    workdir: 'Workdir',
    workdirPlaceholder: 'the AIRI checkout',
    saveCommand: 'Save command',
    commandSaved: 'Launch command saved.',
    start: 'Start',
    restart: 'Restart',
    stop: 'Stop',
    started: 'AIRI is starting. The window shows a progress bar until the stage app loads.',
    restarted: 'AIRI restarted.',
    stoppedAction: 'AIRI stopped.',
    appHint: 'A development launch shows the build progress bar. A production launch (electron-vite preview or a packaged build) has none, so only the transparent character window appears.',
    bridgeHeading: 'Bridge',
    baseUrl: 'Base URL',
    persona: 'Persona',
    personaEmpty: 'empty, the AIRI character card owns it',
    version: 'Version',
    refresh: 'Refresh',
    devNote: 'Output of the launched app goes to the bridge state directory (airi.log).',
  },
  zh: {
    nav: 'AIRI 桥',
    loading: '正在读取桥状态…',
    retry: '重试',
    intro: 'AIRI 以自己的进程运行，通过宿主机已选好的模型聊天。这一页决定桥转发哪个模型，并控制 AIRI 窗口。',
    modelHeading: '转发模型',
    currentModel: '宿主模型',
    forwardModel: '转发',
    forwardPlaceholder: '留空则跟随宿主选择',
    save: '保存',
    follow: '跟随宿主',
    modelHint: '这里只列出模型中转站能报出 id 的条目；按需加载列表的提供商会显示为空，因此也可以直接手填模型 id。',
    appHeading: 'AIRI 窗口',
    appState: '状态',
    running: '运行中（pid {pid}）',
    stopped: '已停止',
    notConfigured: '尚未保存启动命令',
    command: '命令',
    commandPlaceholder: 'pnpm -F @proj-airi/stage-tamagotchi dev',
    workdir: '工作目录',
    workdirPlaceholder: 'AIRI 仓库路径',
    saveCommand: '保存命令',
    commandSaved: '启动命令已保存。',
    start: '启动',
    restart: '强制重启',
    stop: '关闭',
    started: 'AIRI 正在启动，皮套加载完成前窗口上只有进度条。',
    restarted: 'AIRI 已重启。',
    stoppedAction: 'AIRI 已关闭。',
    appHint: '开发模式启动会先构建前端，那个阶段会有底部进度条；生产模式（electron-vite preview 或打包后的应用）没有进度条，只剩透明皮套窗口。',
    bridgeHeading: '桥',
    baseUrl: 'Base URL',
    persona: 'Persona',
    personaEmpty: '空，由 AIRI 角色卡决定',
    version: '版本',
    refresh: '刷新',
    devNote: '被启动应用的输出写在桥的状态目录里（airi.log）。',
  },
}

/** Pick the table for the reader's language and interpolate `{name}` slots. */
export function createT() {
  const language = String((typeof navigator !== 'undefined' && navigator.language) || '')
  const table = language.toLowerCase().startsWith('zh') ? messages.zh : messages.en
  return (key, values) => {
    const text = table[key] ?? messages.en[key] ?? key
    if (!values)
      return text
    return text.replace(/\{(\w+)\}/g, (match, name) => (name in values ? String(values[name]) : match))
  }
}
