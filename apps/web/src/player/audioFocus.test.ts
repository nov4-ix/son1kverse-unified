import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  getAudioOwner,
  releaseAudioFocus,
  requestAudioFocus,
  subscribeAudioFocus,
} from './audioFocus'

afterEach(() => {
  const owner = getAudioOwner()
  if (owner !== null) releaseAudioFocus(owner)
})

describe('audioFocus', () => {
  it('notifica a los suscriptores cuando cambia el dueño del audio', () => {
    const listener = vi.fn()
    const unsubscribe = subscribeAudioFocus(listener)
    expect(listener).toHaveBeenLastCalledWith(null)

    requestAudioFocus('global-player')
    expect(getAudioOwner()).toBe('global-player')
    expect(listener).toHaveBeenLastCalledWith('global-player')

    requestAudioFocus('studio-daw')
    expect(getAudioOwner()).toBe('studio-daw')
    expect(listener).toHaveBeenLastCalledWith('studio-daw')

    unsubscribe()
  })

  it('solo libera el foco el dueño activo', () => {
    requestAudioFocus('global-player')
    releaseAudioFocus('inline-audio')
    expect(getAudioOwner()).toBe('global-player')

    releaseAudioFocus('global-player')
    expect(getAudioOwner()).toBeNull()
  })

  it('no vuelve a emitir si el mismo dueño pide foco de nuevo', () => {
    const listener = vi.fn()
    const unsubscribe = subscribeAudioFocus(listener)
    requestAudioFocus('global-player')
    listener.mockClear()
    requestAudioFocus('global-player')
    expect(listener).not.toHaveBeenCalled()
    unsubscribe()
  })
})
