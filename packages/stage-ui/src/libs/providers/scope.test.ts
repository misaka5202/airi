import type { ProviderDefinition } from './types'

import { describe, expect, it } from 'vitest'

import { scopeProviderDefinitions } from './scope'

const definition = (id: string, tasks: string[] = ['chat']) => ({ id, tasks }) as unknown as ProviderDefinition

describe('scopeProviderDefinitions', () => {
  it('keeps the Harness chat provider', () => {
    const scoped = scopeProviderDefinitions([definition('dsh')])
    expect(scoped.map(entry => entry.id)).toEqual(['dsh'])
  })

  it('keeps the local chat runtimes', () => {
    const scoped = scopeProviderDefinitions([
      definition('ollama'),
      definition('lm-studio'),
      definition('openai-compatible'),
    ])
    expect(scoped.map(entry => entry.id)).toEqual(['ollama', 'lm-studio', 'openai-compatible'])
  })

  it('drops a text-generation provider, which the catalogue groups as chat', () => {
    expect(scopeProviderDefinitions([definition('official-provider', ['text-generation'])])).toEqual([])
  })

  it('drops cloud chat providers that the Harness bridge replaces', () => {
    const scoped = scopeProviderDefinitions([
      definition('dsh'),
      definition('openai'),
      definition('anthropic'),
      definition('official-provider', ['text-generation']),
      definition('google-generative-ai'),
    ])
    expect(scoped.map(entry => entry.id)).toEqual(['dsh'])
  })

  it('keeps speech and transcription providers regardless of id', () => {
    const scoped = scopeProviderDefinitions([
      definition('browser-web-speech-api', ['text-to-speech']),
      definition('elevenlabs', ['text-to-speech']),
      definition('sherpaw-transcription', ['automatic-speech-recognition']),
      definition('openai', ['chat']),
    ])
    expect(scoped.map(entry => entry.id)).toEqual([
      'browser-web-speech-api',
      'elevenlabs',
      'sherpaw-transcription',
    ])
  })

  it('preserves the incoming order', () => {
    const scoped = scopeProviderDefinitions([
      definition('ollama'),
      definition('dsh'),
      definition('anthropic'),
      definition('lm-studio'),
    ])
    expect(scoped.map(entry => entry.id)).toEqual(['ollama', 'dsh', 'lm-studio'])
  })
})
