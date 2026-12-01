import { describe, expect, it } from 'vitest'
import { bigIntToSafeNumber, dateToIsoString } from '../../src/stem/stemSerialization.js'

describe('Serialización segura de stems', () => {
  it('convierte BigInt a number dentro del rango seguro', () => {
    expect(bigIntToSafeNumber(0n, 'sizeBytes')).toBe(0)
    expect(bigIntToSafeNumber(1024n, 'sizeBytes')).toBe(1024)
    expect(bigIntToSafeNumber(BigInt(Number.MAX_SAFE_INTEGER), 'sizeBytes')).toBe(
      Number.MAX_SAFE_INTEGER,
    )
  })

  it('rechaza BigInt negativo o fuera del rango seguro', () => {
    expect(() => bigIntToSafeNumber(-1n, 'sizeBytes')).toThrow(/negativo/)
    expect(() =>
      bigIntToSafeNumber(BigInt(Number.MAX_SAFE_INTEGER) + 1n, 'sizeBytes'),
    ).toThrow(/MAX_SAFE_INTEGER/)
  })

  it('serializa fechas válidas a ISO-8601 y null como null', () => {
    expect(dateToIsoString(new Date('2026-11-30T12:34:56.000Z'))).toBe(
      '2026-11-30T12:34:56.000Z',
    )
    expect(dateToIsoString(null)).toBeNull()
    expect(dateToIsoString(undefined)).toBeNull()
  })

  it('rechaza fechas inválidas en lugar de emitir NaN', () => {
    expect(() => dateToIsoString(new Date('invalid'))).toThrow(/Fecha inválida/)
  })
})
