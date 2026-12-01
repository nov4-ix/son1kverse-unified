// ─── SON1KVERSE — Hash y verificación de contraseñas ──────────────────────────
// scrypt async + salt (node:crypto), formato `salt:hash` en hex. Idéntico al que
// usaban auth.ts y create-admin.ts: los hashes existentes siguen verificando.
// Nunca se compara en texto plano.

import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto'
import { promisify } from 'node:util'

const KEY_LEN = 64
const SALT_BYTES = 16

const scryptAsync = promisify(scrypt) as (
  password: string,
  salt: string,
  keylen: number,
) => Promise<Buffer>

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(SALT_BYTES).toString('hex')
  const hash = (await scryptAsync(password, salt, KEY_LEN)).toString('hex')
  return `${salt}:${hash}`
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [salt, hash] = stored.split(':')
  // Sin formato "salt:hash" no es una contraseña válida → nunca da match.
  if (!salt || !hash || hash.length !== KEY_LEN * 2) return false
  const candidate = await scryptAsync(password, salt, KEY_LEN)
  const expected = Buffer.from(hash, 'hex')
  return candidate.length === expected.length && timingSafeEqual(candidate, expected)
}
