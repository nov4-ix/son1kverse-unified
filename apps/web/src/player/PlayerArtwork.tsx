type PlayerArtworkProps = {
  title: string
  playing?: boolean
  size?: 'compact' | 'expanded'
}

const PALETTES = [
  ['#B858FE', '#15A4A2'],
  ['#40FDAE', '#15A4A2'],
  ['#B858FE', '#40FDAE'],
  ['#15A4A2', '#B858FE'],
] as const

function hashTitle(title: string): number {
  let hash = 0
  for (let index = 0; index < title.length; index += 1) {
    hash = (hash * 31 + title.charCodeAt(index)) >>> 0
  }
  return hash
}

function initials(title: string): string {
  const words = title
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .split(/\s+/)
    .filter(Boolean)
  const first = words[0]?.[0] ?? 'S'
  const second = words[1]?.[0] ?? words[0]?.[1] ?? '3'
  return `${first}${second}`.toUpperCase()
}

export function PlayerArtwork({ title, playing = false, size = 'compact' }: PlayerArtworkProps) {
  const palette = PALETTES[hashTitle(title) % PALETTES.length] ?? PALETTES[0]
  const isExpanded = size === 'expanded'

  return (
    <div
      role="img"
      aria-label={`Portada generativa de ${title}`}
      className={`player-artwork relative shrink-0 overflow-hidden border border-white/10 ${
        isExpanded ? 'aspect-square w-full max-w-[18rem]' : 'h-11 w-11 md:h-12 md:w-12'
      }`}
      style={{
        background: `radial-gradient(120% 120% at 18% 12%, ${palette[0]} 0%, transparent 58%), linear-gradient(145deg, #1D2030 0%, ${palette[1]} 160%)`,
      }}
    >
      <svg viewBox="0 0 120 120" aria-hidden="true" className="absolute inset-0 h-full w-full opacity-60">
        <g fill="none" stroke="rgba(255,255,255,0.5)" strokeWidth="0.8">
          <circle cx="60" cy="60" r="46" opacity="0.35" />
          <circle cx="60" cy="60" r="34" opacity="0.25" />
          <circle cx="60" cy="60" r="22" opacity="0.18" />
          <path d="M8 78 26 70 38 82 54 58 70 74 86 48 102 66 114 60" opacity="0.55" />
          <path d="M8 88 26 80 38 92 54 68 70 84 86 58 102 76 114 70" opacity="0.25" />
        </g>
      </svg>
      <span
        className={`absolute inset-0 flex items-center justify-center font-semibold tracking-[0.16em] text-white/90 ${
          isExpanded ? 'text-4xl' : 'text-[11px]'
        }`}
      >
        {initials(title)}
      </span>
      {playing && (
        <span className={`player-eq absolute bottom-1.5 right-1.5 flex items-end gap-[2px] ${isExpanded ? 'h-5' : 'h-2.5'}`} aria-hidden="true">
          <span />
          <span />
          <span />
        </span>
      )}
    </div>
  )
}
