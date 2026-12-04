import type { ProviderDefinition } from './types'

import { describe, expect, it } from 'vitest'

import { scopeProviderDefinitions } from './scope'

const definition = (id: string, tasks: string[] = ['chat']) => ({ id, tasks }) as unknown as ProviderDefinition

describe('scopeProviderDefinitions', () => {
  it('keeps the Harness chat provider', () => {
    const scoped = scopeProviderDefinitions([definition('dsh')])
    expect(scoped.map(entry => entry.id)).toEqual(['dsh'])
  })

  it('drops cloud providers that the Harness bridge replaces', () => {
    const scoped = scopeProviderDefinitions([
      definition('dsh'),
      definition('openai'),
      definition('anthropic'),
      definition('official-provider'),
      definition('google-generative-ai'),
    ])
    expect(scoped.map(entry => entry.id)).toEqual(['dsh'])
  })

  it('keeps local speech runtimes for the pet voice', () => {
    const scoped = scopeProviderDefinitions([
      definition('browser-web-speech-api', ['text-to-speech']),
      definition('kokoro-local', ['text-to-speech']),
      definition('elevenlabs', ['text-to-speech']),
    ])
    expect(scoped.map(entry => entry.id)).toEqual(['browser-web-speech-api', 'kokoro-local'])
  })

  it('preserves the incoming order', () => {
    const scoped = scopeProviderDefinitions([definition('ollama'), definition('dsh'), definition('lm-studio')])
    expect(scoped.map(entry => entry.id)).toEqual(['ollama', 'dsh', 'lm-studio'])
  })

  it('returns an empty list when nothing is allowed', () => {
    expect(scopeProviderDefinitions([definition('openai')])).toEqual([])
  })
})
