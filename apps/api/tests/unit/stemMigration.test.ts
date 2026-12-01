import { readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../../../..')
const schema = readFileSync(resolve(repoRoot, 'packages/db/prisma/schema.prisma'), 'utf8')
const migration = readFileSync(
  resolve(
    repoRoot,
    'packages/db/prisma/migrations/20261127200000_add_demucs_stem_jobs/migration.sql',
  ),
  'utf8',
)

describe('Consistencia schema ↔ migración (Demucs Fase 1)', () => {
  it('el esquema declara la unicidad compuesta que necesita la FK', () => {
    expect(schema).toContain('@@unique([id, userId])')
  })

  it('StemJob usa una FK compuesta sourceGenerationId + userId', () => {
    expect(schema).toMatch(
      /sourceGeneration\s+Generation\s+@relation\(fields:\s*\[sourceGenerationId, userId\], references:\s*\[id, userId\]/,
    )
  })

  it('la migración crea el índice único de Generation(id, userId)', () => {
    expect(migration).toContain(
      'CREATE UNIQUE INDEX "Generation_id_userId_key" ON "Generation"("id", "userId");',
    )
  })

  it('la migración crea la FK compuesta y elimina la FK de una sola columna', () => {
    expect(migration).toMatch(
      /CONSTRAINT "StemJob_sourceGenerationId_userId_fkey" FOREIGN KEY \("sourceGenerationId", "userId"\) REFERENCES "Generation"\("id", "userId"\) ON DELETE CASCADE ON UPDATE CASCADE/,
    )
    expect(migration).not.toMatch(
      /FOREIGN KEY \("sourceGenerationId"\) REFERENCES "Generation"\("id"\)/,
    )
  })
})
