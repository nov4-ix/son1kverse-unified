// ─── SON1KVERSE — Fuente de audio para separación de stems ──────────────────
// El cliente solo envía source_generation_id. La ruta/clave de audio se resuelve
// aquí desde una Generation COMPLETED del usuario autenticado; nunca se acepta
// una ruta arbitraria desde el body.

import { GenerationStatus } from '@son1k/db'
import { ForbiddenError, NotFoundError, ValidationError } from '../core/errors.js'
import { prisma } from '../storage/client.js'
import { r2KeyFromAudioUrl } from '../storage/r2.js'

export type StemSource = {
  generationId: string
  userId: string
  audioUrl: string | null
  externalJobId: string | null
  r2Key: string | null
}

const R2_SCHEME = 'r2://'
const HTTP_SCHEME = /^https?:\/\//i

function hasControlChars(value: string): boolean {
  for (const char of value) {
    const code = char.charCodeAt(0)
    if (code <= 0x1f || code === 0x7f) return true
  }
  return false
}

function normalizeOptionalText(value: string | null): string | null {
  if (value === null) return null
  const trimmed = value.trim()
  return trimmed === '' ? null : trimmed
}

function isSafePathLike(value: string): boolean {
  if (hasControlChars(value)) return false
  const segments = value.split(/[\\/]+/)
  return !segments.includes('..')
}

function isSafeR2Key(key: string): boolean {
  if (key === '' || hasControlChars(key)) return false
  return key.split('/').every((segment) => segment !== '' && segment !== '.' && segment !== '..')
}

function normalizeExternalJobId(value: string | null): string | null {
  const trimmed = normalizeOptionalText(value)
  if (trimmed !== null && hasControlChars(trimmed)) {
    throw new ValidationError({
      source_generation_id: 'El externalJobId de la generación fuente no es válido',
    })
  }
  return trimmed
}

function validateAudioSource(audioUrl: string | null): {
  audioUrl: string | null
  r2Key: string | null
} {
  if (audioUrl === null) return { audioUrl: null, r2Key: null }
  if (hasControlChars(audioUrl)) {
    throw new ValidationError({
      source_generation_id: 'La URL de audio de la generación fuente no es válida',
    })
  }

  if (audioUrl.startsWith(R2_SCHEME)) {
    const r2Key = r2KeyFromAudioUrl(audioUrl)
    if (r2Key === null || !isSafeR2Key(r2Key)) {
      throw new ValidationError({
        source_generation_id: 'La URL de audio R2 de la generación fuente no es válida',
      })
    }
    return { audioUrl, r2Key }
  }

  if (HTTP_SCHEME.test(audioUrl)) {
    let parsed: URL
    try {
      parsed = new URL(audioUrl)
    } catch {
      throw new ValidationError({
        source_generation_id: 'La URL de audio de la generación fuente no es válida',
      })
    }
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      throw new ValidationError({
        source_generation_id: 'La URL de audio de la generación fuente no es válida',
      })
    }
    return { audioUrl, r2Key: null }
  }

  // Ruta local/API heredada de Music Lab o de la API principal.
  if (!isSafePathLike(audioUrl)) {
    throw new ValidationError({
      source_generation_id: 'La ruta de audio de la generación fuente no es válida',
    })
  }
  return { audioUrl, r2Key: null }
}

export async function resolveStemSource(
  userId: string,
  generationId: string,
): Promise<StemSource> {
  const generation = await prisma.generation.findUnique({
    where: { id: generationId },
    select: {
      id: true,
      userId: true,
      status: true,
      audioUrl: true,
      externalJobId: true,
    },
  })
  if (generation === null) throw new NotFoundError('Generación fuente no encontrada')
  if (generation.userId !== userId) throw new ForbiddenError()
  if (generation.status !== GenerationStatus.COMPLETED) {
    throw new ValidationError({
      source_generation_id: 'La generación fuente todavía no está completada',
    })
  }

  const audioUrl = normalizeOptionalText(generation.audioUrl)
  const externalJobId = normalizeExternalJobId(generation.externalJobId)
  if (audioUrl === null && externalJobId === null) {
    throw new ValidationError({
      source_generation_id: 'La generación fuente no tiene audio disponible',
    })
  }

  const validated = validateAudioSource(audioUrl)
  return {
    generationId: generation.id,
    userId: generation.userId,
    audioUrl: validated.audioUrl,
    externalJobId,
    r2Key: validated.r2Key,
  }
}
