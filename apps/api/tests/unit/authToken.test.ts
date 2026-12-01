import { beforeEach, describe, expect, it, vi } from 'vitest'

const h = vi.hoisted(() => {
  type TokenRow = {
    id: string
    tokenHash: string
    type: string
    userId: string
    expiresAt: Date
    usedAt: Date | null
    createdAt: Date
  }
  type SessionRow = {
    id: string
    token: string
    userId: string
    expiresAt: Date
    createdAt: Date
  }

  const tokens: TokenRow[] = []
  const sessions: SessionRow[] = []
  const userUpdates: Array<{ where: Record<string, unknown>; data: Record<string, unknown> }> = []
  let seq = 0
  let lockTail: Promise<void> = Promise.resolve()

  const matches = (row: Record<string, any>, where: Record<string, any>): boolean => {
    if (where.userId !== undefined && row.userId !== where.userId) return false
    if (where.type !== undefined && row.type !== where.type) return false
    if (where.tokenHash !== undefined && row.tokenHash !== where.tokenHash) return false
    if (where.id !== undefined && row.id !== where.id) return false
    if (where.usedAt === null && row.usedAt !== null) return false
    if (
      where.expiresAt?.gt !== undefined
      && !(row.expiresAt.getTime() > where.expiresAt.gt.getTime())
    ) {
      return false
    }
    return true
  }

  const authToken = {
    findUnique: async ({ where }: any): Promise<TokenRow | null> =>
      tokens.find((row) => matches(row, where)) ?? null,
    updateMany: async ({ where, data }: any): Promise<{ count: number }> => {
      let count = 0
      for (const row of tokens) {
        if (!matches(row, where)) continue
        if (data.usedAt !== undefined) row.usedAt = data.usedAt
        count++
      }
      return { count }
    },
    create: async ({ data }: any): Promise<TokenRow> => {
      const row: TokenRow = {
        id: `tok_${++seq}`,
        createdAt: new Date(),
        usedAt: null,
        ...data,
      }
      tokens.push(row)
      return row
    },
  }

  const refreshToken = {
    create: async ({ data }: any): Promise<SessionRow> => {
      const row: SessionRow = {
        id: `rt_${++seq}`,
        createdAt: new Date(),
        ...data,
      }
      sessions.push(row)
      return row
    },
    deleteMany: async ({ where }: any): Promise<{ count: number }> => {
      let count = 0
      for (let i = sessions.length - 1; i >= 0; i--) {
        const row = sessions[i]!
        if (where.userId !== undefined && row.userId !== where.userId) continue
        if (where.token !== undefined && row.token !== where.token) continue
        sessions.splice(i, 1)
        count++
      }
      return { count }
    },
    findUnique: async ({ where }: any): Promise<SessionRow | null> =>
      sessions.find((row) => row.token === where.token) ?? null,
  }

  const user = {
    update: async ({ where, data }: any) => {
      userUpdates.push({ where, data })
      return { id: where.id, ...data }
    },
  }

  const prisma = {
    authToken,
    refreshToken,
    user,
    // Emula una transacción. Las emisiones de tokens piden un advisory lock
    // (hashtext) que serializa el bloque; los consumos no lo piden y corren
    // concurrentemente contra el updateMany condicional.
    $transaction: async (fn: (tx: any) => Promise<any>): Promise<any> => {
      let release: (() => void) | undefined
      const tx = {
        authToken,
        refreshToken,
        user,
        $executeRaw: async (): Promise<number> => {
          const previous = lockTail
          let unlock!: () => void
          lockTail = new Promise<void>((resolve) => { unlock = resolve })
          await previous
          release = unlock
          return 0
        },
      }
      try {
        return await fn(tx)
      } finally {
        release?.()
      }
    },
  }

  const reset = (): void => {
    tokens.length = 0
    sessions.length = 0
    userUpdates.length = 0
    seq = 0
    lockTail = Promise.resolve()
  }

  return { tokens, sessions, userUpdates, prisma, reset }
})

vi.mock('../../src/storage/client.js', () => ({ prisma: h.prisma }))
vi.mock('../../src/services/EmailService.js', () => ({ sendEmail: vi.fn(async () => {}) }))
vi.mock('../../src/config/index.js', () => ({
  config: {
    JWT_EXPIRES_IN: '7d',
    APP_BASE_URL: 'https://app.son1kverse.test/',
    EMAIL_VERIFICATION_TTL_MINUTES: 60,
    PASSWORD_RESET_TTL_MINUTES: 15,
    EMAIL_PROVIDER: 'console',
    EMAIL_API_KEY: '',
    EMAIL_FROM: 'SON1KVERSE <no-reply@test>',
  },
}))

import { ValidationError } from '../../src/core/errors.js'
import { sendEmail } from '../../src/services/EmailService.js'
import {
  consumeAuthToken,
  createSession,
  generateOpaqueToken,
  hashToken,
  issueAuthToken,
  parseExpiresIn,
  resetPasswordWithToken,
  revokeAllSessions,
  revokeSession,
  sendVerificationEmail,
  validateSession,
  verifyEmailWithToken,
} from '../../src/services/AuthTokenService.js'

async function seedToken(
  overrides: Partial<{
    type: string
    userId: string
    expiresAt: Date
    usedAt: Date | null
  }> = {},
): Promise<string> {
  const rawToken = generateOpaqueToken()
  await h.prisma.authToken.create({
    data: {
      tokenHash: hashToken(rawToken),
      type: overrides.type ?? 'EMAIL_VERIFICATION',
      userId: overrides.userId ?? 'u1',
      expiresAt: overrides.expiresAt ?? new Date(Date.now() + 60_000),
      usedAt: overrides.usedAt ?? null,
    },
  })
  return rawToken
}

beforeEach(() => {
  h.reset()
  vi.clearAllMocks()
})

describe('AuthTokenService — tokens de un solo uso', () => {
  it('acepta un token válido y solo persiste su SHA-256', async () => {
    const rawToken = await issueAuthToken('u1', 'EMAIL_VERIFICATION', 60)

    expect(h.tokens).toHaveLength(1)
    expect(h.tokens[0]!.tokenHash).toBe(hashToken(rawToken))
    expect(h.tokens[0]!.tokenHash).not.toBe(rawToken)

    await expect(consumeAuthToken(rawToken, 'EMAIL_VERIFICATION')).resolves.toBe('u1')
    expect(h.tokens[0]!.usedAt).not.toBeNull()
  })

  it('rechaza un token expirado', async () => {
    const rawToken = await seedToken({ expiresAt: new Date(Date.now() - 1_000) })

    await expect(consumeAuthToken(rawToken, 'EMAIL_VERIFICATION'))
      .rejects.toBeInstanceOf(ValidationError)
  })

  it('rechaza un token ya utilizado', async () => {
    const rawToken = await seedToken({ usedAt: new Date() })

    await expect(consumeAuthToken(rawToken, 'EMAIL_VERIFICATION'))
      .rejects.toBeInstanceOf(ValidationError)
  })

  it('rechaza un token de tipo incorrecto', async () => {
    const rawToken = await seedToken({ type: 'PASSWORD_RESET' })

    await expect(consumeAuthToken(rawToken, 'EMAIL_VERIFICATION'))
      .rejects.toBeInstanceOf(ValidationError)
  })

  it('en dos consumos concurrentes solo uno gana', async () => {
    const rawToken = await seedToken()

    const results = await Promise.allSettled([
      consumeAuthToken(rawToken, 'EMAIL_VERIFICATION'),
      consumeAuthToken(rawToken, 'EMAIL_VERIFICATION'),
    ])

    const fulfilled = results.filter((result) => result.status === 'fulfilled')
    const rejected = results.filter((result) => result.status === 'rejected')

    expect(fulfilled).toHaveLength(1)
    expect(rejected).toHaveLength(1)
    expect(h.tokens[0]!.usedAt).not.toBeNull()
  })

  it('en emisiones concurrentes del mismo tipo solo queda un token vigente', async () => {
    const [first, second] = await Promise.all([
      issueAuthToken('u1', 'EMAIL_VERIFICATION', 60),
      issueAuthToken('u1', 'EMAIL_VERIFICATION', 60),
    ])

    expect(first).not.toBe(second)

    const active = h.tokens.filter(
      (row) => row.userId === 'u1' && row.type === 'EMAIL_VERIFICATION' && row.usedAt === null,
    )
    expect(active).toHaveLength(1)
    expect([hashToken(first), hashToken(second)]).toContain(active[0]!.tokenHash)
  })
})

describe('AuthTokenService — sesiones revocables', () => {
  it('guarda solo el hash del identificador y devuelve su vigencia', async () => {
    const { sessionId, expiresAt, expiresInSeconds } = await createSession('u1')

    expect(h.sessions).toHaveLength(1)
    expect(h.sessions[0]!.token).toBe(hashToken(sessionId))
    expect(h.sessions[0]!.token).not.toBe(sessionId)
    expect(h.sessions[0]!.expiresAt).toEqual(expiresAt)
    expect(expiresInSeconds).toBe(7 * 24 * 60 * 60)
    await expect(validateSession(sessionId, 'u1')).resolves.toBe(true)
  })

  it('rechaza el identificador de sesión de otro usuario', async () => {
    const { sessionId } = await createSession('u1')

    await expect(validateSession(sessionId, 'u2')).resolves.toBe(false)
  })

  it('rechaza un identificador desconocido', async () => {
    await expect(validateSession(generateOpaqueToken(), 'u1')).resolves.toBe(false)
  })

  it('revoca la sesión usando el identificador en claro', async () => {
    const { sessionId } = await createSession('u1')

    await revokeSession(sessionId)

    expect(h.sessions).toHaveLength(0)
    await expect(validateSession(sessionId, 'u1')).resolves.toBe(false)
  })

  it('considera inactiva una sesión expirada', async () => {
    const sessionId = generateOpaqueToken()
    h.sessions.push({
      id: 'rt_expired',
      token: hashToken(sessionId),
      userId: 'u1',
      expiresAt: new Date(Date.now() - 1_000),
      createdAt: new Date(),
    })

    await expect(validateSession(sessionId, 'u1')).resolves.toBe(false)
  })

  it('revoca todas las sesiones de un usuario sin tocar las de otros', async () => {
    await createSession('u1')
    await createSession('u1')
    const other = await createSession('u2')

    await expect(revokeAllSessions('u1')).resolves.toBe(2)

    expect(h.sessions.filter((row) => row.userId === 'u1')).toHaveLength(0)
    await expect(validateSession(other.sessionId, 'u2')).resolves.toBe(true)
  })
})

describe('AuthTokenService — parseExpiresIn', () => {
  it('convierte s, m, h y d a milisegundos', () => {
    expect(parseExpiresIn('30s')).toBe(30_000)
    expect(parseExpiresIn('15m')).toBe(900_000)
    expect(parseExpiresIn('2h')).toBe(7_200_000)
    expect(parseExpiresIn('7d')).toBe(604_800_000)
  })

  it('lanza error con formatos que ya no caen en silencio a 7 días', () => {
    for (const value of ['', '7', 'd', '0d', '-1d', '1.5h', '2 days', '15min', '7D']) {
      expect(() => parseExpiresIn(value)).toThrow()
    }
  })
})

describe('AuthTokenService — operaciones transaccionales', () => {
  it('verifica el correo consumiendo el token en la misma transacción', async () => {
    const rawToken = await issueAuthToken('u1', 'EMAIL_VERIFICATION', 60)

    await expect(verifyEmailWithToken(rawToken)).resolves.toBe('u1')
    expect(h.userUpdates).toEqual([
      { where: { id: 'u1' }, data: { isEmailVerified: true } },
    ])
    expect(h.tokens[0]!.usedAt).not.toBeNull()
  })

  it('resetea la contraseña y revoca todas las sesiones', async () => {
    await createSession('u1')
    await createSession('u1')
    const rawToken = await issueAuthToken('u1', 'PASSWORD_RESET', 15)

    await expect(resetPasswordWithToken(rawToken, 'salt:derived-hash')).resolves.toBe('u1')

    expect(h.userUpdates).toEqual([
      { where: { id: 'u1' }, data: { passwordHash: 'salt:derived-hash' } },
    ])
    expect(h.sessions.filter((row) => row.userId === 'u1')).toHaveLength(0)
  })
})

describe('AuthTokenService — correo', () => {
  it('construye el enlace usando APP_BASE_URL y el token en el cuerpo', async () => {
    const rawToken = generateOpaqueToken()

    await sendVerificationEmail('user@test.dev', rawToken)

    const message = vi.mocked(sendEmail).mock.calls[0]![0]
    expect(message.text).toContain(
      `https://app.son1kverse.test/verify-email?token=${encodeURIComponent(rawToken)}`,
    )
  })
})
