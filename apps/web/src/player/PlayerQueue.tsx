import { PauseIcon, PlayIcon, TrashIcon } from './icons'
import { formatPlayerTime, type PlayerTrack } from './playerModel'

type PlayerQueueProps = {
  queue: PlayerTrack[]
  currentIndex: number
  isPlaying: boolean
  onSelect: (index: number) => void
  onRemove: (id: string) => void
}

export function PlayerQueue({ queue, currentIndex, isPlaying, onSelect, onRemove }: PlayerQueueProps) {
  return (
    <section aria-labelledby="player-queue-title" className="flex min-h-0 flex-col">
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="player-queue-title" className="font-terminal text-[10px] uppercase tracking-[0.28em] text-player-muted">
          Cola de reproducción
        </h2>
        <span className="player-readout text-[10px] text-player-muted">
          {String(queue.length).padStart(2, '0')} pistas
        </span>
      </div>

      <ol className="mt-3 min-h-0 space-y-1.5 overflow-y-auto pr-1" style={{ maxHeight: 'min(46vh, 26rem)' }}>
        {queue.map((track, index) => {
          const active = index === currentIndex
          return (
            <li key={track.id}>
              <div
                className={`group flex items-center gap-2 border transition-colors ${
                  active
                    ? 'border-player-green/35 bg-player-green/[0.07]'
                    : 'border-transparent bg-white/[0.025] hover:border-white/10 hover:bg-white/[0.05]'
                }`}
              >
                <button
                  type="button"
                  onClick={() => onSelect(index)}
                  aria-current={active ? 'true' : undefined}
                  aria-label={`${active && isPlaying ? 'Pausar' : 'Reproducir'} ${track.title}`}
                  className="flex min-w-0 flex-1 items-center gap-3 px-2.5 py-2 text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-player-green"
                >
                  <span className={`player-readout w-5 shrink-0 text-[10px] ${active ? 'text-player-green' : 'text-player-muted'}`}>
                    {String(index + 1).padStart(2, '0')}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className={`block truncate text-[12px] ${active ? 'text-player-text' : 'text-player-text/90'}`}>
                      {track.title}
                    </span>
                    <span className="mt-0.5 block truncate font-terminal text-[9px] uppercase tracking-[0.12em] text-player-muted">
                      {track.subtitle ?? 'SON1KVERS3'}
                    </span>
                  </span>
                  <span className="player-readout hidden shrink-0 text-[10px] text-player-muted sm:block">
                    {track.durationS !== null ? formatPlayerTime(track.durationS) : '—'}
                  </span>
                  <span className={`shrink-0 ${active ? 'text-player-green' : 'text-player-muted'}`}>
                    {active && isPlaying ? <PauseIcon className="h-3.5 w-3.5" /> : <PlayIcon className="h-3.5 w-3.5" />}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => onRemove(track.id)}
                  aria-label={`Quitar ${track.title} de la cola`}
                  className="mr-1 flex h-9 w-9 shrink-0 items-center justify-center text-player-muted transition-colors hover:text-player-danger focus-visible:outline focus-visible:outline-2 focus-visible:outline-player-green"
                >
                  <TrashIcon className="h-3.5 w-3.5" />
                </button>
              </div>
            </li>
          )
        })}
      </ol>
    </section>
  )
}
