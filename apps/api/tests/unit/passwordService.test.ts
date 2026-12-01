import { describe, expect, it } from 'vitest'
import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto'
import { promisify } from 'node:util'
import { hashPassword, verifyPassword } from '../../src/services/PasswordService.js'

const scryptAsync = promisify(scrypt) as (
  password: string,
  salt: string,
  keylen: number,
) => Promise<Buffer>

// Réplica literal del esquema anterior (auth.ts / create-admin.ts). Si alguien
// cambia parámetros en PasswordService, estas pruebas de compatibilidad fallan.
async function legacyHash(password: string): Promise<string> {
  const salt = randomBytes(16).toString('hex')
  const hash = (await scryptAsync(password, salt, 64)).toString('hex')
  return `${salt}:${hash}`
}

async function legacyVerify(password: string, stored: string): Promise<boolean> {
  const [salt, hash] = stored.split(':')
  if (!salt || !hash || hash.length !== 128) return false
  const candidate = await scryptAsync(password, salt, 64)
  const expected = Buffer.from(hash, 'hex')
  return candidate.length === expected.length && timingSafeEqual(candidate, expected)
}

describe('PasswordService', () => {
  it('verifica la contraseña correcta y rechaza la incorrecta', async () => {
    const stored = await hashPassword('Lo-imperfecto-es-sagrado-1')
    expect(await verifyPassword('Lo-imperfecto-es-sagrado-1', stored)).toBe(true)
    expect(await verifyPassword('otra-contraseña', stored)).toBe(false)
  })

  it('usa salt aleatorio: dos hashes de la misma contraseña difieren', async () => {
    const a = await hashPassword('misma-contraseña')
    const b = await hashPassword('misma-contraseña')
    expect(a).not.toBe(b)
  })

  it('mantiene el formato salt:hash en hex (32 + 128 caracteres)', async () => {
    const stored = await hashPassword('formato')
    expect(stored).toMatch(/^[0-9a-f]{32}:[0-9a-f]{128}$/)
  })

  it('verifica hashes generados por el esquema anterior', async () => {
    const legacy = await legacyHash('contraseña-del-admin')
    expect(await verifyPassword('contraseña-del-admin', legacy)).toBe(true)
    expect(await verifyPassword('incorrecta', legacy)).toBe(false)
  })

  it('sus hashes siguen siendo verificables con el esquema anterior', async () => {
    const stored = await hashPassword('ida-y-vuelta')
    expect(await legacyVerify('ida-y-vuelta', stored)).toBe(true)
  })

  it('rechaza valores almacenados con formato inválido', async () => {
    const invalid = ['', 'sin-separador', ':', 'salt:corto', `salt:${'z'.repeat(128)}`, 'a:b:c']
    for (const stored of invalid) {
      expect(await verifyPassword('cualquiera', stored)).toBe(false)
    }
  })
})
