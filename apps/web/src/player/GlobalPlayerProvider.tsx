import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { ApiError, fetchAuthorizedBlob } from '../lib/api'
import { useAuth } from '../context/AuthContext'
import { AudioEngine } from '../studio/audio/audioEngine'
import { releaseAudioFocus, requestAudioFocus, subscribeAudioFocus } from './audioFocus'
import {
  clampVolume,
  nextRepeatMode,
  type PlayerTrack,
  type RepeatMode,
} from './playerModel'

const PLAYER_OWNER = 'son1k-global-player'

export type GlobalPlayerContextValue = {
  queue: PlayerTrack[]
  currentIndex: number
  current: PlayerTrack | null
  isPlaying: boolean
  isLoading: boolean
  duration: number
  volume: number
  muted: boolean
  repeat: RepeatMode
  error: string | null
  expanded: boolean
  playTrack: (track: PlayerTrack, queue?: PlayerTrack[]) => void
  playQueue: (tracks: PlayerTrack[], index: number) => void
  togglePlay: () => void
  next: () => void
  previous: () => void
  seek: (seconds: number) => void
  setVolume: (value: number) => void
  toggleMute: () => void
  cycleRepeat: () => void
  setExpanded: (value: boolean) => void
  toggleExpanded: () => void
  selectQueueItem: (index: number) => void
  removeFromQueue: (id: string) => void
  clear: () => void
  retry: () => void
}

const GlobalPlayerContext = createContext<GlobalPlayerContextValue | null>(null)
const GlobalPlayerTimeContext = createContext<number>(0)

function sameTrack(a: PlayerTrack | null, b: PlayerTrack): boolean {
  return a !== null && a.id === b.id && a.audioUrl === b.audioUrl
}

export function GlobalPlayerProvider({ children }: { children: ReactNode }) {
  const { token, logout } = useAuth()
  const engine = useMemo(() => new AudioEngine(), [])

  const [queue, setQueue] = useState<PlayerTrack[]>([])
  const [currentIndex, setCurrentIndex] = useState(0)
  const [isPlaying, setIsPlaying] = useState(false)
  const [isLoading, setIsLoading] = useState(false)
  const [duration, setDuration] = useState(0)
  const [currentTime, setCurrentTime] = useState(0)
  const [volume, setVolumeState] = useState(0.8)
  const [muted, setMuted] = useState(false)
  const [repeat, setRepeat] = useState<RepeatMode>('off')
  const [error, setError] = useState<string | null>(null)
  const [expanded, setExpanded] = useState(false)
  const [loadAttempt, setLoadAttempt] = useState(0)

  const autoplayRef = useRef(false)
  const loadIdRef = useRef(0)
  const current = queue[currentIndex] ?? null
  const currentRef = useRef<PlayerTrack | null>(current)
  const queueRef = useRef<PlayerTrack[]>(queue)
  const indexRef = useRef(currentIndex)
  const repeatRef = useRef<RepeatMode>(repeat)
  const endedRef = useRef<() => void>(() => {})

  currentRef.current = current
  queueRef.current = queue
  indexRef.current = currentIndex
  repeatRef.current = repeat

  useEffect(
    () => () => {
      loadIdRef.current += 1
      engine.dispose()
    },
    [engine],
  )

  useEffect(() => {
    engine.setVolume(muted ? 0 : volume)
  }, [engine, muted, volume])

  useEffect(
    () => subscribeAudioFocus((owner) => {
      if (owner === PLAYER_OWNER) return
      if (!engine.getIsPlaying()) return
      engine.stop()
      setIsPlaying(false)
      setCurrentTime(engine.getPosition())
    }),
    [engine],
  )

  useEffect(() => {
    if (token !== null) return
    loadIdRef.current += 1
    engine.stop()
    engine.load(null)
    releaseAudioFocus(PLAYER_OWNER)
    setQueue([])
    setCurrentIndex(0)
    setIsPlaying(false)
    setIsLoading(false)
    setDuration(0)
    setCurrentTime(0)
    setError(null)
    setExpanded(false)
    autoplayRef.current = false
  }, [engine, token])

  useEffect(() => {
    if (current === null) {
      loadIdRef.current += 1
      engine.stop()
      engine.load(null)
      releaseAudioFocus(PLAYER_OWNER)
      setIsPlaying(false)
      setIsLoading(false)
      setDuration(0)
      setCurrentTime(0)
      setError(null)
      return
    }

    if (token === null) {
      setError('La sesión expiró. Vuelve a entrar para escuchar tus grietas.')
      return
    }

    const track = current
    const shouldPlay = autoplayRef.current
    const loadId = ++loadIdRef.current
    const controller = new AbortController()

    autoplayRef.current = false
    engine.stop()
    engine.load(null)
    setIsPlaying(false)
    setCurrentTime(0)
    setDuration(0)
    setIsLoading(true)
    setError(null)

    void (async () => {
      try {
        const blob = await fetchAuthorizedBlob(track.audioUrl, token, controller.signal)
        if (loadId !== loadIdRef.current) return
        const data = await blob.arrayBuffer()
        if (loadId !== loadIdRef.current) return
        const buffer = await engine.decode(data)
        if (loadId !== loadIdRef.current) return

        engine.load(buffer)
        setDuration(buffer.duration)
        setIsLoading(false)

        if (shouldPlay) {
          requestAudioFocus(PLAYER_OWNER)
          await engine.play()
          if (loadId !== loadIdRef.current) return
          setIsPlaying(engine.getIsPlaying())
          setCurrentTime(engine.getPosition())
        }
      } catch (cause) {
        if (loadId !== loadIdRef.current || controller.signal.aborted) return
        if (cause instanceof ApiError && cause.status === 401) {
          logout()
          return
        }
        setIsLoading(false)
        setIsPlaying(false)
        releaseAudioFocus(PLAYER_OWNER)
        setError('El audio no está disponible. Revisa la generación o inténtalo de nuevo.')
      }
    })()

    return () => {
      controller.abort()
    }
  }, [current, engine, logout, loadAttempt, token])

  useEffect(() => {
    if (!isPlaying) return
    let frame = 0
    let lastPaint = 0

    const tick = (now: number) => {
      if (now - lastPaint >= 90) {
        lastPaint = now
        setCurrentTime(engine.getPosition())
        if (!engine.getIsPlaying()) {
          setIsPlaying(false)
          return
        }
      }
      frame = requestAnimationFrame(tick)
    }

    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [engine, isPlaying])

  useEffect(() => {
    engine.setOnEnded(() => {
      endedRef.current()
    })
    return () => engine.setOnEnded(null)
  }, [engine])

  endedRef.current = () => {
    const activeQueue = queueRef.current
    const index = indexRef.current
    const mode = repeatRef.current

    if (mode === 'one') {
      engine.seek(0)
      requestAudioFocus(PLAYER_OWNER)
      void engine.play().then(() => {
        setIsPlaying(engine.getIsPlaying())
      }).catch(() => {
        setIsPlaying(false)
      })
      setCurrentTime(0)
      return
    }

    if (index < activeQueue.length - 1) {
      autoplayRef.current = true
      setCurrentIndex(index + 1)
      return
    }

    if (mode === 'all' && activeQueue.length > 0) {
      if (activeQueue.length > 1) {
        autoplayRef.current = true
        setCurrentIndex(0)
        return
      }
      engine.seek(0)
      requestAudioFocus(PLAYER_OWNER)
      void engine.play().then(() => {
        setIsPlaying(engine.getIsPlaying())
      }).catch(() => {
        setIsPlaying(false)
      })
      setCurrentTime(0)
      return
    }

    releaseAudioFocus(PLAYER_OWNER)
    setIsPlaying(false)
    setCurrentTime(engine.getDuration())
  }

  const playQueue = useCallback((tracks: PlayerTrack[], index: number) => {
    if (tracks.length === 0) return
    engine.primeContext()
    const safeIndex = Math.min(Math.max(0, index), tracks.length - 1)
    autoplayRef.current = true
    setQueue(tracks)
    setCurrentIndex(safeIndex)
  }, [engine])

  const playTrack = useCallback((track: PlayerTrack, nextQueue?: PlayerTrack[]) => {
    engine.primeContext()
    if (sameTrack(currentRef.current, track)) {
      if (isLoading) return
      if (engine.getDuration() === 0) {
        autoplayRef.current = true
        setLoadAttempt((value) => value + 1)
        return
      }
      if (engine.getIsPlaying()) {
        engine.stop()
        releaseAudioFocus(PLAYER_OWNER)
        setIsPlaying(false)
        setCurrentTime(engine.getPosition())
        return
      }
      requestAudioFocus(PLAYER_OWNER)
      void engine.play().then(() => {
        setIsPlaying(engine.getIsPlaying())
        setCurrentTime(engine.getPosition())
      }).catch(() => {
        setIsPlaying(false)
        setError('No se pudo iniciar la reproducción.')
      })
      return
    }

    const tracks = nextQueue !== undefined && nextQueue.length > 0 ? nextQueue : [track]
    const index = tracks.findIndex((item) => item.id === track.id)
    playQueue(tracks, index >= 0 ? index : 0)
  }, [engine, isLoading, playQueue])

  const togglePlay = useCallback(() => {
    if (currentRef.current === null || isLoading) return
    engine.primeContext()
    if (engine.getIsPlaying()) {
      engine.stop()
      releaseAudioFocus(PLAYER_OWNER)
      setIsPlaying(false)
      setCurrentTime(engine.getPosition())
      return
    }
    requestAudioFocus(PLAYER_OWNER)
    void engine.play().then(() => {
      setIsPlaying(engine.getIsPlaying())
      setCurrentTime(engine.getPosition())
    }).catch(() => {
      setIsPlaying(false)
      setError('No se pudo iniciar la reproducción.')
    })
  }, [engine, isLoading])

  const next = useCallback(() => {
    const activeQueue = queueRef.current
    if (activeQueue.length === 0) return
    const index = indexRef.current
    if (index < activeQueue.length - 1) {
      autoplayRef.current = true
      setCurrentIndex(index + 1)
      return
    }
    if (repeatRef.current === 'all') {
      if (activeQueue.length === 1) {
        engine.seek(0)
        setCurrentTime(0)
        return
      }
      autoplayRef.current = true
      setCurrentIndex(0)
      return
    }
    engine.stop()
    releaseAudioFocus(PLAYER_OWNER)
    setIsPlaying(false)
    setCurrentTime(engine.getPosition())
  }, [engine])

  const previous = useCallback(() => {
    const activeQueue = queueRef.current
    if (activeQueue.length === 0) return
    if (engine.getPosition() > 3) {
      engine.seek(0)
      setCurrentTime(0)
      return
    }
    const index = indexRef.current
    if (index > 0) {
      autoplayRef.current = true
      setCurrentIndex(index - 1)
      return
    }
    if (repeatRef.current === 'all') {
      if (activeQueue.length === 1) {
        engine.seek(0)
        setCurrentTime(0)
        return
      }
      autoplayRef.current = true
      setCurrentIndex(activeQueue.length - 1)
      return
    }
    engine.seek(0)
    setCurrentTime(0)
  }, [engine])

  const seek = useCallback((seconds: number) => {
    engine.seek(seconds)
    setCurrentTime(engine.getPosition())
  }, [engine])

  const setVolume = useCallback((value: number) => {
    const nextVolume = clampVolume(value)
    setVolumeState(nextVolume)
    if (nextVolume > 0) setMuted(false)
  }, [])

  const toggleMute = useCallback(() => {
    setMuted((value) => !value)
  }, [])

  const cycleRepeat = useCallback(() => {
    setRepeat((mode) => nextRepeatMode(mode))
  }, [])

  const toggleExpanded = useCallback(() => {
    setExpanded((value) => !value)
  }, [])

  const selectQueueItem = useCallback((index: number) => {
    if (index < 0 || index >= queueRef.current.length) return
    engine.primeContext()
    if (index === indexRef.current) {
      togglePlay()
      return
    }
    autoplayRef.current = true
    setCurrentIndex(index)
  }, [engine, togglePlay])

  const removeFromQueue = useCallback((id: string) => {
    const activeQueue = queueRef.current
    const target = activeQueue.findIndex((track) => track.id === id)
    if (target === -1) return

    const nextQueue = activeQueue.filter((track) => track.id !== id)
    if (nextQueue.length === 0) {
      loadIdRef.current += 1
      engine.stop()
      engine.load(null)
      releaseAudioFocus(PLAYER_OWNER)
      setQueue([])
      setCurrentIndex(0)
      setIsPlaying(false)
      setIsLoading(false)
      setDuration(0)
      setCurrentTime(0)
      setError(null)
      setExpanded(false)
      return
    }

    if (target < indexRef.current) {
      setQueue(nextQueue)
      setCurrentIndex(indexRef.current - 1)
      return
    }

    if (target === indexRef.current) {
      autoplayRef.current = engine.getIsPlaying()
      setQueue(nextQueue)
      setCurrentIndex(Math.min(indexRef.current, nextQueue.length - 1))
      return
    }

    setQueue(nextQueue)
  }, [engine])

  const clear = useCallback(() => {
    loadIdRef.current += 1
    engine.stop()
    engine.load(null)
    releaseAudioFocus(PLAYER_OWNER)
    setQueue([])
    setCurrentIndex(0)
    setIsPlaying(false)
    setIsLoading(false)
    setDuration(0)
    setCurrentTime(0)
    setError(null)
    setExpanded(false)
    autoplayRef.current = false
  }, [engine])

  const retry = useCallback(() => {
    autoplayRef.current = true
    setLoadAttempt((value) => value + 1)
  }, [])

  useEffect(() => {
    if (typeof document === 'undefined') return
    document.body.classList.toggle('has-global-player', current !== null)
    return () => {
      document.body.classList.remove('has-global-player')
    }
  }, [current])

  useEffect(() => {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return
    if (current === null) {
      navigator.mediaSession.metadata = null
      return
    }

    navigator.mediaSession.metadata = typeof MediaMetadata !== 'undefined'
      ? new MediaMetadata({
          title: current.title,
          artist: 'SON1KVERS3',
          album: current.subtitle ?? undefined,
        })
      : null

    navigator.mediaSession.setActionHandler('play', () => togglePlay())
    navigator.mediaSession.setActionHandler('pause', () => togglePlay())
    navigator.mediaSession.setActionHandler('previoustrack', () => previous())
    navigator.mediaSession.setActionHandler('nexttrack', () => next())
    navigator.mediaSession.setActionHandler('seekbackward', () => seek(Math.max(0, engine.getPosition() - 10)))
    navigator.mediaSession.setActionHandler('seekforward', () => seek(engine.getPosition() + 10))
    navigator.mediaSession.setActionHandler('seekto', (details) => {
      if (typeof details.seekTime === 'number') seek(details.seekTime)
    })

    return () => {
      navigator.mediaSession.setActionHandler('play', null)
      navigator.mediaSession.setActionHandler('pause', null)
      navigator.mediaSession.setActionHandler('previoustrack', null)
      navigator.mediaSession.setActionHandler('nexttrack', null)
      navigator.mediaSession.setActionHandler('seekbackward', null)
      navigator.mediaSession.setActionHandler('seekforward', null)
      navigator.mediaSession.setActionHandler('seekto', null)
    }
  }, [current, engine, next, previous, seek, togglePlay])

  useEffect(() => {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return
    navigator.mediaSession.playbackState = isPlaying ? 'playing' : 'paused'
  }, [isPlaying])

  useEffect(() => {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return
    if (current === null || !Number.isFinite(duration) || duration <= 0) return
    try {
      navigator.mediaSession.setPositionState({
        duration,
        playbackRate: 1,
        position: Math.min(Math.max(0, currentTime), duration),
      })
    } catch {
      // Algunos navegadores rechazan estados de posición transitorios.
    }
  }, [current, currentTime, duration])

  const value = useMemo<GlobalPlayerContextValue>(() => ({
    queue,
    currentIndex,
    current,
    isPlaying,
    isLoading,
    duration,
    volume,
    muted,
    repeat,
    error,
    expanded,
    playTrack,
    playQueue,
    togglePlay,
    next,
    previous,
    seek,
    setVolume,
    toggleMute,
    cycleRepeat,
    setExpanded,
    toggleExpanded,
    selectQueueItem,
    removeFromQueue,
    clear,
    retry,
  }), [
    clear,
    current,
    currentIndex,
    cycleRepeat,
    duration,
    error,
    expanded,
    isLoading,
    isPlaying,
    muted,
    next,
    playQueue,
    playTrack,
    previous,
    queue,
    removeFromQueue,
    repeat,
    retry,
    seek,
    selectQueueItem,
    setExpanded,
    setVolume,
    toggleExpanded,
    toggleMute,
    togglePlay,
    volume,
  ])

  return (
    <GlobalPlayerContext.Provider value={value}>
      <GlobalPlayerTimeContext.Provider value={currentTime}>
        {children}
      </GlobalPlayerTimeContext.Provider>
    </GlobalPlayerContext.Provider>
  )
}

export function useGlobalPlayer(): GlobalPlayerContextValue {
  const context = useContext(GlobalPlayerContext)
  if (context === null) {
    throw new Error('useGlobalPlayer debe usarse dentro de GlobalPlayerProvider')
  }
  return context
}

export function useGlobalPlayerTime(): number {
  return useContext(GlobalPlayerTimeContext)
}
