import { describe, expect, it } from 'vitest'
import {
  STEM_JOB_STATUS_NAMES,
  STEM_WORKER_STATUS_NAMES,
  UnknownStemWorkerStatusError,
  isStemJobStatusName,
  isStemWorkerStatusName,
  stemJobStatusFromWorkerStatus,
} from '@son1k/shared-types'

describe('Contrato de estados de stems', () => {
  it('declara exactamente los estados del worker Demucs', () => {
    expect([...STEM_WORKER_STATUS_NAMES]).toEqual([
      'queued',
      'running',
      'succeeded',
      'failed',
      'cancelled',
    ])
  })

  it('reconoce solo estados de worker válidos', () => {
    for (const status of STEM_WORKER_STATUS_NAMES) {
      expect(isStemWorkerStatusName(status)).toBe(true)
    }
    expect(isStemWorkerStatusName('persisting')).toBe(false)
    expect(isStemWorkerStatusName('completed')).toBe(false)
    expect(isStemWorkerStatusName('')).toBe(false)
  })

  it('mapea cada estado del worker al estado persistido correcto', () => {
    expect(stemJobStatusFromWorkerStatus('queued')).toBe('queued')
    expect(stemJobStatusFromWorkerStatus('running')).toBe('processing')
    expect(stemJobStatusFromWorkerStatus('succeeded')).toBe('persisting')
    expect(stemJobStatusFromWorkerStatus('failed')).toBe('failed')
    expect(stemJobStatusFromWorkerStatus('cancelled')).toBe('cancelled')
  })

  it('solo devuelve estados persistidos declarados', () => {
    for (const workerStatus of STEM_WORKER_STATUS_NAMES) {
      const persisted = stemJobStatusFromWorkerStatus(workerStatus)
      expect(isStemJobStatusName(persisted)).toBe(true)
      expect(STEM_JOB_STATUS_NAMES).toContain(persisted)
    }
  })

  it('lanza ante un estado desconocido en vez de persistirlo en silencio', () => {
    expect(() => stemJobStatusFromWorkerStatus('succeeded_with_warnings')).toThrow(
      UnknownStemWorkerStatusError,
    )
    expect(() => stemJobStatusFromWorkerStatus('')).toThrow(UnknownStemWorkerStatusError)
    try {
      stemJobStatusFromWorkerStatus('unknown')
    } catch (error) {
      expect(error).toBeInstanceOf(UnknownStemWorkerStatusError)
      expect((error as UnknownStemWorkerStatusError).value).toBe('unknown')
    }
  })
})
