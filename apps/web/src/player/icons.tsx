import type { SVGProps } from 'react'

type IconProps = SVGProps<SVGSVGElement>

function base(props: IconProps) {
  return {
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.8,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    'aria-hidden': true,
    ...props,
  }
}

export function PlayIcon(props: IconProps) {
  return (
    <svg {...base(props)} fill="currentColor" stroke="none">
      <path d="M8 5.4v13.2a.8.8 0 0 0 1.22.68l10.1-6.6a.8.8 0 0 0 0-1.36L9.22 4.72A.8.8 0 0 0 8 5.4Z" />
    </svg>
  )
}

export function PauseIcon(props: IconProps) {
  return (
    <svg {...base(props)} fill="currentColor" stroke="none">
      <rect x="6" y="5" width="4" height="14" rx="1" />
      <rect x="14" y="5" width="4" height="14" rx="1" />
    </svg>
  )
}

export function PreviousIcon(props: IconProps) {
  return (
    <svg {...base(props)} fill="currentColor" stroke="none">
      <rect x="5" y="5" width="2.6" height="14" rx="1" />
      <path d="M19 6.2v11.6a.8.8 0 0 1-1.23.67l-8.4-5.8a.8.8 0 0 1 0-1.34l8.4-5.8A.8.8 0 0 1 19 6.2Z" />
    </svg>
  )
}

export function NextIcon(props: IconProps) {
  return (
    <svg {...base(props)} fill="currentColor" stroke="none">
      <rect x="16.4" y="5" width="2.6" height="14" rx="1" />
      <path d="M5 6.2v11.6a.8.8 0 0 0 1.23.67l8.4-5.8a.8.8 0 0 0 0-1.34l-8.4-5.8A.8.8 0 0 0 5 6.2Z" />
    </svg>
  )
}

export function VolumeIcon(props: IconProps) {
  return (
    <svg {...base(props)}>
      <path d="M4 9.5v5h3.1l4.4 3.5V6L7.1 9.5H4Z" fill="currentColor" stroke="none" />
      <path d="M15.2 9.1a4.2 4.2 0 0 1 0 5.8M17.8 6.6a7.6 7.6 0 0 1 0 10.8" />
    </svg>
  )
}

export function MutedIcon(props: IconProps) {
  return (
    <svg {...base(props)}>
      <path d="M4 9.5v5h3.1l4.4 3.5V6L7.1 9.5H4Z" fill="currentColor" stroke="none" />
      <path d="m15.5 9.5 5 5m0-5-5 5" />
    </svg>
  )
}

export function RepeatIcon(props: IconProps) {
  return (
    <svg {...base(props)}>
      <path d="M17 3.5 20 6.5l-3 3" />
      <path d="M20 6.5H7.5A3.5 3.5 0 0 0 4 10v.5" />
      <path d="M7 20.5 4 17.5l3-3" />
      <path d="M4 17.5h12.5A3.5 3.5 0 0 0 20 14v-.5" />
    </svg>
  )
}

export function RepeatOnceIcon(props: IconProps) {
  return (
    <svg {...base(props)}>
      <path d="M17 3.5 20 6.5l-3 3" />
      <path d="M20 6.5H7.5A3.5 3.5 0 0 0 4 10v.5" />
      <path d="M7 20.5 4 17.5l3-3" />
      <path d="M4 17.5h12.5A3.5 3.5 0 0 0 20 14v-.5" />
      <path d="M11.2 10.3 12.6 9v6" />
    </svg>
  )
}

export function ExpandIcon(props: IconProps) {
  return (
    <svg {...base(props)}>
      <path d="M9 4H4v5M15 4h5v5M9 20H4v-5M15 20h5v-5" />
    </svg>
  )
}

export function CollapseIcon(props: IconProps) {
  return (
    <svg {...base(props)}>
      <path d="M4 9h5V4M20 9h-5V4M4 15h5v5M20 15h-5v5" />
    </svg>
  )
}

export function CloseIcon(props: IconProps) {
  return (
    <svg {...base(props)}>
      <path d="m6 6 12 12M18 6 6 18" />
    </svg>
  )
}

export function QueueIcon(props: IconProps) {
  return (
    <svg {...base(props)}>
      <path d="M4 7h11M4 12h11M4 17h7" />
      <path d="M18 10v8.5" />
      <circle cx="16.2" cy="19" r="1.8" fill="currentColor" stroke="none" />
    </svg>
  )
}

export function TrashIcon(props: IconProps) {
  return (
    <svg {...base(props)}>
      <path d="M4 7h16M9 7V5h6v2M7 7l.8 12h8.4L17 7" />
      <path d="M10 11v4M14 11v4" />
    </svg>
  )
}

export function SpinnerIcon(props: IconProps) {
  return (
    <svg {...base(props)} className={`player-spin ${props.className ?? ''}`}>
      <path d="M12 3a9 9 0 1 0 9 9" />
    </svg>
  )
}

export function GhostIcon(props: IconProps) {
  return (
    <svg {...base(props)}>
      <path d="M12 3a7 7 0 0 0-7 7v9l2.6-2 2.4 2 2-2 2 2 2.4-2L19 19v-9a7 7 0 0 0-7-7Z" />
      <path d="M9.5 10h.01M14.5 10h.01" strokeWidth={2.4} />
    </svg>
  )
}
