# AIRI client trim (planned)

Status: in progress. The `dsh` provider and the provider scope filter are
implemented. Page deletion and promotion removal are not.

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

## Implemented

- `packages/provider-inference/src/providers/local/dsh/index.ts` defines the
  `dsh` chat provider. It needs one base URL and no key.
- `packages/stage-ui/src/libs/providers/scope.ts` keeps a named allow-list of
  chat providers. The provider store applies it when it builds the catalogue
  metadata, which is the surface the settings navigation, the provider page,
  and every model picker read. Definitions stay registered, so runtime callers
  and stored configuration keep working. Speech, transcription, and vision
  definitions pass through untouched.
- i18n keys `settings.pages.providers.provider.dsh.{title,description}` in
  `en` and `zh-Hans`.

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
