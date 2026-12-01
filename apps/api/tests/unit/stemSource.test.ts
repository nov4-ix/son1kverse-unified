import { beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  findUnique: vi.fn(),
}))

vi.mock('../../src/config/index.js', () => ({
  config: {
    NODE_ENV: 'test',
    JWT_SECRET: 'test-jwt-secret-with-at-least-32-characters',
    R2_BUCKET: 'son1k-audio',
    R2_KEY_PREFIX: 'generations',
  },
}))
vi.mock('../../src/storage/client.js', () => ({
  prisma: { generation: { findUnique: mocks.findUnique } },
}))
vi.mock('../../src/storage/r2.js', () => ({
  r2KeyFromAudioUrl: (url: string | null) => {
    const prefix = 'r2://son1k-audio/'
    return url !== null && url.startsWith(prefix) ? url.slice(prefix.length) : null
  },
}))

import { resolveStemSource } from '../../src/stem/StemSourceService.js'

function row(overrides: Record<string, unknown> = {}) {
  return {
    id: 'gen_1',
    userId: 'user_1',
    status: 'COMPLETED',
    audioUrl: 'r2://son1k-audio/generations/user_1/job_1.wav',
    externalJobId: 'job_1',
    ...overrides,
  }
}

beforeEach(() => {
  mocks.findUnique.mockReset()
})

describe('resolveStemSource', () => {
  it('rechaza una generación inexistente', async () => {
    mocks.findUnique.mockResolvedValue(null)
    await expect(resolveStemSource('user_1', 'gen_missing')).rejects.toMatchObject({
      code: 'NOT_FOUND',
      statusCode: 404,
    })
  })

  it('rechaza una generación de otro usuario', async () => {
    mocks.findUnique.mockResolvedValue(row({ userId: 'user_2' }))
    await expect(resolveStemSource('user_1', 'gen_1')).rejects.toMatchObject({
      code: 'FORBIDDEN',
      statusCode: 403,
    })
  })

  it('rechaza una generación que aún no está COMPLETED', async () => {
    mocks.findUnique.mockResolvedValue(row({ status: 'PROCESSING' }))
    await expect(resolveStemSource('user_1', 'gen_1')).rejects.toMatchObject({
      code: 'VALIDATION_ERROR',
      statusCode: 400,
    })
  })

  it('rechaza una generación sin audio ni job externo', async () => {
    mocks.findUnique.mockResolvedValue(row({ audioUrl: null, externalJobId: null }))
    await expect(resolveStemSource('user_1', 'gen_1')).rejects.toMatchObject({
      code: 'VALIDATION_ERROR',
    })
  })

  it('resuelve la clave R2 sin aceptar rutas del cliente', async () => {
    mocks.findUnique.mockResolvedValue(row())
    const source = await resolveStemSource('user_1', 'gen_1')
    expect(source).toEqual({
      generationId: 'gen_1',
      userId: 'user_1',
      audioUrl: 'r2://son1k-audio/generations/user_1/job_1.wav',
      externalJobId: 'job_1',
      r2Key: 'generations/user_1/job_1.wav',
    })
    expect(mocks.findUnique).toHaveBeenCalledWith({
      where: { id: 'gen_1' },
      select: {
        id: true,
        userId: true,
        status: true,
        audioUrl: true,
        externalJobId: true,
      },
    })
  })

  it('acepta una generación con solo job externo (audio aún no archivado)', async () => {
    mocks.findUnique.mockResolvedValue(row({ audioUrl: null }))
    const source = await resolveStemSource('user_1', 'gen_1')
    expect(source.audioUrl).toBeNull()
    expect(source.r2Key).toBeNull()
    expect(source.externalJobId).toBe('job_1')
  })

  it('recorta audioUrl y externalJobId antes de devolverlos', async () => {
    mocks.findUnique.mockResolvedValue(
      row({
        audioUrl: '  r2://son1k-audio/generations/user_1/job_1.wav  ',
        externalJobId: '  job_1  ',
      }),
    )
    const source = await resolveStemSource('user_1', 'gen_1')
    expect(source.audioUrl).toBe('r2://son1k-audio/generations/user_1/job_1.wav')
    expect(source.externalJobId).toBe('job_1')
    expect(source.r2Key).toBe('generations/user_1/job_1.wav')
  })

  it('trata audioUrl y externalJobId en blanco como ausentes', async () => {
    mocks.findUnique.mockResolvedValue(row({ audioUrl: '   ', externalJobId: '   ' }))
    await expect(resolveStemSource('user_1', 'gen_1')).rejects.toMatchObject({
      code: 'VALIDATION_ERROR',
    })
  })

  it('rechaza una URL r2:// de otro bucket', async () => {
    mocks.findUnique.mockResolvedValue(
      row({ audioUrl: 'r2://otro-bucket/generations/user_1/job_1.wav' }),
    )
    await expect(resolveStemSource('user_1', 'gen_1')).rejects.toMatchObject({
      code: 'VALIDATION_ERROR',
      details: { source_generation_id: expect.stringContaining('R2') },
    })
  })

  it('rechaza una clave R2 con segmentos de traversal', async () => {
    mocks.findUnique.mockResolvedValue(
      row({ audioUrl: 'r2://son1k-audio/generations/../etc/passwd' }),
    )
    await expect(resolveStemSource('user_1', 'gen_1')).rejects.toMatchObject({
      code: 'VALIDATION_ERROR',
    })
  })

  it('acepta una URL http(s) como fuente externa', async () => {
    mocks.findUnique.mockResolvedValue(
      row({ audioUrl: 'https://cdn.example.com/audio/source.wav', externalJobId: null }),
    )
    const source = await resolveStemSource('user_1', 'gen_1')
    expect(source.audioUrl).toBe('https://cdn.example.com/audio/source.wav')
    expect(source.r2Key).toBeNull()
  })

  it('acepta una ruta local/API heredada sin clave R2', async () => {
    mocks.findUnique.mockResolvedValue(
      row({ audioUrl: '/api/v1/music/jobs/job_1/audio', externalJobId: null }),
    )
    const source = await resolveStemSource('user_1', 'gen_1')
    expect(source.audioUrl).toBe('/api/v1/music/jobs/job_1/audio')
    expect(source.r2Key).toBeNull()
  })

  it('rechaza una ruta local con traversal', async () => {
    mocks.findUnique.mockResolvedValue(
      row({ audioUrl: '/outputs/../../etc/passwd', externalJobId: null }),
    )
    await expect(resolveStemSource('user_1', 'gen_1')).rejects.toMatchObject({
      code: 'VALIDATION_ERROR',
    })
  })

  it('rechaza un audioUrl con caracteres de control', async () => {
    mocks.findUnique.mockResolvedValue(
      row({ audioUrl: 'r2://son1k-audio/generations/user_1/job\u0000.wav', externalJobId: null }),
    )
    await expect(resolveStemSource('user_1', 'gen_1')).rejects.toMatchObject({
      code: 'VALIDATION_ERROR',
    })
  })

  it('rechaza un externalJobId con caracteres de control', async () => {
    mocks.findUnique.mockResolvedValue(
      row({ audioUrl: null, externalJobId: 'job\u0000_1' }),
    )
    await expect(resolveStemSource('user_1', 'gen_1')).rejects.toMatchObject({
      code: 'VALIDATION_ERROR',
    })
  })
})
