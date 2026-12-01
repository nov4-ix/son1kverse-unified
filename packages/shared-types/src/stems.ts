// ─── SON1KVERSE — Contratos de separación de stems (Demucs) ─────────────────
// Subsistema independiente de los motores de generación. Estos contratos son la
// fuente única para API y frontend; el backend siempre resuelve tier, modelo y
// stems sin confiar en los valores del cliente.

import type { SubscriptionTierName } from './subscription.js'

export type StemName = 'vocals' | 'drums' | 'bass' | 'other' | 'guitar' | 'piano'
export type StemModelName = 'htdemucs' | 'htdemucs_6s'
export type StemFormatName = 'wav' | 'mp3'
export type StemQuotaKind = 'free_stem' | 'general'
export type StemJobStatusName =
  | 'queued'
  | 'processing'
  | 'persisting'
  | 'completed'
  | 'failed'
  | 'cancelled'

export const FOUR_STEM_NAMES = ['vocals', 'drums', 'bass', 'other'] as const
export const SIX_STEM_NAMES = [...FOUR_STEM_NAMES, 'guitar', 'piano'] as const
export const STEM_MODEL_NAMES = ['htdemucs', 'htdemucs_6s'] as const
export const STEM_NAMES = SIX_STEM_NAMES
export const STEM_FORMAT_NAMES = ['wav', 'mp3'] as const
export const STEM_JOB_STATUS_NAMES = [
  'queued',
  'processing',
  'persisting',
  'completed',
  'failed',
  'cancelled',
] as const

// Estados propios del worker Python (Demucs). No son los estados persistidos:
// el worker no escribe en la BD. El mapeo a StemJobStatusName es explícito.
export type StemWorkerStatusName =
  | 'queued'
  | 'running'
  | 'succeeded'
  | 'failed'
  | 'cancelled'

export const STEM_WORKER_STATUS_NAMES = [
  'queued',
  'running',
  'succeeded',
  'failed',
  'cancelled',
] as const

export const FREE_STEM_SEPARATIONS_PER_MONTH = 1

export const STEM_MODEL_STEMS: Readonly<Record<StemModelName, readonly StemName[]>> = {
  htdemucs: FOUR_STEM_NAMES,
  htdemucs_6s: SIX_STEM_NAMES,
}

export type StemTierCapabilities = {
  enabled: boolean
  models: readonly StemModelName[]
  defaultModel: StemModelName | null
  monthlyFreeSeparations: number
  usesGeneralQuota: boolean
}

// ENTERPRISE se declara explícitamente deshabilitado: no hereda los permisos de
// PRO. Cualquier acceso enterprise requiere una concesión explícita futura.
export const STEM_TIER_CAPABILITIES: Readonly<
  Record<SubscriptionTierName, StemTierCapabilities>
> = {
  FREE: {
    enabled: true,
    models: ['htdemucs'],
    defaultModel: 'htdemucs',
    monthlyFreeSeparations: FREE_STEM_SEPARATIONS_PER_MONTH,
    usesGeneralQuota: false,
  },
  STARTER: {
    enabled: true,
    models: ['htdemucs'],
    defaultModel: 'htdemucs',
    monthlyFreeSeparations: 0,
    usesGeneralQuota: true,
  },
  PRO: {
    enabled: true,
    models: ['htdemucs', 'htdemucs_6s'],
    defaultModel: 'htdemucs',
    monthlyFreeSeparations: 0,
    usesGeneralQuota: true,
  },
  ENTERPRISE: {
    enabled: false,
    models: [],
    defaultModel: null,
    monthlyFreeSeparations: 0,
    usesGeneralQuota: false,
  },
}

export function stemCapabilitiesForTier(tier: SubscriptionTierName): StemTierCapabilities {
  return STEM_TIER_CAPABILITIES[tier]
}

export function isStemModelName(value: string): value is StemModelName {
  return (STEM_MODEL_NAMES as readonly string[]).includes(value)
}

export function isStemName(value: string): value is StemName {
  return (STEM_NAMES as readonly string[]).includes(value)
}

export function isStemFormatName(value: string): value is StemFormatName {
  return (STEM_FORMAT_NAMES as readonly string[]).includes(value)
}

export function isStemJobStatusName(value: string): value is StemJobStatusName {
  return (STEM_JOB_STATUS_NAMES as readonly string[]).includes(value)
}

export function isStemWorkerStatusName(value: string): value is StemWorkerStatusName {
  return (STEM_WORKER_STATUS_NAMES as readonly string[]).includes(value)
}

export class UnknownStemWorkerStatusError extends Error {
  constructor(public readonly value: string) {
    super(`Estado de worker de stems desconocido: ${value}`)
    this.name = 'UnknownStemWorkerStatusError'
  }
}

/**
 * Mapea el estado del worker Demucs al estado persistido de StemJob.
 *
 * `succeeded` NO se mapea a `completed`: el worker terminó la separación, pero
 * los assets aún deben subirse y verificarse. El estado persistido correcto es
 * `persisting`; la API solo marcará `completed` después de verificar todos los
 * StemAsset. Un valor desconocido lanza para impedir una persistencia silenciosa.
 */
export function stemJobStatusFromWorkerStatus(value: string): StemJobStatusName {
  switch (value) {
    case 'queued':
      return 'queued'
    case 'running':
      return 'processing'
    case 'succeeded':
      return 'persisting'
    case 'failed':
      return 'failed'
    case 'cancelled':
      return 'cancelled'
    default:
      throw new UnknownStemWorkerStatusError(value)
  }
}

export function isStemModelAllowedForTier(
  tier: SubscriptionTierName,
  model: string,
): model is StemModelName {
  return (stemCapabilitiesForTier(tier).models as readonly string[]).includes(model)
}

export function defaultStemModelForTier(tier: SubscriptionTierName): StemModelName | null {
  return stemCapabilitiesForTier(tier).defaultModel
}

export function allowedStemsForModel(model: StemModelName): readonly StemName[] {
  return STEM_MODEL_STEMS[model]
}

export function isStemAllowedForModel(model: StemModelName, stem: string): stem is StemName {
  return (allowedStemsForModel(model) as readonly string[]).includes(stem)
}

/**
 * Resuelve el modelo efectivo. Devuelve null si el tier no tiene acceso o si el
 * modelo solicitado no está permitido. El llamador decide el error de negocio.
 */
export function resolveStemModelForTier(
  tier: SubscriptionTierName,
  requested?: string | null,
): StemModelName | null {
  const capabilities = stemCapabilitiesForTier(tier)
  if (!capabilities.enabled) return null
  if (requested === undefined || requested === null) return capabilities.defaultModel
  return isStemModelAllowedForTier(tier, requested) ? requested : null
}

/**
 * Normaliza los stems solicitados para un modelo. Sin lista explícita devuelve
 * todos los stems del modelo. Devuelve null si la lista está vacía, repite un
 * stem o incluye uno que el modelo no produce (p. ej. guitar en htdemucs).
 */
export function resolveRequestedStems(
  model: StemModelName,
  requested?: readonly string[] | null,
): StemName[] | null {
  const allowed = allowedStemsForModel(model)
  if (requested === undefined || requested === null) return [...allowed]
  if (requested.length === 0) return null

  const seen = new Set<string>()
  for (const stem of requested) {
    if (!isStemAllowedForModel(model, stem) || seen.has(stem)) return null
    seen.add(stem)
  }
  return [...seen] as StemName[]
}

export function stemQuotaKindForTier(tier: SubscriptionTierName): StemQuotaKind | null {
  const capabilities = stemCapabilitiesForTier(tier)
  if (!capabilities.enabled) return null
  return capabilities.usesGeneralQuota ? 'general' : 'free_stem'
}

// ─── Contratos públicos API ↔ frontend ──────────────────────────────────────

export type StemSeparationRequest = {
  source_generation_id: string
  model?: StemModelName
  stems?: StemName[]
  output_format?: StemFormatName
  idempotency_key?: string
}

export type StemAssetView = {
  stem: StemName
  format: StemFormatName
  size_bytes: number
  content_type: string
  download_url: string | null
}

export type StemJobView = {
  id: string
  source_generation_id: string
  status: StemJobStatusName
  model: StemModelName
  requested_stems: StemName[]
  output_format: StemFormatName
  assets: StemAssetView[]
  error: { code: string; message: string } | null
  created_at: string
  updated_at: string
  completed_at: string | null
}

export type StemJobAcceptedView = {
  stem_job_id: string
  status: StemJobStatusName
  status_url: string
  job_url: string
}

export type StemCapabilitiesView = {
  tier: SubscriptionTierName
  enabled: boolean
  models: readonly StemModelName[]
  default_model: StemModelName | null
  stems_by_model: Readonly<Record<StemModelName, readonly StemName[]>>
  monthly_free_separations: number
  uses_general_quota: boolean
}
