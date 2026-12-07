# Factorio control

AIRI's chat tools act in Factorio through this bridge. The browser never talks
to RCON: a tool call becomes one HTTP request, and the bridge builds the Lua that
`autorio` expects.

```
AIRI chat tool -> bridge /panel/factorio/* -> factorio-rcon-api :24180 -> mod autorio
```

## Routes

| Route | Body | Effect |
| --- | --- | --- |
| `GET /airi-pet/api/panel/factorio/state` | - | players, the index the tools act on, the inventory |
| `POST .../factorio/command` | `{ input }` | one command, must start with `silent-command ` or `/c ` |
| `POST .../factorio/ops` | `{ calls: [{ fn, args }] }` | up to six `autorio_operations` calls, in order |
| `POST .../factorio/say` | `{ text }` | one line in the game chat |

`/health` reports `factorio: { enabled, reachable }`, so AIRI registers the tools
only while a game answers.

## Config

```yaml
- id: airi-bridge
  config:
    factorio:
      enabled: true
      rconUrl: 'http://127.0.0.1:24180'
```

## Starting the game

`scripts/run-windows.ps1 -WithClient` starts the server, the wrapper, the agent
and a client from the same install. See `airi-factorio/WINDOWS-INSTALL.md`.

## Behaviour worth knowing

- `silent-command` swallows `rcon.print`, so a read goes through `/c`. The game
  echoes that command into chat; reads are on demand and rare for that reason.
- Factorio 2.x has no `game.create_player`, so a script cannot give the agent a
  named player slot. The tools act on a connected player when one exists, else
  on player 1.
- An operation name must be a Lua identifier: `walk_to_entity`, not
  `walk-to-entity`. The bridge refuses anything else, so no tool can inject Lua.
- `say` carries the text in a long bracket with the closing sequence defused.
