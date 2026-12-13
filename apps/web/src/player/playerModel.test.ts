import { describe, expect, it } from 'vitest'
import type { GenerationHistoryItem } from '../lib/api'
import {
  clampVolume,
  formatPlayerTime,
  nextRepeatMode,
  presetLabel,
  trackFromGeneration,
  trackFromMaster,
  trackFromRelease,
} from './playerModel'

const baseGeneration: GenerationHistoryItem = {
  id: 'gen-1',
  externalJobId: 'job-1',
  prompt: 'Nocturno industrial',
  status: 'completed',
  qualityPreset: 'turbo',
  modelVersion: 'ace-step-1.5',
  durationS: 128,
  bpm: 92,
  musicalKey: 'A minor',
  audioUrl: '/api/v1/music/jobs/job-1/audio',
  createdAt: '2026-11-01T10:00:00.000Z',
}

describe('playerModel', () => {
  it('formatea tiempos con ancho estable', () => {
    expect(formatPlayerTime(0)).toBe('0:00')
    expect(formatPlayerTime(5)).toBe('0:05')
    expect(formatPlayerTime(65)).toBe('1:05')
    expect(formatPlayerTime(3661)).toBe('1:01:01')
    expect(formatPlayerTime(Number.NaN)).toBe('0:00')
  })

  it('rota el modo de repetición sin perder estados', () => {
    expect(nextRepeatMode('off')).toBe('all')
    expect(nextRepeatMode('all')).toBe('one')
    expect(nextRepeatMode('one')).toBe('off')
  })

  it('normaliza el volumen', () => {
    expect(clampVolume(1.4)).toBe(1)
    expect(clampVolume(-0.2)).toBe(0)
    expect(clampVolume(0.42)).toBe(0.42)
    expect(clampVolume(Number.NaN)).toBe(0)
  })

  it('no inventa pistas cuando la generación no tiene audio', () => {
    expect(trackFromGeneration({ ...baseGeneration, audioUrl: null })).toBeNull()
    expect(trackFromGeneration({ ...baseGeneration, audioUrl: '' })).toBeNull()
  })

  it('mapea solo metadatos reales de la generación', () => {
    const track = trackFromGeneration(baseGeneration)
    expect(track).not.toBeNull()
    expect(track?.id).toBe('generation:gen-1')
    expect(track?.title).toBe('Nocturno industrial')
    expect(track?.subtitle).toBe('92 BPM · A minor · 2:08')
    expect(track?.audioUrl).toBe('/api/v1/music/jobs/job-1/audio')
    expect(track?.jobId).toBe('job-1')
    expect(track?.stems).toBeNull()
  })

  it('mapea lanzamientos y masters sin añadir campos falsos', () => {
    const release = trackFromRelease({
      id: 'rel-1',
      title: 'Grieta',
      caption: 'Sector 7-Gris',
      jobId: 'job-9',
      audioUrl: '/api/v1/music/jobs/job-9/audio',
      createdAt: '2026-11-02T10:00:00.000Z',
    })
    expect(release.title).toBe('Grieta')
    expect(release.subtitle).toBe('Sector 7-Gris')
    expect(release.durationS).toBeNull()

    const master = trackFromMaster({
      jobId: 'job-9',
      generationId: 'gen-9',
      audioUrl: '/api/v1/music/jobs/job-9/audio',
      bpm: 110,
      sourcePath: '/output/tracks/job-9.wav',
    })
    expect(master.subtitle).toBe('110 BPM · /output/tracks/job-9.wav')
    expect(master.generationId).toBe('gen-9')
    expect(master.musicalKey).toBeNull()
  })

  it('traduce presets conocidos sin tocar valores desconocidos', () => {
    expect(presetLabel('turbo')).toBe('1.5 Turbo')
    expect(presetLabel('xl_turbo')).toBe('XL Turbo')
    expect(presetLabel('custom')).toBe('custom')
    expect(presetLabel(null)).toBeNull()
  })
})
