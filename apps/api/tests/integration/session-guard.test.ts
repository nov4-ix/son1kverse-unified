import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { FastifyInstance } from 'fastify'

vi.hoisted(() => {
  process.env['NODE_ENV'] = 'test'
  process.env['JWT_SECRET'] ??= 'test-secret-0123456789-0123456789-abcdef'
})

const prismaMock = {
  user: { findUnique: vi.fn() },
  refreshToken: { findUnique: vi.fn(), deleteMany: vi.fn() },
}

vi.mock('../../src/storage/client.js', () => ({ prisma: prismaMock }))

const { buildServer } = await import('../../src/api/server.js')
const { config } = await import('../../src/config/index.js')

const PROBE_URL = '/api/v1/__auth_probe'
const FUTURE = (): Date => new Date(Date.now() + 60_000)
const PAST = (): Date => new Date(Date.now() - 60_000)

describe('guard de sesión en el preHandler global', () => {
  let app: FastifyInstance
  const originalAllowAnonDev = config.ALLOW_ANON_DEV

  function sign(claims: Record<string, unknown>): string {
    return app.jwt.sign(claims)
  }

  function bearer(token: string): { authorization: string } {
    return { authorization: `Bearer ${token}` }
  }

  beforeEach(async () => {
    vi.clearAllMocks()
    config.ALLOW_ANON_DEV = false

    app = await buildServer()
    // Ruta de sonda: solo comprueba el comportamiento del hook global, sin
    // depender de la lógica de negocio de ninguna ruta protegida real.
    app.get(PROBE_URL, async () => ({ ok: true }))
    await app.ready()

    prismaMock.user.findUnique.mockResolvedValue({ isActive: true })
    prismaMock.refreshToken.findUnique.mockResolvedValue({
      userId: 'user-1',
      expiresAt: FUTURE(),
    })
    prismaMock.refreshToken.deleteMany.mockResolvedValue({ count: 1 })
  })

  afterEach(async () => {
    config.ALLOW_ANON_DEV = originalAllowAnonDev
    await app.close()
  })

  it('1. rechaza una petición protegida sin JWT', async () => {
    const res = await app.inject({ method: 'GET', url: PROBE_URL })

    expect(res.statusCode).toBe(401)
    expect(res.json().error.code).toBe('UNAUTHORIZED')
    expect(prismaMock.refreshToken.findUnique).not.toHaveBeenCalled()
  })

  it('2. rechaza un JWT sin jti', async () => {
    const res = await app.inject({
      method: 'GET',
      url: PROBE_URL,
      headers: bearer(sign({ sub: 'user-1' })),
    })

    expect(res.statusCode).toBe(401)
    expect(res.json().error.code).toBe('UNAUTHORIZED')
    expect(prismaMock.refreshToken.findUnique).not.toHaveBeenCalled()
  })

  it('3. rechaza un JWT cuya sesión no existe', async () => {
    prismaMock.refreshToken.findUnique.mockResolvedValue(null)

    const res = await app.inject({
      method: 'GET',
      url: PROBE_URL,
      headers: bearer(sign({ sub: 'user-1', jti: 'session-inexistente' })),
    })

    expect(res.statusCode).toBe(401)
    expect(res.json().error.code).toBe('UNAUTHORIZED')
  })

  it('4. rechaza una sesión perteneciente a otro usuario', async () => {
    prismaMock.refreshToken.findUnique.mockResolvedValue({
      userId: 'user-2',
      expiresAt: FUTURE(),
    })

    const res = await app.inject({
      method: 'GET',
      url: PROBE_URL,
      headers: bearer(sign({ sub: 'user-1', jti: 'session-de-otro' })),
    })

    expect(res.statusCode).toBe(401)
    expect(res.json().error.code).toBe('UNAUTHORIZED')
  })

  it('5. rechaza una sesión expirada', async () => {
    prismaMock.refreshToken.findUnique.mockResolvedValue({
      userId: 'user-1',
      expiresAt: PAST(),
    })

    const res = await app.inject({
      method: 'GET',
      url: PROBE_URL,
      headers: bearer(sign({ sub: 'user-1', jti: 'session-expirada' })),
    })

    expect(res.statusCode).toBe(401)
    expect(res.json().error.code).toBe('UNAUTHORIZED')
  })

  it('6. rechaza una cuenta desactivada', async () => {
    prismaMock.user.findUnique.mockResolvedValue({ isActive: false })

    const res = await app.inject({
      method: 'GET',
      url: PROBE_URL,
      headers: bearer(sign({ sub: 'user-1', jti: 'session-1' })),
    })

    expect(res.statusCode).toBe(401)
    expect(res.json().error.code).toBe('UNAUTHORIZED')
  })

  it('7. permite una sesión vigente de un usuario activo', async () => {
    const res = await app.inject({
      method: 'GET',
      url: PROBE_URL,
      headers: bearer(sign({ sub: 'user-1', jti: 'session-1' })),
    })

    expect(res.statusCode).toBe(200)
    expect(res.json()).toEqual({ ok: true })
    expect(prismaMock.refreshToken.findUnique).toHaveBeenCalledTimes(1)
    expect(prismaMock.user.findUnique).toHaveBeenCalledWith({
      where: { id: 'user-1' },
      select: { isActive: true },
    })
  })

  it('8. un error de base de datos al validar la sesión no se convierte en 401', async () => {
    prismaMock.refreshToken.findUnique.mockRejectedValue(new Error('db caída'))

    const res = await app.inject({
      method: 'GET',
      url: PROBE_URL,
      headers: bearer(sign({ sub: 'user-1', jti: 'session-1' })),
    })

    expect(res.statusCode).toBe(500)
    expect(res.json().error.code).toBe('INTERNAL_ERROR')
  })

  it('9. las rutas públicas siguen funcionando sin JWT', async () => {
    const register = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/register',
      payload: {},
    })
    expect(register.statusCode).toBe(400)
    expect(register.json().error.code).toBe('VALIDATION_ERROR')

    const login = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/login',
      payload: {},
    })
    expect(login.statusCode).toBe(400)
    expect(login.json().error.code).toBe('VALIDATION_ERROR')

    expect(prismaMock.refreshToken.findUnique).not.toHaveBeenCalled()
  })

  it('10. ALLOW_ANON_DEV conserva su comportamiento actual', async () => {
    config.ALLOW_ANON_DEV = true

    const anon = await app.inject({ method: 'GET', url: PROBE_URL })
    expect(anon.statusCode).toBe(200)
    expect(anon.json()).toEqual({ ok: true })
    expect(prismaMock.refreshToken.findUnique).not.toHaveBeenCalled()
    expect(prismaMock.user.findUnique).not.toHaveBeenCalled()

    // El bypass solo aplica cuando NO hay cabecera Authorization: con token
    // presente se sigue verificando y el guard de sesión sigue exigiendo jti.
    const withHeader = await app.inject({
      method: 'GET',
      url: PROBE_URL,
      headers: bearer(sign({ sub: 'user-1' })),
    })
    expect(withHeader.statusCode).toBe(401)
    expect(withHeader.json().error.code).toBe('UNAUTHORIZED')
  })

  it('11. logout revoca la sesión y el mismo token deja de funcionar', async () => {
    const token = sign({ sub: 'user-1', jti: 'session-1' })

    const logout = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/logout',
      headers: bearer(token),
    })
    expect(logout.statusCode).toBe(200)
    expect(logout.json().data).toEqual({ loggedOut: true })
    expect(prismaMock.refreshToken.deleteMany).toHaveBeenCalledTimes(1)

    // Tras revocar, la sesión ya no existe para el guard.
    prismaMock.refreshToken.findUnique.mockResolvedValue(null)
    const probe = await app.inject({
      method: 'GET',
      url: PROBE_URL,
      headers: bearer(token),
    })
    expect(probe.statusCode).toBe(401)
    expect(probe.json().error.code).toBe('UNAUTHORIZED')
  })

  it('12. logout es idempotente con el mismo token', async () => {
    const token = sign({ sub: 'user-1', jti: 'session-1' })

    const first = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/logout',
      headers: bearer(token),
    })
    expect(first.statusCode).toBe(200)

    prismaMock.refreshToken.findUnique.mockResolvedValue(null)
    const second = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/logout',
      headers: bearer(token),
    })
    expect(second.statusCode).toBe(200)
    expect(second.json().data).toEqual({ loggedOut: true })
  })

  it('13. logout sin JWT responde 401', async () => {
    const res = await app.inject({ method: 'POST', url: '/api/v1/auth/logout' })

    expect(res.statusCode).toBe(401)
    expect(res.json().error.code).toBe('UNAUTHORIZED')
    expect(prismaMock.refreshToken.deleteMany).not.toHaveBeenCalled()
  })

  it('14. /auth/me sigue funcionando con el guard activo', async () => {
    prismaMock.user.findUnique.mockResolvedValue({
      id: 'user-1',
      email: 'alice@example.com',
      alias: 'alice',
      isActive: true,
      generationsUsedThisMonth: 0,
      generationsLimit: 3,
      storageUsedBytes: BigInt(0),
      storageLimit: BigInt(100),
      subscriptionTier: 'FREE',
      alvaeAccount: null,
    })

    const res = await app.inject({
      method: 'GET',
      url: '/api/v1/auth/me',
      headers: bearer(sign({ sub: 'user-1', jti: 'session-1' })),
    })

    expect(res.statusCode).toBe(200)
    expect(res.json().data.user).toMatchObject({ id: 'user-1', alias: 'alice' })
  })
})
