# SON1KVERS3 — Demucs Tiered Stems

## Fase 1: Auditoría técnica

### Objetivo
Auditar la arquitectura existente antes de implementar Demucs.

### Restricciones originales
- No modificar código.
- No instalar dependencias.
- No ejecutar migraciones.
- No realizar commits.
- No cambiar de rama.
- No modificar ACE-Step, HAM, repaint o cover.

### Áreas de inspección
1. Arquitectura del monorepo.
2. Music Lab y sus contratos.
3. API principal y QuotaService.
4. Prisma y migraciones.
5. Almacenamiento R2.
6. Frontend Music Lab.
7. Infraestructura Python, PyTorch y FFmpeg.

### Entregable
Informe técnico con archivos afectados, dependencias, riesgos, estrategia de cuotas, almacenamiento y plan de pruebas.

No implementar cambios hasta recibir autorización.

---

## Remediación de hallazgos críticos (2026-11-30)

### Contexto
- Rama: `feat/demucs-tiered-stems`
- HEAD esperado y verificado: `2fe3276f`
- No se hicieron commits, resets, rebases ni cambios de rama.
- No se aplicaron migraciones a bases de desarrollo o producción.
- La verificación de migraciones se hizo en bases PostgreSQL temporales y aisladas, eliminadas al terminar.
- No se implementaron componentes de Fase 2 (worker Demucs ejecutable, API `/stems`, cuota, R2, frontend Stem Lab).

### Hallazgos corregidos

#### 1. Deriva schema ↔ migración y FK de propiedad cross-user
**Problema:** `StemJob.sourceGenerationId` referenciaba `Generation(id)` sin incluir `userId`. La API podía validar propiedad en código, pero la base aceptaba un `StemJob` de un usuario apuntando a una `Generation` de otro.

**Corrección:**
- `packages/db/prisma/schema.prisma`
  - `Generation` declara `@@unique([id, userId])`.
  - `StemJob.sourceGeneration` usa relación compuesta:
    `fields: [sourceGenerationId, userId]`, `references: [id, userId]`.
- `packages/db/prisma/migrations/20261127200000_add_demucs_stem_jobs/migration.sql`
  - Crea `Generation_id_userId_key` como índice único.
  - Crea `StemJob_sourceGenerationId_userId_fkey` con FK compuesta.
  - Elimina la FK de una sola columna.

**Evidencia:**
- `prisma validate`: OK.
- `prisma migrate deploy` en base temporal: OK.
- `prisma migrate diff --from-url ... --to-schema-datamodel ... --exit-code`: `No difference detected`, exit 0.
- Inserción válida `StemJob(uA, gA)`: OK.
- Inserción cross-user `StemJob(uB, gA)`: rechazada por
  `StemJob_sourceGenerationId_userId_fkey` con detalle
  `Key (sourceGenerationId, userId)=(gA, uB) is not present in table "Generation"`.
- `apps/api/tests/unit/stemMigration.test.ts` verifica el índice, la FK compuesta y la ausencia de la FK antigua.

#### 2. Contratos de estado incompatibles entre API, worker y persistencia
**Problema:** el worker Python hablaba de `running/succeeded`, mientras la API/Prisma usaba `processing/persisting/completed`. Un `succeeded` del worker no equivale a `completed` persistido: todavía faltan subida y verificación de assets.

**Corrección:**
- `packages/shared-types/src/stems.ts`
  - Añade `StemWorkerStatusName`, `STEM_WORKER_STATUS_NAMES`, `isStemWorkerStatusName`.
  - Añade `UnknownStemWorkerStatusError` y `stemJobStatusFromWorkerStatus`.
  - Mapeo explícito: `queued→queued`, `running→processing`, `succeeded→persisting`, `failed→failed`, `cancelled→cancelled`.
  - Un estado desconocido lanza; no se persiste silenciosamente.
- `services/stem-lab/app/schemas.py`
  - `JobStatus` incluye `cancelled`.
  - `WORKER_JOB_STATUSES` declara el contrato del worker y debe coincidir con `STEM_WORKER_STATUS_NAMES`.
  - `SeparationResult` rechaza stems que el modelo no produce.
- Pruebas: `apps/api/tests/unit/stemStatuses.test.ts` y `services/stem-lab/tests/test_schemas.py`.

#### 3. Validación de fuentes de audio y stems solicitados
**Problema:** rutas/URLs de audio y `externalJobId` podían contener valores vacíos, con espacios, caracteres de control o traversal. En Python, una lista vacía de stems se interpretaba de forma ambigua.

**Corrección:**
- `apps/api/src/stem/StemSourceService.ts`
  - Recorta `audioUrl` y `externalJobId`; los valores en blanco se tratan como ausentes.
  - Rechaza caracteres de control.
  - Valida `r2://` contra bucket y clave segura, incluyendo segmentos `..`.
  - Acepta HTTP(S) válido y rutas locales/API heredadas sin traversal.
  - Mantiene la comprobación de propiedad y de `GenerationStatus.COMPLETED`.
- `services/stem-lab/app/schemas.py`
  - `stems` es `list[StemName] | None`.
  - Omitido/`None` significa todos los stems del modelo.
  - Lista explícita vacía se rechaza (`stems must not be empty`).
  - Duplicados y stems no producidos por el modelo se rechazan.
  - Checksum SHA-256 acepta hexadecimal en mayúsculas y minúsculas.
- Pruebas: `apps/api/tests/unit/stemSource.test.ts` y `services/stem-lab/tests/test_schemas.py`.

#### 4. Mapeo de enums y serialización de BigInt/fechas
**Problema:** Prisma usa enums en mayúsculas, BigInt y `Date`; los contratos públicos usan minúsculas, `number` y strings ISO. Faltaba una conversión única y fallos explícitos.

**Corrección:**
- `apps/api/src/stem/stemMappers.ts`
  - Mappers bidireccionales para `StemJobStatus`, `StemModel`, `StemName`, `StemFormat` y `StemQuotaKind`.
  - Valores desconocidos lanzan error.
  - Helpers para listas de stems.
- `apps/api/src/stem/stemSerialization.ts`
  - `bigIntToSafeNumber` rechaza negativos y valores mayores a `Number.MAX_SAFE_INTEGER`.
  - `dateToIsoString` rechaza fechas inválidas y devuelve `null` para ausentes.
- Pruebas: `apps/api/tests/unit/stemMappers.test.ts` y `apps/api/tests/unit/stemSerialization.test.ts`.

### Archivos modificados o añadidos en la remediación
- `packages/db/prisma/schema.prisma`
- `packages/db/prisma/migrations/20261127200000_add_demucs_stem_jobs/migration.sql`
- `packages/shared-types/src/stems.ts`
- `packages/shared-types/src/index.ts`
- `apps/api/src/stem/StemSourceService.ts`
- `apps/api/src/stem/stemMappers.ts`
- `apps/api/src/stem/stemSerialization.ts`
- `apps/api/tests/unit/stemCapabilities.test.ts`
- `apps/api/tests/unit/stemMappers.test.ts`
- `apps/api/tests/unit/stemMigration.test.ts`
- `apps/api/tests/unit/stemSerialization.test.ts`
- `apps/api/tests/unit/stemSource.test.ts`
- `apps/api/tests/unit/stemStatuses.test.ts`
- `services/stem-lab/app/schemas.py`
- `services/stem-lab/tests/test_schemas.py`
- `services/stem-lab/pyproject.toml`
- `docs/audits/DEMUCS_PHASE1_AUDIT.md`

### Pruebas y verificación ejecutadas

| Verificación | Resultado |
|---|---|
| `pnpm --filter @son1k/api test` | 20 archivos, 119 tests, OK |
| `services/stem-lab`: `pytest -q` | 14 tests, OK |
| `services/stem-lab`: `ruff check .` | OK |
| `pnpm typecheck` | OK |
| `pnpm --filter @son1k/api lint` | OK |
| `pnpm build` | OK (db, shared-types, shared-ui, api, web) |
| `pnpm --filter @son1k/db prisma:validate` | OK |
| `prisma migrate deploy` en DB temporal | OK |
| `prisma migrate diff` schema vs migraciones | Sin diferencias |
| FK compuesta cross-user | Inserción rechazada por PostgreSQL |

### Hallazgos pendientes / fuera de alcance de esta remediación
1. **Worker Demucs ejecutable:** `services/stem-lab` solo contiene contratos Pydantic; no hay app FastAPI, inferencia, FFmpeg ni Dockerfile GPU.
2. **Integración API:** no existe `StemJobService`, rutas `/stems`, encolado, polling ni máquina de estados persistida.
3. **Cuotas:** no hay servicio de reserva/consumo/devolución de cuota de stems.
4. **R2:** no hay subida, verificación ni borrado de assets de stems.
5. **Frontend:** no existe Stem Lab ni consumo de los contratos.
6. **CI:** no hay job de `services/stem-lab` ni comprobación de deriva schema/migraciones en CI.
7. **Dependencias Python:** `pytest` sigue en dependencias base de `pyproject.toml`; PyTorch/Demucs no están declarados en un extra o archivo GPU separado.
8. **Makefile:** no hay objetivo `stem-lab-test` ni `stem-lab-setup`.

### Riesgos residuales
- La FK compuesta impide cross-user a nivel de base, pero la API todavía debe seguir comprobando `GenerationStatus.COMPLETED` y propiedad antes de crear el job.
- El mapeo `succeeded → persisting` exige que la capa de persistencia marque `completed` solo después de verificar todos los `StemAsset`; esa capa aún no existe.
- Las bases temporales se eliminaron; no se validó contra datos reales de desarrollo/producción.
- Los contratos TypeScript y Python se probaron por separado; no hay test cruzado que consuma ambos lenguajes en un mismo proceso.

### Veredicto
- **Remediación en alcance (DB, estados, validaciones, serialización, pruebas): APROBADA.**
- **Fase 1 completa para producción: NO APROBADA TODAVÍA.** La base técnica queda corregida y verificada, pero el worker, la API, la cuota, R2, el frontend y la integración CI siguen fuera del alcance de esta remediación y deben completarse en Fase 2.
