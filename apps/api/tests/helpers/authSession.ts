// ─── Tests — Helper de sesión autenticada ────────────────────────────────────
// Firma JWTs con `sub` + `jti` y deja el mock de Prisma listo para que el guard
// global (`assertActiveSession`) vea una sesión vigente de un usuario activo.
// El guard consulta `user.findUnique({ select: { isActive: true } })`; el resto
// de rutas puede consultar el mismo modelo con otra forma, así que se envuelve
// la implementación existente en vez de reemplazarla.

import type { FastifyInstance } from 'fastify'
import type { Mock } from 'vitest'

export interface SessionPrismaMock {
  user: { findUnique: Mock }
  refreshToken: { findUnique: Mock }
}

export interface ActiveSessionOptions {
  userId: string
  isActive?: boolean
  expiresAt?: Date
  user?: Record<string, unknown>
}

// Token de sesión para tests: mismo `sub`/`jti` que emite la ruta real.
export function signSession(
  app: FastifyInstance,
  userId: string,
  extra: Record<string, unknown> = {},
): string {
  return app.jwt.sign({ sub: userId, jti: `session-${userId}`, ...extra })
}

export function mockActiveSession(
  prisma: SessionPrismaMock,
  options: ActiveSessionOptions,
): void {
  const {
    userId,
    isActive = true,
    expiresAt = new Date(Date.now() + 60_000),
    user = {},
  } = options

  prisma.refreshToken.findUnique.mockResolvedValue({ userId, expiresAt })

  const previous = prisma.user.findUnique.getMockImplementation()
  prisma.user.findUnique.mockImplementation((args?: { select?: Record<string, unknown> }) => {
    const select = args?.select
    const isActiveOnly =
      select !== undefined && Object.keys(select).length === 1 && select['isActive'] === true
    if (isActiveOnly) return Promise.resolve({ isActive })
    if (previous !== undefined) return previous(args)
    return Promise.resolve({ isActive, ...user })
  })
}
