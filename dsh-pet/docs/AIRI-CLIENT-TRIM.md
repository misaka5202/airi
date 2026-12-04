# AIRI client trim (planned)

Status: planned. Nothing in this document is implemented yet. The shipped
plugin in this directory is the first half of the work.

## Goal

Turn the forked AIRI client into a DeepSeek Harness front end:

- One chat surface that talks to the Harness model route.
- No built-in provider catalogue, no provider promotion cards.
- Keep the character store, the model library, and the modules store.

## Bridge that exists today

`/airi-pet/api/v1` is OpenAI compatible. The AIRI stage app can add a single
provider definition that points at it:

| Field | Value |
| --- | --- |
| id | `dsh` |
| baseUrl | `http://127.0.0.1:<port>/airi-pet/api/v1/` |
| apiKey | empty (`bridgeToken` when the row sets one) |
| tasks | `chat` |

Because the base URL is the only setting, the stage app needs no key screen,
no model catalogue download, and no per-provider form.

## Removal list

| Path | Action |
| --- | --- |
| `packages/stage-pages/src/pages/settings/providers/**` | drop the page and its navigation entry |
| `packages/provider-inference/src/providers/cloud/**` | keep the OpenAI-compatible template only |
| Provider promotion cards | remove the promo block from provider pages |
| `packages/stage-pages/src/pages/settings/modules/**` | keep, including the module store |
| `packages/stage-pages/src/pages/settings/airi-card/**` | keep |
| `packages/stage-pages/src/pages/settings/model-library/**` | keep, read models from the bridge |

## Order of work

1. Add the `dsh` provider definition and its i18n keys.
2. Delete the provider settings page and its route and icon.
3. Remove promotion markup from the remaining provider views.
4. Build the stage app in the bundle workflow and serve it from the host half.
5. Verify the store pages still load and set the chat model from the bridge.
