import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { FastifyRequest } from 'fastify'

const h = vi.hoisted(() => ({
  validateSession: vi.fn(),
  findUser: vi.fn(),
}))

vi.mock('../../src/services/AuthTokenService.js', () => ({
  validateSession: h.validateSession,
}))
vi.mock('../../src/storage/client.js', () => ({
  prisma: { user: { findUnique: h.findUser } },
}))

import { UnauthorizedError } from '../../src/core/errors.js'
import { getAuthSessionId } from '../../src/api/request-auth.js'
import { assertActiveSession } from '../../src/api/sessionGuard.js'

const requestWith = (user: unknown): FastifyRequest =>
  ({ user }) as unknown as FastifyRequest

beforeEach(() => {
  h.validateSession.mockReset()
  h.findUser.mockReset()
  h.validateSession.mockResolvedValue(true)
  h.findUser.mockResolvedValue({ isActive: true })
})

describe('getAuthSessionId', () => {
  it('devuelve el claim jti', () => {
    expect(getAuthSessionId(requestWith({ sub: 'u1', jti: 's1' }))).toBe('s1')
  })

  it('rechaza si jti falta, está vacío o no es texto', () => {
    for (const claims of [{ sub: 'u1' }, { sub: 'u1', jti: '' }, { sub: 'u1', jti: 42 }]) {
      expect(() => getAuthSessionId(requestWith(claims))).toThrow(UnauthorizedError)
    }
  })

  it('rechaza si el payload no es un objeto', () => {
    for (const user of [undefined, null, 'texto']) {
      expect(() => getAuthSessionId(requestWith(user))).toThrow(UnauthorizedError)
    }
  })
})

describe('assertActiveSession', () => {
  it('acepta una sesión vigente de un usuario activo', async () => {
    await expect(
      assertActiveSession(requestWith({ sub: 'u1', jti: 's1' })),
    ).resolves.toBeUndefined()

    expect(h.validateSession).toHaveBeenCalledWith('s1', 'u1')
    expect(h.findUser).toHaveBeenCalledWith({ where: { id: 'u1' }, select: { isActive: true } })
  })

  it('rechaza un JWT sin jti sin consultar la base de datos', async () => {
    await expect(assertActiveSession(requestWith({ sub: 'u1' })))
      .rejects.toBeInstanceOf(UnauthorizedError)

    expect(h.validateSession).not.toHaveBeenCalled()
    expect(h.findUser).not.toHaveBeenCalled()
  })

  it('rechaza un JWT sin sub', async () => {
    await expect(assertActiveSession(requestWith({ jti: 's1' })))
      .rejects.toBeInstanceOf(UnauthorizedError)
  })

  it('rechaza si la sesión no es válida (revocada, expirada o de otro usuario)', async () => {
    h.validateSession.mockResolvedValue(false)

    await expect(assertActiveSession(requestWith({ sub: 'u1', jti: 's1' })))
      .rejects.toBeInstanceOf(UnauthorizedError)
  })

  it('rechaza si el usuario está desactivado', async () => {
    h.findUser.mockResolvedValue({ isActive: false })

    await expect(assertActiveSession(requestWith({ sub: 'u1', jti: 's1' })))
      .rejects.toBeInstanceOf(UnauthorizedError)
  })

  it('rechaza si el usuario ya no existe', async () => {
    h.findUser.mockResolvedValue(null)

    await expect(assertActiveSession(requestWith({ sub: 'u1', jti: 's1' })))
      .rejects.toBeInstanceOf(UnauthorizedError)
  })

  it('no disfraza un fallo de infraestructura como 401', async () => {
    h.findUser.mockRejectedValue(new Error('db caída'))

    const error = await assertActiveSession(requestWith({ sub: 'u1', jti: 's1' }))
      .catch((e: unknown) => e)

    expect(error).toBeInstanceOf(Error)
    expect(error).not.toBeInstanceOf(UnauthorizedError)
    expect((error as Error).message).toBe('db caída')
  })

  it('propaga un fallo de infraestructura de validateSession sin convertirlo en 401', async () => {
    h.validateSession.mockRejectedValue(new Error('db caída al validar sesión'))

    const error = await assertActiveSession(requestWith({ sub: 'u1', jti: 's1' }))
      .catch((e: unknown) => e)

    expect(error).toBeInstanceOf(Error)
    expect(error).not.toBeInstanceOf(UnauthorizedError)
    expect((error as Error).message).toBe('db caída al validar sesión')
  })
})
