export type AudioOwner = string

type AudioFocusListener = (owner: AudioOwner | null) => void

let activeOwner: AudioOwner | null = null
const listeners = new Set<AudioFocusListener>()

function emit(): void {
  listeners.forEach((listener) => listener(activeOwner))
}

export function getAudioOwner(): AudioOwner | null {
  return activeOwner
}

export function requestAudioFocus(owner: AudioOwner): void {
  if (activeOwner === owner) return
  activeOwner = owner
  emit()
}

export function releaseAudioFocus(owner: AudioOwner): void {
  if (activeOwner !== owner) return
  activeOwner = null
  emit()
}

export function subscribeAudioFocus(listener: AudioFocusListener): () => void {
  listeners.add(listener)
  listener(activeOwner)
  return () => {
    listeners.delete(listener)
  }
}
