import type { CSSProperties } from 'react'
import { useGlobalPlayer } from './GlobalPlayerProvider'
import { ExpandedPlayer } from './ExpandedPlayer'
import {
  ExpandIcon,
  MutedIcon,
  NextIcon,
  PauseIcon,
  PlayIcon,
  PreviousIcon,
  SpinnerIcon,
  VolumeIcon,
} from './icons'
import { PlayerArtwork } from './PlayerArtwork'
import { LivePlayerProgress } from './PlayerProgress'

const FOCUS = 'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-player-green'

export function GlobalPlayer() {
  const {
    current,
    isPlaying,
    isLoading,
    duration,
    volume,
    muted,
    error,
    expanded,
    togglePlay,
    next,
    previous,
    seek,
    setVolume,
    toggleMute,
    toggleExpanded,
  } = useGlobalPlayer()

  if (current === null) return null

  const secondary = error ?? current.subtitle ?? 'SON1KVERS3'
  const playLabel = isLoading ? 'Cargando audio' : isPlaying ? 'Pausar' : 'Reproducir'

  const trackButton = (
    <button
      type="button"
      onClick={toggleExpanded}
      aria-label={`Abrir reproductor ampliado: ${current.title}`}
      className={`flex w-full min-w-0 items-center gap-3 text-left ${FOCUS}`}
    >
      <PlayerArtwork title={current.title} playing={isPlaying} />
      <span className="min-w-0">
        <span className="block truncate text-[13px] font-medium leading-5 tracking-tight text-player-text">
          {current.title}
        </span>
        <span className={`mt-0.5 block truncate font-terminal text-[9px] uppercase tracking-[0.16em] ${error !== null ? 'text-player-danger' : 'text-player-muted'}`}>
          {secondary}
        </span>
      </span>
    </button>
  )

  const playButton = (size: 'md' | 'sm') => (
    <button
      type="button"
      onClick={togglePlay}
      disabled={isLoading}
      aria-label={playLabel}
      className={`flex shrink-0 items-center justify-center bg-player-green text-player-bg transition-colors hover:bg-player-green/90 active:bg-player-green/80 disabled:opacity-60 ${
        size === 'md' ? 'h-11 w-11' : 'h-10 w-10'
      } ${FOCUS}`}
    >
      {isLoading ? <SpinnerIcon className={size === 'md' ? 'h-5 w-5' : 'h-4 w-4'} /> : isPlaying ? <PauseIcon className={size === 'md' ? 'h-5 w-5' : 'h-4 w-4'} /> : <PlayIcon className={size === 'md' ? 'h-5 w-5' : 'h-4 w-4'} />}
    </button>
  )

  return (
    <>
      <div className="pointer-events-none fixed inset-x-0 bottom-0 z-[60] px-2 md:inset-x-4 md:bottom-3 md:px-0">
        <div className="pointer-events-auto relative mx-auto max-w-6xl overflow-hidden border border-player-line bg-player-bg/95 pb-[env(safe-area-inset-bottom)] shadow-[0_-12px_48px_rgba(0,0,0,0.5)] backdrop-blur-xl md:rounded-sm md:pb-0">
          <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-player-purple/80 via-player-teal/40 to-player-green/80" aria-hidden="true" />
          {isLoading && <span className="sr-only" role="status">Cargando audio</span>}
          {error !== null && <span className="sr-only" role="alert">{error}</span>}

          <div className="hidden items-center gap-4 px-4 py-3 md:flex">
            <div className="min-w-0 flex-[0_1_20rem]">{trackButton}</div>

            <div className="flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                onClick={previous}
                aria-label="Pista anterior"
                className={`flex h-9 w-9 items-center justify-center text-player-muted transition-colors hover:text-player-text ${FOCUS}`}
              >
                <PreviousIcon className="h-4 w-4" />
              </button>
              {playButton('md')}
              <button
                type="button"
                onClick={next}
                aria-label="Pista siguiente"
                className={`flex h-9 w-9 items-center justify-center text-player-muted transition-colors hover:text-player-text ${FOCUS}`}
              >
                <NextIcon className="h-4 w-4" />
              </button>
            </div>

            <div className="min-w-[12rem] flex-1">
                <LivePlayerProgress max={duration} onSeek={seek} disabled={isLoading} compact />
            </div>

            <div className="flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                onClick={toggleMute}
                aria-label={muted ? 'Activar sonido' : 'Silenciar'}
                aria-pressed={muted}
                className={`flex h-9 w-9 items-center justify-center text-player-muted transition-colors hover:text-player-text ${FOCUS}`}
              >
                {muted ? <MutedIcon className="h-4 w-4" /> : <VolumeIcon className="h-4 w-4" />}
              </button>
              <label className="hidden items-center lg:flex">
                <span className="sr-only">Volumen</span>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.01}
                  value={muted ? 0 : volume}
                  onChange={(event) => setVolume(Number(event.target.value))}
                  className="player-volume w-20"
                  style={{ '--player-volume': `${(muted ? 0 : volume) * 100}%` } as CSSProperties}
                />
              </label>
              <button
                type="button"
                onClick={toggleExpanded}
                aria-label="Expandir reproductor"
                className={`ml-1 flex h-9 w-9 items-center justify-center border border-player-line bg-white/[0.03] text-player-text transition-colors hover:bg-white/[0.08] ${FOCUS}`}
              >
                <ExpandIcon className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div className="md:hidden">
            <div className="flex items-center gap-3 px-3 pb-2 pt-3">
              <div className="min-w-0 flex-1">{trackButton}</div>
              {playButton('sm')}
              <button
                type="button"
                onClick={toggleExpanded}
                aria-label="Expandir reproductor"
                className={`flex h-10 w-10 shrink-0 items-center justify-center border border-player-line bg-white/[0.03] text-player-text ${FOCUS}`}
              >
                <ExpandIcon className="h-4 w-4" />
              </button>
            </div>
            <div className="flex items-center gap-1.5 px-3 pb-3">
              <button
                type="button"
                onClick={previous}
                aria-label="Pista anterior"
                className={`flex h-10 w-10 shrink-0 items-center justify-center text-player-muted ${FOCUS}`}
              >
                <PreviousIcon className="h-4 w-4" />
              </button>
              <div className="min-w-0 flex-1">
              <LivePlayerProgress max={duration} onSeek={seek} disabled={isLoading} compact />
              </div>
              <button
                type="button"
                onClick={next}
                aria-label="Pista siguiente"
                className={`flex h-10 w-10 shrink-0 items-center justify-center text-player-muted ${FOCUS}`}
              >
                <NextIcon className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={toggleMute}
                aria-label={muted ? 'Activar sonido' : 'Silenciar'}
                aria-pressed={muted}
                className={`flex h-10 w-10 shrink-0 items-center justify-center text-player-muted ${FOCUS}`}
              >
                {muted ? <MutedIcon className="h-4 w-4" /> : <VolumeIcon className="h-4 w-4" />}
              </button>
            </div>
          </div>
        </div>
      </div>

      {expanded && <ExpandedPlayer />}
    </>
  )
}
