// ─── SON1KVERSE — Identidad desde el JWT ─────────────────────────────────────
// El userId SIEMPRE sale del claim `sub`. Nunca del body ni de un query param.

import type { FastifyRequest } from 'fastify'
import { UnauthorizedError } from '../core/errors.js'

export function getAuthUserId(request: FastifyRequest): string {
  const claims = request.user
  if (typeof claims !== 'object' || claims === null) throw new UnauthorizedError()

  const sub = (claims as Record<string, unknown>)['sub']
  if (typeof sub !== 'string' || sub === '') throw new UnauthorizedError()
  return sub
}

// El identificador de sesión viaja en el claim estándar `jti`. Mismo criterio que
// getAuthUserId: si falta o no es texto, la request no está autenticada.
export function getAuthSessionId(request: FastifyRequest): string {
  const claims = request.user
  if (typeof claims !== 'object' || claims === null) throw new UnauthorizedError()

  const jti = (claims as Record<string, unknown>)['jti']
  if (typeof jti !== 'string' || jti === '') throw new UnauthorizedError()
  return jti
}
