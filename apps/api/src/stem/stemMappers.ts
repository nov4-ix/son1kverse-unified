// ─── SON1KVERSE — Mappers entre Prisma y contratos compartidos de stems ──────
// Prisma usa enums en MAYÚSCULAS; la API y el frontend usan minúsculas. Estos
// mappers son la única conversión permitida para evitar valores mágicos y para
// que un enum nuevo/desconocido falle de forma explícita en lugar de persistirse.

import {
  StemFormat as PrismaStemFormat,
  StemJobStatus as PrismaStemJobStatus,
  StemModel as PrismaStemModel,
  StemName as PrismaStemName,
  StemQuotaKind as PrismaStemQuotaKind,
} from '@son1k/db'
import type {
  StemFormatName,
  StemJobStatusName,
  StemModelName,
  StemName,
  StemQuotaKind,
} from '@son1k/shared-types'

const JOB_STATUS_FROM_PRISMA: Record<PrismaStemJobStatus, StemJobStatusName> = {
  QUEUED: 'queued',
  PROCESSING: 'processing',
  PERSISTING: 'persisting',
  COMPLETED: 'completed',
  FAILED: 'failed',
  CANCELLED: 'cancelled',
}

const JOB_STATUS_TO_PRISMA: Record<StemJobStatusName, PrismaStemJobStatus> = {
  queued: PrismaStemJobStatus.QUEUED,
  processing: PrismaStemJobStatus.PROCESSING,
  persisting: PrismaStemJobStatus.PERSISTING,
  completed: PrismaStemJobStatus.COMPLETED,
  failed: PrismaStemJobStatus.FAILED,
  cancelled: PrismaStemJobStatus.CANCELLED,
}

const MODEL_FROM_PRISMA: Record<PrismaStemModel, StemModelName> = {
  HTDEMUCS: 'htdemucs',
  HTDEMUCS_6S: 'htdemucs_6s',
}

const MODEL_TO_PRISMA: Record<StemModelName, PrismaStemModel> = {
  htdemucs: PrismaStemModel.HTDEMUCS,
  htdemucs_6s: PrismaStemModel.HTDEMUCS_6S,
}

const NAME_FROM_PRISMA: Record<PrismaStemName, StemName> = {
  VOCALS: 'vocals',
  DRUMS: 'drums',
  BASS: 'bass',
  OTHER: 'other',
  GUITAR: 'guitar',
  PIANO: 'piano',
}

const NAME_TO_PRISMA: Record<StemName, PrismaStemName> = {
  vocals: PrismaStemName.VOCALS,
  drums: PrismaStemName.DRUMS,
  bass: PrismaStemName.BASS,
  other: PrismaStemName.OTHER,
  guitar: PrismaStemName.GUITAR,
  piano: PrismaStemName.PIANO,
}

const FORMAT_FROM_PRISMA: Record<PrismaStemFormat, StemFormatName> = {
  WAV: 'wav',
  MP3: 'mp3',
}

const FORMAT_TO_PRISMA: Record<StemFormatName, PrismaStemFormat> = {
  wav: PrismaStemFormat.WAV,
  mp3: PrismaStemFormat.MP3,
}

const QUOTA_KIND_FROM_PRISMA: Record<PrismaStemQuotaKind, StemQuotaKind> = {
  FREE_STEM: 'free_stem',
  GENERAL: 'general',
}

const QUOTA_KIND_TO_PRISMA: Record<StemQuotaKind, PrismaStemQuotaKind> = {
  free_stem: PrismaStemQuotaKind.FREE_STEM,
  general: PrismaStemQuotaKind.GENERAL,
}

function requireMapped<T>(value: T | undefined, label: string, raw: unknown): T {
  if (value === undefined) throw new Error(`${label} desconocido: ${String(raw)}`)
  return value
}

export function stemJobStatusFromPrisma(status: PrismaStemJobStatus): StemJobStatusName {
  return requireMapped(JOB_STATUS_FROM_PRISMA[status], 'StemJobStatus de Prisma', status)
}

export function stemJobStatusToPrisma(status: StemJobStatusName): PrismaStemJobStatus {
  return requireMapped(JOB_STATUS_TO_PRISMA[status], 'StemJobStatusName', status)
}

export function stemModelFromPrisma(model: PrismaStemModel): StemModelName {
  return requireMapped(MODEL_FROM_PRISMA[model], 'StemModel de Prisma', model)
}

export function stemModelToPrisma(model: StemModelName): PrismaStemModel {
  return requireMapped(MODEL_TO_PRISMA[model], 'StemModelName', model)
}

export function stemNameFromPrisma(stem: PrismaStemName): StemName {
  return requireMapped(NAME_FROM_PRISMA[stem], 'StemName de Prisma', stem)
}

export function stemNameToPrisma(stem: StemName): PrismaStemName {
  return requireMapped(NAME_TO_PRISMA[stem], 'StemName', stem)
}

export function stemFormatFromPrisma(format: PrismaStemFormat): StemFormatName {
  return requireMapped(FORMAT_FROM_PRISMA[format], 'StemFormat de Prisma', format)
}

export function stemFormatToPrisma(format: StemFormatName): PrismaStemFormat {
  return requireMapped(FORMAT_TO_PRISMA[format], 'StemFormatName', format)
}

export function stemQuotaKindFromPrisma(kind: PrismaStemQuotaKind): StemQuotaKind {
  return requireMapped(QUOTA_KIND_FROM_PRISMA[kind], 'StemQuotaKind de Prisma', kind)
}

export function stemQuotaKindToPrisma(kind: StemQuotaKind): PrismaStemQuotaKind {
  return requireMapped(QUOTA_KIND_TO_PRISMA[kind], 'StemQuotaKind', kind)
}

export function stemNamesFromPrisma(stems: readonly PrismaStemName[]): StemName[] {
  return stems.map(stemNameFromPrisma)
}

export function stemNamesToPrisma(stems: readonly StemName[]): PrismaStemName[] {
  return stems.map(stemNameToPrisma)
}
