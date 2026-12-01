import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { FastifyInstance } from 'fastify'

const prismaMock = {
  user: { findUnique: vi.fn(), create: vi.fn() },
  refreshToken: { create: vi.fn() },
}

vi.mock('../../src/storage/client.js', () => ({ prisma: prismaMock }))

const { buildServer } = await import('../../src/api/server.js')
const { config } = await import('../../src/config/index.js')
const { hashPassword } = await import('../../src/services/PasswordService.js')
const { hashToken, parseExpiresIn } = await import('../../src/services/AuthTokenService.js')

const PASSWORD = 'Str0ng-Passw0rd!'
const baseUser = { id: 'u1', email: 'alice@example.com', alias: 'alice', isActive: true }

type TokenBody = { data: { token: string } }

describe('login y registro emiten sesiones revocables', () => {
  let app: FastifyInstance

  beforeEach(async () => {
    vi.clearAllMocks()
    app = await buildServer()
    await app.ready()
    prismaMock.refreshToken.create.mockResolvedValue({})
  })

  afterEach(async () => {
    await app.close()
  })

  // El JWT trae sub y jti, la sesión guardada es el hash de ese jti (nunca el jti
  // en claro) y `exp` coincide con la vigencia de la sesión en base de datos.
  function expectSessionBound(token: string, userId: string): void {
    const claims = app.jwt.decode(token) as unknown as Record<string, unknown>
    expect(claims['sub']).toBe(userId)
    expect(typeof claims['jti']).toBe('string')

    expect(prismaMock.refreshToken.create).toHaveBeenCalledTimes(1)
    const { data } = prismaMock.refreshToken.create.mock.calls[0]![0] as {
      data: { token: string; userId: string; expiresAt: Date }
    }
    expect(data.userId).toBe(userId)
    expect(data.token).toBe(hashToken(claims['jti'] as string))
    expect(data.token).not.toBe(claims['jti'])

    expect(claims['exp']).toBe(Math.floor(data.expiresAt.getTime() / 1000))
    const ttlSeconds = parseExpiresIn(config.JWT_EXPIRES_IN) / 1000
    const lived = (claims['exp'] as number) - (claims['iat'] as number)
    expect(Math.abs(lived - ttlSeconds)).toBeLessThanOrEqual(1)
  }

  it('register crea la sesión y firma el JWT con su jti y exp', async () => {
    prismaMock.user.findUnique.mockResolvedValue(null)
    prismaMock.user.create.mockResolvedValue(baseUser)

    const res = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/register',
      payload: { email: baseUser.email, alias: baseUser.alias, password: PASSWORD },
    })

    expect(res.statusCode).toBe(201)
    expectSessionBound(res.json<TokenBody>().data.token, 'u1')
  })

  it('login con credenciales válidas crea la sesión y firma el JWT con su jti y exp', async () => {
    prismaMock.user.findUnique.mockResolvedValue({
      ...baseUser,
      passwordHash: await hashPassword(PASSWORD),
    })

    const res = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/login',
      payload: { email: baseUser.email, password: PASSWORD },
    })

    expect(res.statusCode).toBe(200)
    expectSessionBound(res.json<TokenBody>().data.token, 'u1')
  })

  it('login con contraseña incorrecta responde 401 y no crea sesión', async () => {
    prismaMock.user.findUnique.mockResolvedValue({
      ...baseUser,
      passwordHash: await hashPassword(PASSWORD),
    })

    const res = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/login',
      payload: { email: baseUser.email, password: 'otra-contraseña-1' },
    })

    expect(res.statusCode).toBe(401)
    expect(prismaMock.refreshToken.create).not.toHaveBeenCalled()
  })

  it('login con email desconocido responde 401 y no crea sesión', async () => {
    prismaMock.user.findUnique.mockResolvedValue(null)

    const res = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/login',
      payload: { email: 'nadie@example.com', password: PASSWORD },
    })

    expect(res.statusCode).toBe(401)
    expect(prismaMock.refreshToken.create).not.toHaveBeenCalled()
  })

  it('login de una cuenta desactivada responde 401 aunque la contraseña sea correcta', async () => {
    prismaMock.user.findUnique.mockResolvedValue({
      ...baseUser,
      isActive: false,
      passwordHash: await hashPassword(PASSWORD),
    })

    const res = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/login',
      payload: { email: baseUser.email, password: PASSWORD },
    })

    expect(res.statusCode).toBe(401)
    expect(prismaMock.refreshToken.create).not.toHaveBeenCalled()
  })
})
