// ─── SON1KVERSE — Sesiones revocables y tokens de un solo uso ─────────────────
// Los JWT llevan un `jti` con el identificador opaco de sesión. En base de datos
// solo se guarda su SHA-256 (RefreshToken.token): si el registro desaparece
// (logout, reset de contraseña), el JWT deja de ser aceptado aunque no expire.
// Los tokens de email/reset también se guardan hasheados y se consumen una vez.

import { createHash, randomBytes } from 'node:crypto'
import type { AuthTokenType, Prisma } from '@son1k/db'
import { prisma } from '../storage/client.js'
import { config } from '../config/index.js'
import { ValidationError } from '../core/errors.js'
import { sendEmail } from './EmailService.js'

const DEFAULT_SESSION_MS = 7 * 24 * 60 * 60 * 1000

export function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex')
}

export function generateOpaqueToken(): string {
  return randomBytes(32).toString('base64url')
}

export function parseExpiresIn(value: string): number {
  const match = /^(\d+)\s*([smhd])$/.exec(value.trim())
  if (match === null) return DEFAULT_SESSION_MS
  const amount = Number(match[1])
  const unit = match[2]
  const factor = unit === 's'
    ? 1_000
    : unit === 'm'
      ? 60_000
      : unit === 'h'
        ? 3_600_000
        : 86_400_000
  return amount * factor
}

export function sessionExpiresAt(): Date {
  return new Date(Date.now() + parseExpiresIn(config.JWT_EXPIRES_IN))
}

// El identificador de sesión nunca se persiste en claro: solo su hash.
export function sessionTokenHash(sessionId: string): string {
  return hashToken(sessionId)
}

export async function createSession(userId: string): Promise<string> {
  const sessionId = generateOpaqueToken()
  await prisma.refreshToken.create({
    data: {
      token: sessionTokenHash(sessionId),
      userId,
      expiresAt: sessionExpiresAt(),
    },
  })
  return sessionId
}

export async function revokeSession(sessionId: string): Promise<void> {
  await prisma.refreshToken.deleteMany({ where: { token: sessionTokenHash(sessionId) } })
}

export async function isSessionActive(sessionId: string): Promise<boolean> {
  const session = await prisma.refreshToken.findUnique({
    where: { token: sessionTokenHash(sessionId) },
  })
  return session !== null && session.expiresAt.getTime() > Date.now()
}

function invalidTokenError(): ValidationError {
  return new ValidationError({ token: 'El enlace no es válido o ya expiró' })
}

// Reclama el token con una única operación condicional. Dos consumos
// concurrentes del mismo token se serializan en Postgres: solo el primero
// actualiza (count === 1); el resto ve count === 0 y falla.
async function claimAuthToken(
  tx: Prisma.TransactionClient,
  rawToken: string,
  type: AuthTokenType,
): Promise<string> {
  const now = new Date()
  const tokenHash = hashToken(rawToken)

  const record = await tx.authToken.findUnique({ where: { tokenHash } })
  if (
    record === null
    || record.type !== type
    || record.usedAt !== null
    || record.expiresAt.getTime() <= now.getTime()
  ) {
    throw invalidTokenError()
  }

  const claimed = await tx.authToken.updateMany({
    where: { tokenHash, type, usedAt: null, expiresAt: { gt: now } },
    data: { usedAt: now },
  })
  if (claimed.count === 0) throw invalidTokenError()

  return record.userId
}

export async function issueAuthToken(
  userId: string,
  type: AuthTokenType,
  ttlMinutes: number,
): Promise<string> {
  if (!Number.isFinite(ttlMinutes) || ttlMinutes <= 0) {
    throw new ValidationError({ ttlMinutes: 'El TTL debe ser un número positivo' })
  }

  const rawToken = generateOpaqueToken()
  const tokenHash = hashToken(rawToken)
  const lockKey = `${userId}:${type}`

  await prisma.$transaction(async (tx) => {
    // Lock por usuario+tipo: dos emisiones concurrentes no pueden dejar dos
    // tokens vigentes del mismo tipo. El lock se libera al cerrar la transacción.
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('auth_token_issue'), hashtext(${lockKey}))`

    const now = new Date()
    await tx.authToken.updateMany({
      where: { userId, type, usedAt: null },
      data: { usedAt: now },
    })
    await tx.authToken.create({
      data: {
        tokenHash,
        type,
        userId,
        expiresAt: new Date(now.getTime() + ttlMinutes * 60_000),
      },
    })
  })

  return rawToken
}

export async function consumeAuthToken(
  rawToken: string,
  type: AuthTokenType,
): Promise<string> {
  return prisma.$transaction((tx) => claimAuthToken(tx, rawToken, type))
}

// Verificación de correo: consumir token y marcar el correo como verificado
// deben ocurrir en la misma transacción. Si falla la actualización, el token
// no queda consumido.
export async function verifyEmailWithToken(rawToken: string): Promise<string> {
  return prisma.$transaction(async (tx) => {
    const userId = await claimAuthToken(tx, rawToken, 'EMAIL_VERIFICATION')
    await tx.user.update({
      where: { id: userId },
      data: { isEmailVerified: true },
    })
    return userId
  })
}

// Reset de contraseña: consumir token, guardar el nuevo hash y revocar todas
// las sesiones del usuario en una sola transacción. `passwordHash` ya debe
// venir derivado (scrypt) desde la capa de rutas.
export async function resetPasswordWithToken(
  rawToken: string,
  passwordHash: string,
): Promise<string> {
  if (passwordHash.trim() === '') {
    throw new ValidationError({ passwordHash: 'La contraseña derivada es obligatoria' })
  }

  return prisma.$transaction(async (tx) => {
    const userId = await claimAuthToken(tx, rawToken, 'PASSWORD_RESET')
    await tx.user.update({
      where: { id: userId },
      data: { passwordHash },
    })
    await tx.refreshToken.deleteMany({ where: { userId } })
    return userId
  })
}

function appLink(path: string, token: string): string {
  return `${config.APP_BASE_URL.replace(/\/+$/, '')}${path}?token=${encodeURIComponent(token)}`
}

export async function sendVerificationEmail(email: string, token: string): Promise<void> {
  const link = appLink('/verify-email', token)
  await sendEmail({
    to: email,
    subject: 'Verifica tu correo en SON1KVERSE',
    text: `Confirma tu correo para empezar a crear en SON1KVERSE:\n\n${link}\n\nEl enlace caduca en ${config.EMAIL_VERIFICATION_TTL_MINUTES} minutos y solo puede usarse una vez.`,
    html: `<p>Confirma tu correo para empezar a crear en SON1KVERSE:</p><p><a href="${link}">Verificar correo</a></p><p>El enlace caduca en ${config.EMAIL_VERIFICATION_TTL_MINUTES} minutos y solo puede usarse una vez.</p>`,
  })
}

export async function sendPasswordResetEmail(email: string, token: string): Promise<void> {
  const link = appLink('/reset-password', token)
  await sendEmail({
    to: email,
    subject: 'Restablece tu contraseña de SON1KVERSE',
    text: `Pediste restablecer tu contraseña:\n\n${link}\n\nEl enlace caduca en ${config.PASSWORD_RESET_TTL_MINUTES} minutos y solo puede usarse una vez. Si no fuiste tú, ignora este mensaje.`,
    html: `<p>Pediste restablecer tu contraseña:</p><p><a href="${link}">Elegir una nueva contraseña</a></p><p>El enlace caduca en ${config.PASSWORD_RESET_TTL_MINUTES} minutos y solo puede usarse una vez. Si no fuiste tú, ignora este mensaje.</p>`,
  })
}
