// ─── SON1KVERSE — Serialización segura de tipos Prisma para vistas API ───────
// Prisma devuelve BigInt para bytes y Date para timestamps. JSON no serializa
// BigInt y las fechas deben ser ISO-8601 estables. Estas funciones fallan de
// forma explícita antes de perder precisión o emitir una fecha inválida.

export function bigIntToSafeNumber(value: bigint, field = 'valor'): number {
  if (value < 0n) throw new RangeError(`${field} no puede ser negativo`)
  if (value > BigInt(Number.MAX_SAFE_INTEGER)) {
    throw new RangeError(`${field} excede Number.MAX_SAFE_INTEGER y perdería precisión`)
  }
  return Number(value)
}

export function dateToIsoString(value: Date | null | undefined): string | null {
  if (value === null || value === undefined) return null
  if (Number.isNaN(value.getTime())) throw new RangeError('Fecha inválida')
  return value.toISOString()
}
