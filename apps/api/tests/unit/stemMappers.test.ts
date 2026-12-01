import { describe, expect, it } from 'vitest'
import {
  StemFormat as PrismaStemFormat,
  StemJobStatus as PrismaStemJobStatus,
  StemModel as PrismaStemModel,
  StemName as PrismaStemName,
  StemQuotaKind as PrismaStemQuotaKind,
} from '@son1k/db'
import type { StemJobStatusName, StemName, StemQuotaKind } from '@son1k/shared-types'
import {
  stemFormatFromPrisma,
  stemFormatToPrisma,
  stemJobStatusFromPrisma,
  stemJobStatusToPrisma,
  stemModelFromPrisma,
  stemModelToPrisma,
  stemNameFromPrisma,
  stemNameToPrisma,
  stemNamesFromPrisma,
  stemNamesToPrisma,
  stemQuotaKindFromPrisma,
  stemQuotaKindToPrisma,
} from '../../src/stem/stemMappers.js'

describe('Mappers Prisma ↔ contratos de stems', () => {
  it('mapea todos los estados de StemJob en ambos sentidos', () => {
    const expected: Record<PrismaStemJobStatus, StemJobStatusName> = {
      QUEUED: 'queued',
      PROCESSING: 'processing',
      PERSISTING: 'persisting',
      COMPLETED: 'completed',
      FAILED: 'failed',
      CANCELLED: 'cancelled',
    }
    for (const [prismaStatus, name] of Object.entries(expected) as Array<
      [PrismaStemJobStatus, StemJobStatusName]
    >) {
      expect(stemJobStatusFromPrisma(prismaStatus)).toBe(name)
      expect(stemJobStatusToPrisma(name)).toBe(prismaStatus)
    }
  })

  it('mapea modelos, stems, formatos y tipos de cuota', () => {
    expect(stemModelFromPrisma(PrismaStemModel.HTDEMUCS)).toBe('htdemucs')
    expect(stemModelFromPrisma(PrismaStemModel.HTDEMUCS_6S)).toBe('htdemucs_6s')
    expect(stemModelToPrisma('htdemucs_6s')).toBe(PrismaStemModel.HTDEMUCS_6S)

    expect(stemNameFromPrisma(PrismaStemName.GUITAR)).toBe('guitar')
    expect(stemNameToPrisma('piano')).toBe(PrismaStemName.PIANO)

    expect(stemFormatFromPrisma(PrismaStemFormat.MP3)).toBe('mp3')
    expect(stemFormatToPrisma('wav')).toBe(PrismaStemFormat.WAV)

    expect(stemQuotaKindFromPrisma(PrismaStemQuotaKind.FREE_STEM)).toBe('free_stem')
    expect(stemQuotaKindToPrisma('general')).toBe(PrismaStemQuotaKind.GENERAL)
  })

  it('mapea listas de stems preservando el orden', () => {
    const prismaStems = [PrismaStemName.DRUMS, PrismaStemName.BASS]
    expect(stemNamesFromPrisma(prismaStems)).toEqual(['drums', 'bass'])
    expect(stemNamesToPrisma(['drums', 'bass'])).toEqual(prismaStems)
  })

  it('falla de forma explícita ante enums desconocidos', () => {
    expect(() => stemJobStatusFromPrisma('BOGUS' as PrismaStemJobStatus)).toThrow(
      /StemJobStatus de Prisma desconocido/,
    )
    expect(() => stemJobStatusToPrisma('bogus' as StemJobStatusName)).toThrow(
      /StemJobStatusName desconocido/,
    )
    expect(() => stemModelFromPrisma('BOGUS' as PrismaStemModel)).toThrow(
      /StemModel de Prisma desconocido/,
    )
    expect(() => stemNameToPrisma('bogus' as StemName)).toThrow(/StemName desconocido/)
    expect(() => stemFormatFromPrisma('BOGUS' as PrismaStemFormat)).toThrow(
      /StemFormat de Prisma desconocido/,
    )
    expect(() => stemQuotaKindToPrisma('bogus' as StemQuotaKind)).toThrow(
      /StemQuotaKind desconocido/,
    )
  })
})
