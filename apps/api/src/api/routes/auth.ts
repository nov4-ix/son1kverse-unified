// ─── SON1KVERSE — Auth Routes ──────────────────────────────────────────────────
// Register/login que emiten el JWT necesario para todo /api/v1/*.
// Contraseñas: scrypt async + salt (node:crypto). Nunca se compara en texto plano.

import type { FastifyInstance } from 'fastify'
import {
  generationLimitForTier,
  storageLimitForTier,
  DEFAULT_SUBSCRIPTION_TIER,
} from '@son1k/shared-types'
import { LoginSchema, RegisterUserSchema, successResponse } from '../../core/contracts.js'
import { InvalidCredentialsError, UserAlreadyExistsError } from '../../core/errors.js'
import { ValidationError } from '../../core/errors.js'
import { prisma } from '../../storage/client.js'
import { config } from '../../config/index.js'
import { getAuthSessionId, getAuthUserId } from '../request-auth.js'
import { hashPassword, verifyPassword } from '../../services/PasswordService.js'
import { createSession, revokeSession } from '../../services/AuthTokenService.js'

// Rate limit estricto: frena fuerza bruta y creación masiva de cuentas.
const AUTH_RATE_LIMIT = {
  rateLimit: {
    max: 10,
    timeWindow: '1 minute',
  },
} as const

// Crea la sesión revocable y firma el JWT con su identificador (`jti`) y la misma
// expiración (`exp`) que la sesión guardada en base de datos.
async function issueSessionToken(
  app: FastifyInstance,
  user: { id: string; alias: string; email: string },
): Promise<string> {
  const { sessionId, expiresAt } = await createSession(user.id)
  return app.jwt.sign({
    sub: user.id,
    alias: user.alias,
    email: user.email,
    jti: sessionId,
    exp: Math.floor(expiresAt.getTime() / 1000),
  })
}

export async function authRoutes(app: FastifyInstance): Promise<void> {
  // POST /api/v1/auth/register — crea usuario y devuelve JWT
  app.post('/auth/register', { config: AUTH_RATE_LIMIT }, async (req, reply) => {
    const parsed = RegisterUserSchema.safeParse(req.body)
    if (!parsed.success) throw new ValidationError(parsed.error.flatten())

    const { email, alias, password } = parsed.data

    if (await prisma.user.findUnique({ where: { email } })) {
      throw new UserAlreadyExistsError('email', email)
    }
    if (await prisma.user.findUnique({ where: { alias } })) {
      throw new UserAlreadyExistsError('alias', alias)
    }

    const tier = DEFAULT_SUBSCRIPTION_TIER
    const user = await prisma.user.create({
      data: {
        email,
        alias,
        passwordHash: await hashPassword(password),
        subscriptionTier: tier,
        generationsLimit: generationLimitForTier(tier),
        storageLimit: BigInt(storageLimitForTier(tier)),
      },
    })

    const token = await issueSessionToken(app, user)

    return reply.status(201).send(successResponse({
      token,
      tokenType: 'Bearer',
      expiresIn: config.JWT_EXPIRES_IN,
      user: { id: user.id, email: user.email, alias: user.alias },
    }))
  })

  // POST /api/v1/auth/login — verifica credenciales y devuelve JWT
  app.post('/auth/login', { config: AUTH_RATE_LIMIT }, async (req, reply) => {
    const parsed = LoginSchema.safeParse(req.body)
    if (!parsed.success) throw new ValidationError(parsed.error.flatten())

    const user = await prisma.user.findUnique({ where: { email: parsed.data.email } })
    // Cuenta desactivada: mismo error que una contraseña incorrecta (sin enumeración).
    if (!user || !(await verifyPassword(parsed.data.password, user.passwordHash)) || !user.isActive) {
      throw new InvalidCredentialsError()
    }

    const token = await issueSessionToken(app, user)

    return reply.status(200).send(successResponse({
      token,
      tokenType: 'Bearer',
      expiresIn: config.JWT_EXPIRES_IN,
      user: { id: user.id, email: user.email, alias: user.alias },
    }))
  })

  // POST /api/v1/auth/logout — revoca la sesión del jti. Idempotente: revocar
  // una sesión que ya no existe (o repetir el logout) no es un error.
  app.post('/auth/logout', async (req, reply) => {
    await revokeSession(getAuthSessionId(req))
    return reply.status(200).send(successResponse({ loggedOut: true }))
  })

  app.get('/auth/me', async (req, reply) => {
    const userId = getAuthUserId(req)

    const user = await prisma.user.findUnique({
      where: { id: userId },
      include: { alvaeAccount: true },
    })
    if (user === null) {
      return reply.status(404).send({
        success: false,
        error: { code: 'NOT_FOUND', message: 'Usuario no encontrado' },
      })
    }

    return reply.status(200).send(successResponse({
      user: {
        id: user.id,
        email: user.email,
        alias: user.alias,
        generationsUsedThisMonth: user.generationsUsedThisMonth,
        generationsLimit: user.generationsLimit,
        storageUsedBytes: Number(user.storageUsedBytes),
        storageLimit: Number(user.storageLimit),
        subscriptionTier: user.subscriptionTier,
      },
      alvaeAccount: user.alvaeAccount === null
        ? null
        : {
            role: user.alvaeAccount.role,
            tier: user.alvaeAccount.tier,
            alvaeSymbol: user.alvaeAccount.alvaeSymbol,
            alvaeColor: user.alvaeAccount.alvaeColor,
            permissions: user.alvaeAccount.permissions,
            isBlindado: user.alvaeAccount.isBlindado,
          },
    }))
  })
}
