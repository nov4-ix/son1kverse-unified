// ─── SON1KVERSE — Guard de sesión revocable ───────────────────────────────────
// Un JWT firmado no basta: su `jti` debe corresponder a una sesión vigente del
// mismo usuario (`sub`) y la cuenta debe seguir activa. Lanza UnauthorizedError
// ante cualquier fallo de autenticación. Los fallos de infraestructura (base de
// datos caída) se propagan tal cual: no se disfrazan de 401, porque el cliente
// borra su token local al recibir uno.

import type { FastifyRequest } from 'fastify'
import { UnauthorizedError } from '../core/errors.js'
import { validateSession } from '../services/AuthTokenService.js'
import { prisma } from '../storage/client.js'
import { getAuthSessionId, getAuthUserId } from './request-auth.js'

export async function assertActiveSession(request: FastifyRequest): Promise<void> {
  const userId = getAuthUserId(request)
  const sessionId = getAuthSessionId(request)

  const [sessionValid, user] = await Promise.all([
    validateSession(sessionId, userId),
    prisma.user.findUnique({ where: { id: userId }, select: { isActive: true } }),
  ])

  if (!sessionValid || user === null || !user.isActive) throw new UnauthorizedError()
}
