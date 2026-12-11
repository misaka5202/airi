# 只读观察（Observe）

桌宠判断"你在干什么"的第一个数据源。全部是**读**操作，没有任何写入、删除、启动进程或外网请求。

## 接口

```
GET /v1/observe/snapshot?horizon=240&fresh=1
```

| 参数 | 默认 | 说明 |
| --- | --- | --- |
| `horizon` | 240 | 回看窗口（分钟），限制在 10–1440 |
| `fresh` | 0 | 跳过 30 秒缓存，强制重算 |

返回：

```json
{
  "ok": true,
  "cached": false,
  "generatedAt": "2026-12-11T09:58:27.000Z",
  "horizonMinutes": 240,
  "counts": { "files": 75, "processes": 6, "hasForeground": false, "hasClipboard": true },
  "items": [
    { "kind": "clipboard", "score": 0.9, "text": "/rewind-plugin @36910 chat", "why": "current clipboard" },
    { "kind": "file", "score": 0.86, "text": "Users/misaka/.../dsh-bridge/observe.js", "why": "edited source file" },
    { "kind": "process", "score": 0.55, "text": "notepad++ — C:\\Users\\misaka\\.dsh\\AGENTS.md", "why": "started recently" }
  ]
}
```

## 排序规则

分数 = 新鲜度 × 类型权重，再按类型分配名额：

| 类型 | 权重 | 名额 | 含义 |
| --- | --- | --- | --- |
| `window` | 1.0 | 1 | 当前前台窗口标题 |
| `clipboard` | 0.9 | 1 | 剪贴板内容（截断 240 字） |
| `file` | 0.75（源码 ×1.15） | 12 | 窗口内修改过的文件，按 mtime |
| `process` | 0.55 | 8 | 最近启动且带主窗口标题的进程 |

按类型给名额是必须的：全局排序时 `.dsh/storages` 里几百个会话文件会把进程和窗口全部挤掉（实测 474 个文件 → 前 200 名里 0 个进程）。

## 隐私与权限边界

- 只读：`readdir` / `stat` 和一次 PowerShell 查询，代码里没有 `write`/`unlink`/`spawn` 之外的写操作（`spawn` 只用于 `powershell` 查询本身）
- 跳过密钥类文件：`.env*`、`id_rsa`、`*.pem`、`*.pfx`、`credentials.json`、`cookies.sqlite`
- 跳过体积与噪声目录：`node_modules`、`.git`、`dist`、`out`、`venv`、`site-packages`、`models`、`saves`、`storages`、`attachments`
- 默认根目录只有工作区和 `~/.dsh`；`D:/fx-s` 需要显式传入
- 递归深度 3，单次最多采 4×limit 个候选

## 性能

| 步骤 | 耗时 |
| --- | --- |
| PowerShell 快照（进程 + 剪贴板 + 前台） | 1.4 s |
| 文件遍历（工作区 + `~/.dsh`，深度 3） | 5–6 s |
| 合计 | 约 6.3 s |

因此接口默认缓存 30 秒；桌宠侧按 60 秒一次的节奏拉取即可。

## 已知缺陷

1. **前台窗口拿不到**：`GetForegroundWindow()` 在非交互 PowerShell 里返回 0，`counts.hasForeground` 一直是 `false`。备选方案是 `UIAutomationClient` 的 `AutomationElement.FocusedElement.Current.Name`，或让 Electron 主进程上报（`app.on('browser-window-focus')`）。
2. **`.dsh/storages` 之外还有噪声**：目前靠目录名过滤，个别项目（如 `popcat-pc/x/`）仍会占满文件名额，需要按项目加 skip 规则。
3. 进程只看"最近启动"，不看 CPU/内存，判断"在写代码"主要还是靠文件 mtime 和剪贴板。
