import { describe, expect, it } from 'vitest'
import {
  FOUR_STEM_NAMES,
  SIX_STEM_NAMES,
  STEM_TIER_CAPABILITIES,
  defaultStemModelForTier,
  isStemJobStatusName,
  isStemModelAllowedForTier,
  resolveRequestedStems,
  resolveStemModelForTier,
  stemCapabilitiesForTier,
  stemQuotaKindForTier,
} from '@son1k/shared-types'

describe('Capacidades Demucs por SubscriptionTier', () => {
  it('FREE: una separación mensual independiente y solo htdemucs', () => {
    const caps = stemCapabilitiesForTier('FREE')
    expect(caps.enabled).toBe(true)
    expect(caps.models).toEqual(['htdemucs'])
    expect(caps.defaultModel).toBe('htdemucs')
    expect(caps.monthlyFreeSeparations).toBe(1)
    expect(caps.usesGeneralQuota).toBe(false)
    expect(stemQuotaKindForTier('FREE')).toBe('free_stem')
  })

  it('STARTER: htdemucs de cuatro stems y cuota general', () => {
    const caps = stemCapabilitiesForTier('STARTER')
    expect(caps.models).toEqual(['htdemucs'])
    expect(caps.usesGeneralQuota).toBe(true)
    expect(stemQuotaKindForTier('STARTER')).toBe('general')
    expect(resolveRequestedStems('htdemucs')).toEqual([...FOUR_STEM_NAMES])
  })

  it('PRO: htdemucs o htdemucs_6s, con guitar y piano solo en 6s', () => {
    const caps = stemCapabilitiesForTier('PRO')
    expect(caps.models).toEqual(['htdemucs', 'htdemucs_6s'])
    expect(caps.defaultModel).toBe('htdemucs')
    expect(caps.usesGeneralQuota).toBe(true)
    expect(stemQuotaKindForTier('PRO')).toBe('general')
    expect(resolveRequestedStems('htdemucs_6s')).toEqual([...SIX_STEM_NAMES])
    expect(resolveRequestedStems('htdemucs_6s', ['guitar', 'piano'])).toEqual([
      'guitar',
      'piano',
    ])
  })

  it('ENTERPRISE no hereda permisos PRO automáticamente', () => {
    const caps = stemCapabilitiesForTier('ENTERPRISE')
    expect(caps.enabled).toBe(false)
    expect(caps.models).toEqual([])
    expect(caps.defaultModel).toBeNull()
    expect(stemQuotaKindForTier('ENTERPRISE')).toBeNull()
    expect(isStemModelAllowedForTier('ENTERPRISE', 'htdemucs')).toBe(false)
  })

  it('todos los tiers están declarados explícitamente', () => {
    expect(Object.keys(STEM_TIER_CAPABILITIES).sort()).toEqual([
      'ENTERPRISE',
      'FREE',
      'PRO',
      'STARTER',
    ])
  })
})

describe('Estados de StemJob', () => {
  it('reconoce los estados persistidos y rechaza valores arbitrarios', () => {
    expect(isStemJobStatusName('persisting')).toBe(true)
    expect(isStemJobStatusName('completed')).toBe(true)
    expect(isStemJobStatusName('succeeded')).toBe(false)
    expect(isStemJobStatusName('')).toBe(false)
  })
})

describe('resolveStemModelForTier', () => {
  it('usa el modelo por defecto del tier', () => {
    expect(defaultStemModelForTier('FREE')).toBe('htdemucs')
    expect(resolveStemModelForTier('FREE')).toBe('htdemucs')
    expect(resolveStemModelForTier('PRO')).toBe('htdemucs')
  })

  it('rechaza htdemucs_6s fuera de PRO', () => {
    expect(resolveStemModelForTier('FREE', 'htdemucs_6s')).toBeNull()
    expect(resolveStemModelForTier('STARTER', 'htdemucs_6s')).toBeNull()
  })

  it('permite htdemucs_6s en PRO', () => {
    expect(resolveStemModelForTier('PRO', 'htdemucs_6s')).toBe('htdemucs_6s')
  })
})

describe('resolveRequestedStems', () => {
  it('rechaza guitar o piano en htdemucs', () => {
    expect(resolveRequestedStems('htdemucs', ['vocals', 'guitar'])).toBeNull()
    expect(resolveRequestedStems('htdemucs', ['piano'])).toBeNull()
  })

  it('rechaza listas vacías, duplicadas o desconocidas', () => {
    expect(resolveRequestedStems('htdemucs', [])).toBeNull()
    expect(resolveRequestedStems('htdemucs', ['vocals', 'vocals'])).toBeNull()
    expect(resolveRequestedStems('htdemucs', ['vocals', 'strings'])).toBeNull()
  })

  it('acepta un subconjunto válido de los stems del modelo', () => {
    expect(resolveRequestedStems('htdemucs', ['drums', 'bass'])).toEqual(['drums', 'bass'])
  })
})
