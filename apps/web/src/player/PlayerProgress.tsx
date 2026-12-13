import type { CSSProperties } from 'react'
import { useGlobalPlayerTime } from './GlobalPlayerProvider'
import { formatPlayerTime } from './playerModel'

type PlayerProgressProps = {
  value: number
  max: number
  onSeek: (seconds: number) => void
  disabled?: boolean
  label?: string
  compact?: boolean
}

export function PlayerProgress({
  value,
  max,
  onSeek,
  disabled = false,
  label = 'Progreso de reproducción',
  compact = false,
}: PlayerProgressProps) {
  const safeMax = Number.isFinite(max) && max > 0 ? max : 0
  const safeValue = Math.min(Math.max(0, value), safeMax)
  const percent = safeMax > 0 ? (safeValue / safeMax) * 100 : 0
  const isDisabled = disabled || safeMax <= 0

  return (
    <div className={compact ? 'flex items-center gap-2' : 'flex items-center gap-3'}>
      <span className="player-readout w-[3.4ch] shrink-0 text-right text-[10px] text-player-muted">
        {formatPlayerTime(safeValue)}
      </span>
      <input
        type="range"
        min={0}
        max={safeMax > 0 ? safeMax : 0.01}
        step={0.1}
        value={safeValue}
        disabled={isDisabled}
        onChange={(event) => onSeek(Number(event.target.value))}
        aria-label={label}
        aria-valuetext={`${formatPlayerTime(safeValue)} de ${formatPlayerTime(safeMax)}`}
        className="player-range min-w-0 flex-1"
        style={{ '--player-progress': `${percent}%` } as CSSProperties}
      />
      <span className="player-readout w-[3.4ch] shrink-0 text-[10px] text-player-muted">
        {safeMax > 0 ? formatPlayerTime(safeMax) : '--:--'}
      </span>
    </div>
  )
}

export function LivePlayerProgress(props: Omit<PlayerProgressProps, 'value'>) {
  const currentTime = useGlobalPlayerTime()
  return <PlayerProgress value={currentTime} {...props} />
}
