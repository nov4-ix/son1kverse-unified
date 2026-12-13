import { useEffect, useRef, type CSSProperties } from 'react'
import { PlatformLogo } from '@son1k/shared-ui'
import { useStudio } from '../context/StudioContext'
import { useSystemMode } from '../context/SystemModeContext'
import { useGlobalPlayer } from './GlobalPlayerProvider'
import {
  CloseIcon,
  GhostIcon,
  MutedIcon,
  NextIcon,
  PauseIcon,
  PlayIcon,
  PreviousIcon,
  RepeatIcon,
  RepeatOnceIcon,
  SpinnerIcon,
  TrashIcon,
  VolumeIcon,
} from './icons'
import { PlayerArtwork } from './PlayerArtwork'
import { LivePlayerProgress } from './PlayerProgress'
import { PlayerQueue } from './PlayerQueue'
import { formatPlayerTime, presetLabel, repeatLabel } from './playerModel'

const FOCUS = 'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-player-green'

function formatCreatedAt(value: string | null): string | null {
  if (value === null || value === '') return null
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  return date.toLocaleString('es', { dateStyle: 'medium', timeStyle: 'short' })
}

export function ExpandedPlayer() {
  const {
    current,
    queue,
    currentIndex,
    isPlaying,
    isLoading,
    duration,
    volume,
    muted,
    repeat,
    error,
    togglePlay,
    next,
    previous,
    seek,
    setVolume,
    toggleMute,
    cycleRepeat,
    setExpanded,
    selectQueueItem,
    removeFromQueue,
    clear,
    retry,
  } = useGlobalPlayer()
  const { lastJobId, setView } = useStudio()
  const { mode } = useSystemMode()
  const panelRef = useRef<HTMLDivElement>(null)
  const closeRef = useRef<HTMLButtonElement>(null)
  const restoreFocusRef = useRef<HTMLElement | null>(null)

  useEffect(() => {
    restoreFocusRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    closeRef.current?.focus()
    const restore = restoreFocusRef.current
    return () => {
      document.body.style.overflow = previousOverflow
      restore?.focus()
    }
  }, [])

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        setExpanded(false)
        return
      }
      if (event.key !== 'Tab') return
      const panel = panelRef.current
      if (panel === null) return
      const focusable = Array.from(
        panel.querySelectorAll<HTMLElement>(
          'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
        ),
      ).filter((element) => element.offsetParent !== null)
      if (focusable.length === 0) return
      const first = focusable[0]
      const last = focusable[focusable.length - 1]
      if (first === undefined || last === undefined) return
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault()
        first.focus()
      }
    }

    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [setExpanded])

  if (current === null) return null

  const availableStems = current.stems !== null
    ? Object.entries(current.stems)
        .filter(([, url]) => url !== undefined)
        .map(([name]) => name)
    : []
  const canOpenGhost = mode === 'alvae' && current.jobId !== null && current.jobId === lastJobId
  const created = formatCreatedAt(current.createdAt)
  const stateLabel = isLoading ? 'Preparando audio' : isPlaying ? 'En reproducción' : 'En pausa'
  const preset = presetLabel(current.qualityPreset)
  const metadata = [
    current.bpm !== null ? { label: 'BPM', value: String(current.bpm) } : null,
    current.musicalKey !== null ? { label: 'Tonalidad', value: current.musicalKey } : null,
    preset !== null ? { label: 'Preset', value: preset } : null,
    current.modelVersion !== null ? { label: 'Modelo', value: current.modelVersion } : null,
    current.durationS !== null ? { label: 'Duración', value: formatPlayerTime(current.durationS) } : null,
    created !== null ? { label: 'Creada', value: created } : null,
    current.generationId !== null ? { label: 'Generación', value: current.generationId } : null,
    current.jobId !== null ? { label: 'Job', value: current.jobId } : null,
    current.sourcePath !== null ? { label: 'Fuente', value: current.sourcePath } : null,
  ].filter((item): item is { label: string; value: string } => item !== null)

  return (
    <div className="fixed inset-0 z-[70] flex items-end justify-center md:items-center">
      <div
        aria-hidden="true"
        onClick={() => setExpanded(false)}
        className="absolute inset-0 bg-black/70 backdrop-blur-[3px]"
      />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="global-player-title"
        className="player-sheet relative z-10 flex max-h-[93dvh] w-full flex-col overflow-y-auto border-t border-player-line bg-player-bg shadow-[0_-20px_80px_rgba(0,0,0,0.55)] md:max-h-[88vh] md:max-w-5xl md:border md:shadow-[0_30px_120px_rgba(0,0,0,0.65)]"
        style={{ paddingBottom: 'max(1.25rem, env(safe-area-inset-bottom))' }}
      >
        <header className="flex items-center justify-between gap-4 border-b border-player-line px-5 py-4 md:px-7">
          <div className="flex min-w-0 items-center gap-3">
            <PlatformLogo className="h-7 w-7 shrink-0" />
            <div className="min-w-0">
              <p className="font-terminal text-[9px] uppercase tracking-[0.32em] text-player-muted">SON1KVERS3</p>
              <p className="truncate font-terminal text-[11px] uppercase tracking-[0.2em] text-player-text">Reproductor global</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <span className="hidden font-terminal text-[9px] uppercase tracking-[0.24em] text-player-muted sm:block">
              {stateLabel}
            </span>
            <button
              type="button"
              onClick={clear}
              aria-label="Vaciar reproductor y detener la reproducción"
              className={`flex h-9 items-center gap-1.5 border border-player-line bg-white/[0.03] px-2.5 font-terminal text-[9px] uppercase tracking-[0.18em] text-player-muted transition-colors hover:border-player-danger/35 hover:text-player-danger ${FOCUS}`}
            >
              <TrashIcon className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Vaciar</span>
            </button>
            <button
              ref={closeRef}
              type="button"
              onClick={() => setExpanded(false)}
              aria-label="Cerrar reproductor ampliado"
              className={`flex h-9 w-9 items-center justify-center border border-player-line bg-white/[0.03] text-player-text transition-colors hover:bg-white/[0.08] ${FOCUS}`}
            >
              <CloseIcon className="h-4 w-4" />
            </button>
          </div>
        </header>

        <div className="grid gap-8 px-5 py-6 md:grid-cols-[1.05fr_0.95fr] md:px-7 md:py-8">
          <div className="min-w-0 space-y-6">
            <div className="flex flex-col items-center gap-5 text-center md:flex-row md:items-end md:text-left">
              <PlayerArtwork title={current.title} playing={isPlaying} size="expanded" />
              <div className="min-w-0 space-y-2">
                <p className="font-terminal text-[9px] uppercase tracking-[0.3em] text-player-green">{stateLabel}</p>
                <h1 id="global-player-title" className="text-balance text-2xl font-semibold leading-tight tracking-tight text-player-text md:text-3xl">
                  {current.title}
                </h1>
                {current.subtitle !== null && (
                  <p className="text-sm leading-6 text-player-muted">{current.subtitle}</p>
                )}
              </div>
            </div>

            <div className="space-y-4 border border-player-line bg-white/[0.025] p-4">
              <LivePlayerProgress max={duration} onSeek={seek} disabled={isLoading} />
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={previous}
                    aria-label="Pista anterior"
                    className={`flex h-10 w-10 items-center justify-center border border-player-line bg-white/[0.03] text-player-text transition-colors hover:bg-white/[0.08] ${FOCUS}`}
                  >
                    <PreviousIcon className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={togglePlay}
                    disabled={isLoading}
                    aria-label={isPlaying ? 'Pausar' : 'Reproducir'}
                    className={`flex h-12 w-12 items-center justify-center bg-player-green text-player-bg transition-colors hover:bg-player-green/90 active:bg-player-green/80 disabled:opacity-50 ${FOCUS}`}
                  >
                    {isLoading ? <SpinnerIcon className="h-5 w-5" /> : isPlaying ? <PauseIcon className="h-5 w-5" /> : <PlayIcon className="h-5 w-5" />}
                  </button>
                  <button
                    type="button"
                    onClick={next}
                    aria-label="Pista siguiente"
                    className={`flex h-10 w-10 items-center justify-center border border-player-line bg-white/[0.03] text-player-text transition-colors hover:bg-white/[0.08] ${FOCUS}`}
                  >
                    <NextIcon className="h-4 w-4" />
                  </button>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={cycleRepeat}
                    aria-label={repeatLabel(repeat)}
                    aria-pressed={repeat !== 'off'}
                    title={repeatLabel(repeat)}
                    className={`flex h-10 w-10 items-center justify-center border transition-colors ${
                      repeat === 'off'
                        ? 'border-transparent text-player-muted hover:text-player-text'
                        : 'border-player-purple/40 bg-player-purple/10 text-player-purple'
                    } ${FOCUS}`}
                  >
                    {repeat === 'one' ? <RepeatOnceIcon className="h-4 w-4" /> : <RepeatIcon className="h-4 w-4" />}
                  </button>
                  <button
                    type="button"
                    onClick={toggleMute}
                    aria-label={muted ? 'Activar sonido' : 'Silenciar'}
                    aria-pressed={muted}
                    className={`flex h-10 w-10 items-center justify-center border border-player-line bg-white/[0.03] text-player-text transition-colors hover:bg-white/[0.08] ${FOCUS}`}
                  >
                    {muted ? <MutedIcon className="h-4 w-4" /> : <VolumeIcon className="h-4 w-4" />}
                  </button>
                  <label className="hidden items-center gap-2 sm:flex">
                    <span className="sr-only">Volumen</span>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.01}
                      value={muted ? 0 : volume}
                      onChange={(event) => setVolume(Number(event.target.value))}
                      className="player-volume w-24"
                      style={{ '--player-volume': `${(muted ? 0 : volume) * 100}%` } as CSSProperties}
                    />
                  </label>
                </div>
              </div>
            </div>

            {error !== null && (
              <div role="alert" className="flex flex-wrap items-center justify-between gap-3 border border-player-danger/35 bg-player-danger/10 px-4 py-3">
                <p className="font-terminal text-[11px] leading-5 text-player-danger">{error}</p>
                <button
                  type="button"
                  onClick={retry}
                  className={`border border-player-danger/40 px-3 py-1.5 font-terminal text-[9px] uppercase tracking-[0.2em] text-player-danger transition-colors hover:bg-player-danger/10 ${FOCUS}`}
                >
                  Reintentar
                </button>
              </div>
            )}

            {canOpenGhost && (
              <button
                type="button"
                onClick={() => {
                  setView('ghost')
                  setExpanded(false)
                }}
                className={`inline-flex items-center gap-2 border border-player-purple/40 bg-player-purple/10 px-4 py-2.5 font-terminal text-[10px] uppercase tracking-[0.22em] text-player-purple transition-colors hover:bg-player-purple/15 ${FOCUS}`}
              >
                <GhostIcon className="h-4 w-4" />
                Abrir en Ghost Studio
              </button>
            )}
          </div>

          <div className="min-w-0 space-y-6">
            <PlayerQueue
              queue={queue}
              currentIndex={currentIndex}
              isPlaying={isPlaying}
              onSelect={selectQueueItem}
              onRemove={removeFromQueue}
            />

            {availableStems.length > 0 && (
              <section aria-labelledby="player-stems-title" className="border-t border-player-line pt-5">
                <h2 id="player-stems-title" className="font-terminal text-[10px] uppercase tracking-[0.28em] text-player-muted">
                  Pistas disponibles
                </h2>
                <ul className="mt-3 flex flex-wrap gap-1.5">
                  {availableStems.map((stem) => (
                    <li
                      key={stem}
                      className="border border-player-teal/35 bg-player-teal/10 px-2 py-1 font-terminal text-[9px] uppercase tracking-[0.18em] text-player-teal"
                    >
                      {stem}
                    </li>
                  ))}
                </ul>
              </section>
            )}

            <section aria-labelledby="player-info-title" className="border-t border-player-line pt-5">
              <h2 id="player-info-title" className="font-terminal text-[10px] uppercase tracking-[0.28em] text-player-muted">
                Información de generación
              </h2>
              {metadata.length > 0 ? (
                <dl className="mt-3 grid gap-x-5 gap-y-2 sm:grid-cols-2">
                  {metadata.map((item) => (
                    <div key={item.label} className="min-w-0">
                      <dt className="font-terminal text-[9px] uppercase tracking-[0.2em] text-player-muted">{item.label}</dt>
                      <dd className="player-readout mt-0.5 truncate text-[11px] text-player-text" title={item.value}>
                        {item.value}
                      </dd>
                    </div>
                  ))}
                </dl>
              ) : (
                <p className="mt-3 font-terminal text-[10px] leading-5 text-player-muted">
                  Esta pieza no expone metadatos adicionales.
                </p>
              )}
            </section>
          </div>
        </div>
      </div>
    </div>
  )
}
