import type { GenerationHistoryItem, StemName } from '../lib/api'

export type RepeatMode = 'off' | 'all' | 'one'

export type PlayerTrack = {
  id: string
  title: string
  subtitle: string | null
  audioUrl: string
  durationS: number | null
  bpm: number | null
  musicalKey: string | null
  qualityPreset: string | null
  modelVersion: string | null
  createdAt: string | null
  jobId: string | null
  generationId: string | null
  sourcePath: string | null
  stems: Partial<Record<StemName, string>> | null
}

export type ReleaseTrackSource = {
  id: string
  title: string
  caption: string
  jobId: string
  audioUrl: string
  createdAt: string
}

export type MasterTrackSource = {
  jobId: string | null
  generationId?: string | null
  audioUrl: string
  bpm?: number | null
  sourcePath?: string | null
}

export function clampVolume(value: number): number {
  if (!Number.isFinite(value)) return 0
  return Math.min(1, Math.max(0, value))
}

export function formatPlayerTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return '0:00'
  const total = Math.floor(seconds)
  const hours = Math.floor(total / 3600)
  const minutes = Math.floor((total % 3600) / 60)
  const remaining = total % 60
  if (hours > 0) {
    return `${hours}:${String(minutes).padStart(2, '0')}:${String(remaining).padStart(2, '0')}`
  }
  return `${minutes}:${String(remaining).padStart(2, '0')}`
}

export function nextRepeatMode(mode: RepeatMode): RepeatMode {
  if (mode === 'off') return 'all'
  if (mode === 'all') return 'one'
  return 'off'
}

export function repeatLabel(mode: RepeatMode): string {
  if (mode === 'all') return 'Repetir cola'
  if (mode === 'one') return 'Repetir pista'
  return 'Repetición desactivada'
}

export function presetLabel(value: string | null): string | null {
  if (value === null || value === '') return null
  if (value === 'xl_turbo') return 'XL Turbo'
  if (value === 'turbo') return '1.5 Turbo'
  return value
}

export function trackFromGeneration(item: GenerationHistoryItem): PlayerTrack | null {
  if (item.audioUrl === null || item.audioUrl === '') return null

  const title = item.prompt.trim() || 'Generación sin título'
  const secondary = [
    item.bpm !== null ? `${item.bpm} BPM` : null,
    item.musicalKey,
    item.durationS !== null ? formatPlayerTime(item.durationS) : null,
  ].filter((part): part is string => part !== null && part !== '')

  return {
    id: `generation:${item.id}`,
    title,
    subtitle: secondary.length > 0 ? secondary.join(' · ') : null,
    audioUrl: item.audioUrl,
    durationS: item.durationS,
    bpm: item.bpm,
    musicalKey: item.musicalKey,
    qualityPreset: item.qualityPreset,
    modelVersion: item.modelVersion,
    createdAt: item.createdAt,
    jobId: item.externalJobId,
    generationId: item.id,
    sourcePath: null,
    stems: null,
  }
}

export function trackFromRelease(release: ReleaseTrackSource): PlayerTrack {
  return {
    id: `release:${release.id}`,
    title: release.title.trim() || 'Lanzamiento sin título',
    subtitle: release.caption.trim() || null,
    audioUrl: release.audioUrl,
    durationS: null,
    bpm: null,
    musicalKey: null,
    qualityPreset: null,
    modelVersion: null,
    createdAt: release.createdAt,
    jobId: release.jobId,
    generationId: null,
    sourcePath: null,
    stems: null,
  }
}

export function trackFromMaster(source: MasterTrackSource): PlayerTrack {
  const secondary = [
    source.bpm !== null && source.bpm !== undefined ? `${source.bpm} BPM` : null,
    source.sourcePath,
  ].filter((part): part is string => part !== null && part !== '')

  return {
    id: `master:${source.jobId ?? source.audioUrl}`,
    title: 'Master reciente',
    subtitle: secondary.length > 0 ? secondary.join(' · ') : null,
    audioUrl: source.audioUrl,
    durationS: null,
    bpm: source.bpm ?? null,
    musicalKey: null,
    qualityPreset: null,
    modelVersion: null,
    createdAt: null,
    jobId: source.jobId,
    generationId: source.generationId ?? null,
    sourcePath: source.sourcePath ?? null,
    stems: null,
  }
}
