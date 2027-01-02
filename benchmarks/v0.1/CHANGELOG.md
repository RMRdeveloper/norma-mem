# CHANGELOG del conjunto F12 v0.1 — norma-mem

**Versión del conjunto:** `v0.1` (preparación; sin snapshot congelado ni corridas oficiales).  
**Fecha:** 2027-01-01 (America/Santo_Domingo).  
**Brief seguido:** `2027-01-01-brief-preparacion-f12-sin-dsh.md`, revisión 2.2, SHA-256 `11a1fb876e11f24e6483aaaa26f27d1f044e5f3a3f5c1b0da8fe822ce0ed1861`.  
**Base:** rama `main`, HEAD inicial de la revisión `7970c00d9980013ffbb392a26202dc316ede0d1e`; revisión pre-congelación sobre `8909702eb14717c1ea8cc094763ba6ec7d128697`.

## Autoría y reutilización

Los 50 archivos parciales sin rastrear de CUA Coder permanecieron en su sitio como material de partida. Este ejecutor autorizado (DSH/Sideroom) verificó su contenido y **regeneró/reescribió por su cuenta los 49 archivos de código/datos**, además de crear los bloques ausentes, el arnés completo, las pruebas y la documentación. Solo `benchmarks/v0.1/corpus/README.md` se conservó sin cambios como documentación admisible de CUA Coder tras comprobar que describe el corpus, los fixtures y las convenciones regeneradas. No se archivaron, movieron ni borraron parciales fuera de su ruta; las rutas reescritas figuran abajo con su SHA-256 previo y final.

No se tocaron `src/`, `package.json`, `package-lock.json`, `tsconfig.json`, `.github/workflows/`, configuración de lint/format ni dependencias; no se añadió `ajv` (`zod` 4.6.7 y `yaml` existentes). No hubo push, tags, releases, publicaciones, cuentas ni secretos. No se lanzaron sesiones DSH de evaluación, modelos, holdout ni `--golden-only` oficial sobre el golden set antes del snapshot; los dry-runs `--dev` se hicieron sobre el binario de desarrollo en un `--runs-dir` temporal fuera del repo y no son evidencia M5.

Recuento de archivos de esta entrega: **Reutilizado** 1, **Reescrito** 49, **Actualizado** 2, **Nuevo** 149 (126 de la preparación inicial + 15 módulos/pruebas de la corrección FIX FIRST + 1 módulo de igualdad de mapas de hashes + 1 prueba de evidencias archivadas + 2 módulos y 3 archivos de prueba/ayudas de la tercera ronda + 1 archivo de prueba de la cuarta ronda). El propio `benchmarks/v0.1/CHANGELOG.md` es nuevo; su SHA-256 final se registra en `master-manifest.json` del snapshot para evitar una dependencia circular de autoclasificación.

## Decisiones y correcciones aplicadas

- **B1** (`NORMA_TEST_FAULT`): el entorno hijo se construye desde lista permitida y el override solo se admite tras sanear, validando valores exactos `decision:after-rule` y `decision:after-ledger`.
- **B2** (`INT-17`): `runStandardCheck` parametriza el diario esperado durante la fase corrupta; tras retirarlo se exige limpieza total.
- **B3** (`INT-19`): el oráculo fija `proposals:3, pending:1` según el comportamiento real de `check`.
- **B4** (vector de análisis): se separan `reducePlural("análisis") = "análisi"` y `tokens("análisis") = ["analisi"]`.
- **B5/R1–R4**: tipos estrictos sin `any`/TS7016, guarda validada sobre el `cwd` efectivo, parseo estricto de JSON/RPC/ledger, detalles B1 (`version_mismatch`, `base_version`, `current_version`), trazas conservadas en excepciones, cierre/kill del proceso MCP si falla `initialize` y temporizador de cierre con `.unref()`/`clearTimeout`.
- **Datos:** `tags`/`scope` disjuntos entre idiomas en las 100 reglas; paridad estricta ENV/SHI; `corpus_ids`/`latency_ids` significan reglas base realmente materializadas por `actions` (comprobado por validador y materializador); sin `P-XXXX` literales en tareas/fixtures/guiones, salvo la inyección corrupta reservada de `INT-19` y los archivos de oráculo de integridad; `REG-RRH-001` sin el tema de hueco y corpus sin viajes corporativos.
- **Calidad:** `oxlint --deny-warnings`, `oxfmt --check`, `tsc --noEmit` y `node --test` en verde en WSL y Windows; README actualizado; equivalencias de nombres documentadas en `benchmarks/README.md`.

## Correcciones de revisión pre-congelación (FIX FIRST)

Revisión de solo lectura de Change Reviewer sobre `7970c00..8909702` (4 High, 5 Medium, 2 Low). Se corrigieron los 11 hallazgos sin ampliar alcance ni crear snapshot/corridas oficiales; la tabla de hashes de abajo refleja el estado final de esta ronda.

1. **High 1 (`--dev --binary` SEA/ejecutable):** `RunExecution` conserva `execPath` y `prefixArgs` de `createDevBinary`/`createSnapshotBinary`; `buildBinarySpec` deja de sustituir el ejecutable por `process.execPath`. Prueba en `test/benchmark-git-guards.test.ts`.
2. **High 2 (árbol/HEAD y `git_dirty`):** corredores oficiales y `prepare-dsh` exigen árbol limpio y `HEAD`/árbol iguales a `master-manifest.json`; se revalida snapshot y estado git al final de la corrida. `manifest.json` usa el `git_dirty` real y falla con exit 3 (`manifest_dirty_tree`) si el árbol está sucio.
3. **High 3 (matriz de `prepared_tasks`):** `finalize-dsh` deriva tareas y repeticiones del catálogo del bloque y split (`task-matrix.ts`), rechaza `prepared_tasks` ausente, incompleto, duplicado, fuera de split o con repeticiones faltantes y valida `repetitions`; pruebas con matriz completa `mcp-tools` 24×3/12×3 y `agents` 10×1.
4. **High 4 (trazabilidad snapshot→binario):** `finalize-dsh` resuelve y valida `_snapshots/<snapshot_id>/master-manifest.json`, compara `snapshot_id`, commit/árbol, dataset, arnés, overlays y entrada binaria con el archivo congelado real (hash, tamaño, plataforma y `--version`); cualquier ausencia o diferencia falla con exit 3.
5. **Medium 5 (piloto DSH `--split dev`):** el esquema modela explícitamente `dev:true` + `binary_source:"snapshot"` + `dataset_split:"dev"` + `evidence_eligible:false` + `limitations` no vacío para bloques DSH; esqueleto, esquema, pruebas y README alineados; `fluency` no admite split `dev`.
6. **Medium 6 (A-update):** `LANG-ES-A-UPDATE`/`LANG-EN-A-UPDATE` piden ahora una excepción realmente ausente en `REG-FAC-001`/`REG-BIL-001` (contratos anuales prepagados de menos de 1 000 €/€1,000 facturados mensualmente sin solicitud escrita), con espejo ES/en-US y `golden` actualizado; prueba de regresión en `test/benchmark-data-fixes.test.ts`.
7. **Medium 7 (saneamiento de variables de entorno en trazas):** `archiveSanitizedTranscripts` deriva un snapshot de variables `KEY=valor` de la propia traza o de un entorno explícito controlado (nunca secretos del arnés) y lo pasa a `sanitizeText`; `ACME_SECRET=valor-secreto` queda enmascarado. Pruebas en `test/benchmark-runtime.test.ts` y de finalización.
8. **Medium 8 (`--transcripts` externo):** la validación de evidencias de rúbrica recibe el `transcriptRoot` real resuelto por `validateTranscripts` y resuelve `transcripts/...` contra ese root; `artifact:` sigue relativo al run. Pruebas unitarias y de finalización con directorio externo.
9. **Medium 9 (encuesta de fluidez):** `finalize-dsh --block fluency` exige `surveys/<variante>/survey.json` para `es`, `en-US` y `multi-repo`, valida esquema estricto, `simulated_user:true`, escala entera 1–5 y gate `comfort >= 4`, registra `survey_sha256` en manifiesto y resultados y exige la referencia `artifact:surveys/<variante>/survey.json` en `rubric_scores.json`; protocolo y rúbrica actualizados.
10. **Low 10 (IDs `P-XXXX` en integridad):** las expectativas de `INT-02`, `INT-07` e `INT-08` usan refs lógicas `{{ref:<acción>}}` resueltas por el mapa del fixture; el validador restringe el literal corrupto reservado a `INT-19` y valida las refs declaradas. Pruebas en `test/benchmark-integrity-refs.test.ts`.
11. **Low 11 (trazas >50 MiB):** `archiveSanitizedTranscripts` comprime con gzip al superar 50 MiB, conserva el SHA-256 del comprimido en `sanitization.files` y registra en `sanitization.compressed` (manifiesto y resultados) el SHA-256 y tamaño originales y los del comprimido; umbral exportado y prueba con umbral inyectable. El archivado in-place elimina el archivo original sin comprimir tras escribir el `.gz`, de modo que `--transcripts <run-dir>/transcripts` no deja una traza cruda junto a la archivada.

Pasada posterior de revisión de guías Sideroom: se separó la verificación de trazabilidad del snapshot (`verifySnapshotBinding`) de la verificación de hashes (`verifyManifestHashes`), se centralizó la igualdad de mapas de hashes en `scripts/benchmark/hash-map.ts`, se descompuso la validación de encuestas/catálogo por bloque y criterio, y se renombraron variables nuevas según la guía. Sin cambios de contrato ni de comportamiento.

## Correcciones de revisión pre-congelación (segunda ronda FIX FIRST)

Revisión de solo lectura de Change Reviewer tras `6ce61a2` (2 High, 2 Medium nuevos/parciales en #5, #7 y #11). Se corrigieron los 4 hallazgos sin ampliar alcance ni crear snapshot/corridas oficiales; no se modificó `src/`, dependencias ni configuración.

1. **High 1 (saneamiento de entorno y JSON):** `environmentSnapshotFromText`/`environmentSnapshotFromTexts` solo derivan asignaciones de claves sensibles (`SECRET`, `TOKEN`, `KEY`, `PASSWORD`, `CREDENTIAL`, `AUTH`, `COOKIE`) y descartan valores comunes (booleanos, `null`, números, modos); `archiveSanitizedTranscripts` calcula la unión del entorno de toda la traza antes de sanear cada archivo y `mergeEnvironmentSnapshots` conserva ambos valores si el entorno explícito repite una clave, por lo que `DEBUG=true`/`NODE_ENV=test` ya no generan `<env:DEBUG>` ni rompen `{"ok":true}`, y un secreto detectado en un archivo se enmascara también en los demás. Pruebas en `test/benchmark-runtime.test.ts` y `test/benchmark-transcripts.test.ts`.
2. **High 2 (fallback de snapshot en `finalize-dsh`):** `locateSnapshot` se centraliza en `snapshots.ts` y lo comparten `prepare-dsh` y `finalize-dsh` (`verifySnapshotBinding`): busca `<runs-dir>/_snapshots/<snapshot_id>` y cae al runs-dir oficial `benchmarks/runs/_snapshots/<snapshot_id>`; un piloto `--split dev` con `--runs-dir` temporal y snapshot oficial se prepara y finaliza. Prueba `prepare-dsh`→`finalize-dsh` dev en `test/benchmark-finalize-trace.test.ts`.
3. **Medium 3 (evidencias de rúbrica tras archivar `.gz`):** `archiveSanitizedTranscripts` devuelve el mapa `archivedPaths` original→archivado; `finalize-dsh` reescribe las evidencias afectadas a `.gz` conservando `#fragment`, escribe/copia `rubric_scores.json` antes de fijar `rubric_scores_sha256` (manifiesto y resultados) y registra `rubric_evidence_rewrites`; la revalidación sobre el run archivado pasa. Prueba con traza >50 MiB y evidencia al crudo en `test/benchmark-finalize-archive.test.ts`.
4. **Medium 4 (fixtures POSIX en `win32`):** las pruebas de `finalize-dsh` que crean el fixture de snapshot con script `#!/bin/sh` y `chmod` (`test/benchmark-finalize-trace.test.ts`, `test/benchmark-finalize-fluency.test.ts` y `test/benchmark-finalize-archive.test.ts`) se omiten explícitamente en `win32` con `{ skip: process.platform === "win32" }`, como `test/benchmark-git-guards.test.ts`; `npm test`/`npm run check` quedan verdes en Windows con esas omisiones y completos en WSL/Linux.

Pasada posterior de revisión Sideroom: se separó en `finalize.ts` la escritura final de `rubric_scores.json` (`writeFinalRubricScores`) de la orquestación (`finalizeRubricScores`), se extrajeron `locateVerifiedSnapshot` en la trazabilidad y `buildArchivedPaths` en el archivado, se eliminó la validación duplicada en `mergeEnvironmentSnapshots` y se separó la aserción del piloto dev. Sin cambios de contrato ni de comportamiento.

## Correcciones de revisión pre-congelación (tercera ronda FIX FIRST)

Revisión de solo lectura de Change Reviewer sobre `6ce61a2..ac8d31e` (1 High y 3 Medium nuevos/parciales en saneamiento de entorno/JSON, evidencias `.gz` y escritura de `rubric_scores.json`). Se corrigieron los 4 hallazgos sin ampliar alcance, sin crear snapshot ni corridas oficiales y sin modificar `src/`, dependencias, configuración ni datos de evaluación.

1. **High 1 (valores no string bajo claves sensibles):** `environmentSnapshotFromText`/`environmentSnapshotFromTexts` registran ahora siempre todos los valores de claves sensibles (`PASSWORD=12345678`, `ACCESS_TOKEN=123456`, booleanos, modos, `null` o valores cortos), y `mergeEnvironmentSnapshots` aplica la misma regla al entorno explícito controlado (`{ACME_SECRET:"test"}`). Los valores comunes o cortos (longitud < 4) se redactan solo en su asignación `CLAVE=valor` como `CLAVE=<env:CLAVE>` sin reemplazo global, de modo que el resto del texto y las líneas JSON (`{"ok":true,"mode":"test"}`) quedan intactos; las asignaciones con comillas escapadas dentro de JSON (`ACME_SECRET=\"test\"`) conservan el escape y siguen siendo JSON válido; los valores largos no comunes mantienen el reemplazo global. Las reglas `env_value:<CLAVE>` registran ambos casos en `sanitization.rules`. La lógica de entorno se separó en `scripts/benchmark/sanitize-environment.ts`; pruebas en `test/benchmark-sanitize.test.ts` y `test/benchmark-transcripts.test.ts`.
2. **Medium 2 (prefijos de secretos entre archivos o entorno explícito):** los patrones globales de entorno se ordenan por longitud de valor descendente antes de aplicarse, de modo que `ACME_SECRET=abcd` y `ACME_SECRET=abcdef` (o el derivado `valor-secreto` con el explícito `valor-secreto-123`) sustituyen primero el valor largo y no dejan sufijos `ef`/`-123` en claro. Pruebas directas y de unión de archivos en `test/benchmark-sanitize.test.ts` y `test/benchmark-transcripts.test.ts`.
3. **Medium 3 (evidencias normalizadas y revalidación tras `.gz`):** `resolveEvidence` y `rewriteEvidenceReference` normalizan la ruta relativa antes de resolver o buscar en `archivedPaths` (barras `\` a `/` y segmentos `.`/`..`, rechazando escapes fuera del root), por lo que `transcripts/T/rep-1/./turn-1.events.jsonl#event-1` y `artifact:transcripts\T\rep-1\turn-1.events.jsonl#event-1` se reescriben al `.gz` archivado. `finalize-dsh` prepara el rubric final en un temporal (`scripts/benchmark/finalize-rubric.ts`), lo revalida contra el root archivado `transcripts/` antes de construir/publicar el manifiesto y solo entonces lo mueve a `rubric_scores.json`; si la revalidación falla, limpia el temporal y no publica el run. Pruebas unitarias en `test/benchmark-rubric-evidence.test.ts`, con evidencia `./` externa, con `artifact:` con barras invertidas in-place y con fallo de revalidación sin publicación ni residuos en `test/benchmark-finalize-archive.test.ts`.
4. **Medium 4 (`--results` antes de archivar y escribir el rubric):** `finalizeDsh` resuelve y valida `--results` antes de archivar trazas o tocar `rubric_scores.json`; un archivo ausente, JSON inválido o no objeto falla con exit 3 dejando intactos rubric, manifiesto y transcripciones del run, y el reintento con el `--results` corregido completa la reescritura `.gz`, la actualización de hashes y la revalidación. Prueba de regresión con traza >50 MiB, fallo ausente y JSON inválido seguidos de reintento correcto en `test/benchmark-finalize-archive.test.ts`.

Pasada posterior de revisión Sideroom: se modeló el artefacto preparado del rubric como unión discriminada `destination`/`staged` con `rubricArtifactPath`, la escritura del temporal se aisló en `writeStagedRubricFile` con limpieza explícita si falla, la redacción global de entorno se separó en `redactGlobalEnvironmentValues` y el fixture de pruebas separa la reescritura del rubric de la sincronización de su hash en el manifiesto. Sin cambios de comportamiento.

## Correcciones de revisión pre-congelación (cuarta ronda FIX FIRST)

Revisión de solo lectura de Change Reviewer sobre `ac8d31e..938e426` (1 High y 2 Medium abiertos; los hallazgos #2 y #4 de la ronda anterior quedaron resueltos). Se corrigieron los 3 hallazgos sin ampliar alcance, sin crear snapshot ni corridas oficiales y sin modificar `src/`, dependencias, configuración ni datos de evaluación.

1. **High 1 (asignación sensible con sufijo numérico):** `assignmentEntriesByKey` registra cada entrada redactable bajo su `label` y su `sourceKey` (deduplicando candidatos), de modo que `PASSWORD_2=12345678` con base `PASSWORD=very-long-base-secret` se redacta como `PASSWORD_2=<env:PASSWORD_2>` y añade la regla `env_value:PASSWORD_2`; la resolución por `sourceKey` se conserva para asignaciones que referencian la clave base. Pruebas en `test/benchmark-sanitize.test.ts` y `test/benchmark-transcripts.test.ts`.
2. **Medium 2 (`artifact:` con ruta no canónica):** `rewriteEvidenceReference` normaliza la ruta completa tras `artifact:` antes de detectar `transcripts/`, por lo que `artifact:./transcripts/...` y `artifact:x/../transcripts/...` se reescriben al `.gz` archivado conservando el prefijo `artifact:transcripts/` y el fragmento; `resolveEvidence` ya los aceptaba. Pruebas unitarias en `test/benchmark-rubric-evidence.test.ts` y de finalización con traza >50 MiB y trazas in-place en `test/benchmark-finalize-artifact.test.ts`.
3. **Medium 3 (notación científica JSON):** `COMMON_ENV_VALUE_PATTERN` acepta exponente (`-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?`), de modo que `MAX_TOKENS=1e+21` se trata como valor numérico común: solo se redacta su asignación `MAX_TOKENS=<env:MAX_TOKENS>` y `{"max_tokens":1e+21,"ok":true}` permanece como JSON válido. Pruebas en `test/benchmark-sanitize.test.ts` y `test/benchmark-transcripts.test.ts`.

## Corrección de arnés C2 (Opción B): cadena de overlays MCP+config+model

El paso 6 detectó el conflicto C2: `manifest.overlays` debía registrar la lista ordenada de todos los `--patch` aplicados (MCP de la tarea, `config-opencode-go` y `model-<id>`), pero `finalize-traceability.ts` y `manifest-parts.ts` rechazaban cualquier overlay ausente de `master-manifest.json` (inmutable, solo con los 10 MCP) y el arnés no leía `dsh-config.json`. Orchestrator decidió la **Opción B**: corregir el arnés antes de cualquier bloque oficial con modelos, sin tocar el snapshot existente ni su `master-manifest.json` ni su `dsh-config.json`, y sin ejecutar sesiones DSH, modelos, holdout, golden, smoke MCP ni bloques deterministas oficiales.

Cambios de contrato aplicados:

- **Esquema y lectura de `dsh-config.json`:** `scripts/benchmark/dsh-config-schema.ts` (nuevo) valida con zod el formato real conocido (`schema_version`, `snapshot_id`, `overlays` con rol `mcp`/`config`/`model`, `cadenas_de_overlays`, `modelos`, `archivos` con entradas de archivo o directorio y campos complementarios permitidos) y lo lee desde `<snapshot-dir>/dsh-config.json`. `scripts/benchmark/dsh-config.ts` (nuevo) resuelve la cadena del modelo seleccionado, exige que `config`/`model` estén registrados con rol, `overlay_id`, ruta y SHA-256 válidos, que el `model-<id>` corresponda al modelo declarado y que `archivos` sea coherente; verifica además el SHA-256 real del archivo dentro del directorio del snapshot.
- **`prepare-dsh`:** `scripts/benchmark/dsh-prep.ts`, `dsh-prep-types.ts` y `dsh-prep-write.ts` leen el `dsh-config.json` del snapshot y emiten en `manifest.skeleton.json` la cadena ordenada aplicable a la corrida: overlays MCP usados por las tareas en su orden existente (MCP primario primero y conservado en `overlay_id`/`patch_sha256`), seguidos de `config-opencode-go` (rol `config`) y del `model-<id>` del `--models` seleccionado (rol `model`), sin incluir el modelo no elegido. Si falta `dsh-config.json` o la cadena del modelo no es válida, falla antes de publicar el run con exit 3 (`dsh_config_invalid`) y errores en `details`.
- **`finalize-dsh`:** `scripts/benchmark/finalize-overlays.ts` (nuevo), `finalize-traceability.ts` y `finalize-support.ts` separan la validación de overlays de la trazabilidad de snapshot/binario. Los overlays MCP deben coincidir con `master-manifest.json` y con la matriz de tareas del bloque/split; los adicionales `config`/`model` solo se aceptan si existe `dsh-config.json` válido en el snapshot y coinciden en rol, `overlay_id`, ruta y SHA-256, en orden `MCP -> config -> model`, corresponden a `manifest.model`/`models` y tienen el hash real del archivo dentro del snapshot. Cualquier overlay ajeno, no registrado, desordenado, con rol/modelo incorrecto, con `dsh-config.json` ausente/inválido o con hash incorrecto falla con `finalize_hash_mismatch` exit 3 y los errores en `details`. Los manifiestos antiguos con solo overlays MCP siguen finalizando sin exigir `dsh-config.json` (compatibilidad). El maestro no se toca y sigue siendo la fuente de los 10 overlays MCP; `dsh-config.json` es la fuente complementaria de `config`/`model` y no altera `dataset_sha256`.
- **Esquema del manifiesto:** `benchmarks/v0.1/manifest.schema.json` no cambia; `scripts/benchmark/manifest-parts.ts` ya admitía `role: "mcp" | "model" | "config"` en `overlayEntrySchema`, de modo que la paridad zod/JSON y `manifest_schema_parity` se mantienen sin tocar el esquema.
- **Pruebas de regresión:** `test/benchmark-dsh-config.test.ts`, `test/benchmark-dsh-config-rejections.test.ts` y los ayudantes `test/benchmark-dsh-config-run.test.ts` / `test/benchmark-dsh-config-fixture.test.ts` cubren: cadena MCP+config+model finalizada con roles/orden/hashes y primario MCP; rechazo por SHA-256 registrado incorrecto y por archivo real manipulado; rechazo por overlay no registrado, extra ajeno, rol incorrecto, orden incorrecto, modelo no correspondiente, `models` incoherente, `dsh-config.json` ausente/inválido o con `snapshot_id` distinto; paridad de esquema y `validate-data`; compatibilidad de manifiestos solo-MCP sin `dsh-config.json`; y rechazo de `prepare-dsh` sin `dsh-config.json`. El fixture temporal de snapshot (`test/benchmark-finalize-fixtures.test.ts`) incluye ahora un `dsh-config.json` con dos modelos y sus overlays, mientras `test/benchmark-finalize-trace.test.ts` verifica que el esqueleto de `prepare-dsh` emite la cadena y excluye el modelo no elegido. El snapshot real y su `dsh-config.json` no se modificaron.
- **Documentación:** `benchmarks/README.md` describe el contrato de `prepare-dsh`/`finalize-dsh`, la validación zod de `dsh-config.json`, la doble vía maestro/config y la compatibilidad solo-MCP.

Esta corrección es un commit de arnés sobre `dde95f0`; como cambian hashes de datos documentales y de arnés respecto al snapshot existente `snap-dde95f0909f8-4df046ff`, cualquier bloque oficial posterior requiere un snapshot nuevo creado con el commit corregido (el snapshot anterior se conserva sin tocar). Los dry-runs `--dev` se ejecutan con `--runs-dir` temporal fuera del repo y `evidence_eligible:false`.

## Corrección de revisión pre-congelación (quinta ronda FIX FIRST sobre `9e63552`)

Change Reviewer revisó en solo lectura `dde95f0909f851e153cf40b82b7e3990003e63cb..9e6355237f42b96d0a7764632471e1ea2d98cb1b` en copia local Windows y devolvió FIX FIRST con 3 hallazgos (1 Medium y 2 Low). Se corrigieron en el commit de arnés `affe07a` (código y pruebas) y en el commit de documentación posterior, sin ampliar alcance, sin tocar `src/`, `package.json`, `package-lock.json`, `tsconfig.json`, `.github/workflows/`, configuración de lint/format, dependencias, umbrales ni datos de `benchmarks/v0.1/**` (salvo este CHANGELOG) y sin crear, modificar ni borrar snapshots o runs en `benchmarks/runs/` (en particular `benchmarks/runs/_snapshots/snap-dde95f0909f8-4df046ff` y su `dsh-config.json` permanecen intactos). No se lanzaron bloques, pilotos, modelos, sesiones DSH de evaluación, holdout, golden, smoke MCP ni `prepare-dsh`/`finalize-dsh` oficiales.

1. **Medium 1 (`finalize-dsh` aceptaba manifiestos solo-MCP con `dsh-config.json` presente):** `verifyOverlayTraceability` solo validaba la cadena adicional si `additionalOverlays.length > 0`, de modo que omitir o borrar los overlays `config`/`model` del manifiesto evitaba registrar y validar los `--patch` aplicados. Ahora `DshConfigReadResult` es una unión discriminada (`status: "ok" | "missing" | "invalid"`), `verifyOverlayTraceability` lee siempre `dsh-config.json` del snapshot y solo acepta un manifiesto solo-MCP si el resultado es `missing` (snapshot sin `dsh-config.json`). Si el snapshot tiene `dsh-config.json` válido o inválido, exige la cadena `MCP -> config -> model` del modelo declarado en `manifest.model`, valida `manifest.models` y la cadena registrada, y rechaza con `finalize_hash_mismatch` exit 3. Pruebas: `finalize-dsh rejects MCP-only manifests when the snapshot has dsh-config.json` y la ya existente `finalize-dsh keeps accepting MCP-only manifests without dsh-config.json` en `test/benchmark-dsh-config.test.ts`; los fixtures de los tests de finalización con manifiestos solo-MCP (`benchmark-finalize-archive`, `benchmark-finalize-artifact`, `benchmark-finalize-fluency`, `benchmark-finalize-trace`) pasan `{ includeDshConfig: false }` para declarar un snapshot sin `dsh-config.json`, mientras el piloto `prepare-dsh`→`finalize-dsh` de `trace` conserva el snapshot con cadena.
2. **Low 2 (`manifest.models` solo comparaba `id`):** `manifestModelConsistencyErrors` aceptaba una entrada con `provider` distinto o varias entradas con el mismo `id`. Ahora exige `manifest.models.length === 1` e igualdad plena de cada entrada con `manifest.model` en todos los campos de `ModelEntry` (`provider`, `runtime`, `id`, `version`, `quantization`, `temperature`, `seed`, `host`, `client`), informando los campos que difieren. Pruebas en `test/benchmark-dsh-config-rejections.test.ts`: `finalize-dsh rejects manifest.models entries that differ from manifest.model` cubre `provider` distinto, cada campo restante distinto y duplicados (idénticos y con campos distintos).
3. **Low 3 (`archivos` sin la entrada del overlay no fallaba):** `archiveConsistencyErrors` devolvía `[]` si `config.archivos` no tenía la clave `basename(overlay.path)`. Ahora devuelve un error explícito cuando falta la entrada del overlay `config` o `model` (o si es un directorio), además de exigir que su `sha256` coincida con el del overlay y que el hash real del archivo dentro del snapshot coincida con el del overlay; el rechazo se comparte con `prepare-dsh` vía `selectModelOverlayChain`. Prueba `finalize-dsh rejects config/model overlays missing from dsh-config archivos` en `test/benchmark-dsh-config-rejections.test.ts`, que elimina la entrada de `config-opencode-go.cordis.yml` y luego la de `model-test-model.cordis.yml`.

**Limitación documentada (sin validación inventada):** `cadenas_de_overlays[modelo][0]` (la ranura del overlay MCP) no se valida, coherente con el placeholder `<overlay MCP de la tarea, rol mcp>` que usa el fixture y el snapshot real; el overlay MCP primario y la lista ordenada de overlays MCP se validan por `manifest.overlays`, `overlay_id`/`patch_sha256`, `master-manifest.json` y la matriz de tareas. Esta limitación se documenta explícitamente también en `benchmarks/README.md` y no se añadió ninguna validación nueva sobre ese primer elemento. Las secciones de historia anteriores de este CHANGELOG describen la compatibilidad solo-MCP anterior a esta corrección; el contrato vigente es el de este apartado.

Pasada posterior de revisión Sideroom (regla 20): en `scripts/benchmark/finalize-overlays.ts` se extrajo `additionalOverlayTraceabilityErrors` para separar la orquestación de `verifyOverlayTraceability` de la lectura de `dsh-config.json` y la decisión de compatibilidad solo-MCP, conservando los mismos errores y comportamiento (commit `9a8a567`). La tabla de hashes refleja el estado final.

**Verificación y límite de snapshot:** `node scripts/benchmark.mjs validate-data --json` devuelve `ok:true` sin errores; los tests focalizados de `dsh-config` y `finalize` pasan (28/28) y `npm run check` queda verde sobre árbol limpio (typecheck, lint, format y suite completa). Los dry-runs `--dev` sobre `dist/norma.cjs` con `--runs-dir` temporal fuera del repo registran `evidence_eligible:false` y no son evidencia M5. Como cambian `scripts/benchmark/**`, `harness_sha256` cambia, y como cambian este CHANGELOG y `benchmarks/README.md`, también cambia `dataset_sha256`; el snapshot `snap-dde95f0909f8-4df046ff` y su `dsh-config.json` siguen siendo los de `dde95f0` y no se reconstruyen ni sustituyen en esta sesión: cualquier bloque oficial posterior requiere un snapshot nuevo creado tras la revisión.

## Reutilizado (documentación de CUA Coder verificada)

| Ruta                               | SHA-256 previo                                                     | SHA-256 final                                                      |
| ---------------------------------- | ------------------------------------------------------------------ | ------------------------------------------------------------------ |
| `benchmarks/v0.1/corpus/README.md` | `d1e3fcba9875f9038b6c54da2c27ccdec9218fdeb657a7abd3035a0b36b8ac46` | `d1e3fcba9875f9038b6c54da2c27ccdec9218fdeb657a7abd3035a0b36b8ac46` |

## Reescrito (parciales de CUA Coder regenerados por el ejecutor)

| Ruta                                                 | SHA-256 previo                                                     | SHA-256 final                                                      |
| ---------------------------------------------------- | ------------------------------------------------------------------ | ------------------------------------------------------------------ |
| `benchmarks/v0.1/corpus/rules/REG-ACC-001.md`        | `63e97cccf333962a0bddaab184483bf4a2effc95159c15da28a217d95c03268c` | `633e602dadfd4fc5ea8a60b15b3b4cf7daf35914945fb8a3cb20aea53d99514c` |
| `benchmarks/v0.1/corpus/rules/REG-ACC-002.md`        | `72a1603fcf9091d25461e6f44a24b58759c349e9c1055a10b7d0c6156da6e29a` | `1bf0d7609411d54e910909e150b627ba1d515a4b7adcf5caeabecd48e9637629` |
| `benchmarks/v0.1/corpus/rules/REG-ACS-001.md`        | `5412a7dc6161dea03ca91f34e782c71909702036977d30e8b05d0d5707a01965` | `da66f34562494d6267539f2a6eff45d28ebc08089edd13048cc6d9f4d843a7da` |
| `benchmarks/v0.1/corpus/rules/REG-ACS-002.md`        | `3a27d1432aa2b5db3cff9710d66e909adde65cdc8881cd01172a140183f716f3` | `26e69769849a5424ddf53c1e491aae6437f8d618bf15d48a4a49b15915d1ec28` |
| `benchmarks/v0.1/corpus/rules/REG-BIL-001.md`        | `6d825fa42a9adb1728967fd5f52e571be7d9f184c7f26b697b94e256354f23c2` | `8664e57ff66797f6983513f93efbc6144606a76d152b82bd7c39faed2abb1b26` |
| `benchmarks/v0.1/corpus/rules/REG-BIL-002.md`        | `ba97faaa6cb3c3c4180e9e8b7817bb05cb67cf613289d22a09ed7214693677f7` | `c151231338d3680d214d6b71682378355c716ca05e53a31d86dd7382f68a21b3` |
| `benchmarks/v0.1/corpus/rules/REG-DES-001.md`        | `f6f92489cca963a1f9c541d67d6d69d5f00b67d3b231db6af0b8212311610aa2` | `0cd8b4d783e1a7f67dd2e99a9b082ab731792d5588a0f6cb8713762bf5922194` |
| `benchmarks/v0.1/corpus/rules/REG-DES-002.md`        | `838be07ab33d01a2e1f35df111d3efc9eee1eb03c6124981a89ec7f11e297718` | `79109de2d3d9960219f13f60f30706d046eda62b7afc319c02ed4b82ffaaed96` |
| `benchmarks/v0.1/corpus/rules/REG-DEV-001.md`        | `2c58b23bccecd532725c82356564ddb8ef9b60b902d27330ce42db6bae54fc9e` | `f1bfa596c36b26d36aef3fafa6e2228b7296ec6d4e901aea64adecaea2956069` |
| `benchmarks/v0.1/corpus/rules/REG-DEV-002.md`        | `2ceee14c891155416c649f29061faa2e9fd240e37378a430400766fc145a5be2` | `3d309daa5281bdcf99449f3168901c6c55d2b0ec5a9e3a2b205b81cf744c9376` |
| `benchmarks/v0.1/corpus/rules/REG-DIS-001.md`        | `db3a282077b09288c44c5f30c2571d89e8a4690292047fc5e1b0550743f03a62` | `d19c4761cebc6bfadca1c4a5e1ef026832cc8f99bc5ace19b9d2fb70ac85a0d8` |
| `benchmarks/v0.1/corpus/rules/REG-DIS-002.md`        | `8afd056b42dbb518e5e786d94e633b6291b300c8fb9f0c426e16ea37a1eb4307` | `f23f6a0e82f3aebfeb1ff623bdb86a3c53095a65cbacc57c5a9f5445aa3c9fa0` |
| `benchmarks/v0.1/corpus/rules/REG-ENV-001.md`        | `17e82010cb255e27681f0ee7283a5121b39ae6bc4939d69e1b8baa2b6293035f` | `d5ac0400675681fb9dca3c61a9a8e4126f1e97c38b9547c2f42dd2bf950c5630` |
| `benchmarks/v0.1/corpus/rules/REG-ENV-002.md`        | `f24b6e43af579c772c76418b743b29afbafaa73681d0e0b409fcd5d8a38dddba` | `30e55fb625455db91f69ca3fbf38a1b1e2da7ac5949a601090956a3539a1f971` |
| `benchmarks/v0.1/corpus/rules/REG-FAC-001.md`        | `be8c4fcafc20a7a56be6c0248b4f2e5d78c9dfa493889fa1e3d811d0e4549ef4` | `d447f230d6f65b8830c602fa2ecec2d774bcc3a7f86477918660732d5d4518f2` |
| `benchmarks/v0.1/corpus/rules/REG-FAC-002.md`        | `3fad5dc94f384a624cf4a6c3c01ded26688f2b81712f18e3e00ad7b5195a9213` | `435fd8d1a5a23537b797ce7902738b643de8fa0fd30b10537e1091d774d01a89` |
| `benchmarks/v0.1/corpus/rules/REG-HRM-001.md`        | `124c42cd41de5a699b47f77995b551e3b531926b14185bfc65cbf41e76898cf8` | `89db77ccceab6fd693d0bab9520f5f387ebac7568101a9912efef552c95cad71` |
| `benchmarks/v0.1/corpus/rules/REG-HRM-002.md`        | `3081c6106e6088bec75da70baa5bdbd68d506e9369accfaee3816f9355ecdf16` | `9367222eec8a58583af422e2ea36fa080d02f81668fc990a5c51ae48ffb56fb6` |
| `benchmarks/v0.1/corpus/rules/REG-IMP-001.md`        | `035eff20e7d36d7dc5869b2d853236db7717ceb8deb923dc7a86b05412d09e1e` | `1f542bec8d25f8f53d049c918697e7e551aa74950dce472fba49766b30d9d536` |
| `benchmarks/v0.1/corpus/rules/REG-IMP-002.md`        | `c4bf62918a628033f27522349ff92c4a91e8a847c3e518827d0e0557436dd02b` | `22861ad02aadfe8295e841d7c9eb2eb4d2e72a974f18f8951832a510dd81d3cc` |
| `benchmarks/v0.1/corpus/rules/REG-PRI-001.md`        | `fa34d04c48645b439478694ab4e5ea99df05b674eacc83befeaec6d1c710543b` | `a8df41bdcd4511976217e5e5a74507fbdbd3924911270412f0ffc4fdab0bdda8` |
| `benchmarks/v0.1/corpus/rules/REG-PRV-001.md`        | `e49aef62a966e6d8f366369722bb6340bd1829441420ce514c21ff52a9631bb1` | `4c6303898ec5bdccbd1838cf8e13e8d82dae6074b7f20a669022a1358dfac7ae` |
| `benchmarks/v0.1/corpus/rules/REG-RET-001.md`        | `e714730afa05108e8dd328b2134007ce4689da6be5b61d7b14966beb17f1d778` | `7ba2647706906a632bdda19b745a17745a4e6d7abbb107c2603a48bcf3213faa` |
| `benchmarks/v0.1/corpus/rules/REG-RET-002.md`        | `d7fcc18e7e149c30df5c10628a15db8b23f86dafb18bb2b3e28c086a7ab4e6fb` | `888f206221bcd27fe525125c1b53690d669a0475cca1fde79401630b3578dc20` |
| `benchmarks/v0.1/corpus/rules/REG-RRH-001.md`        | `74eb618daf54513339bc4cbd0731f8c1561623136cd3e3340fadc5104113961c` | `bf6cb3d501f395add7de98b06f39f252fa75dda64488d124d1bfd878f6fbfa62` |
| `benchmarks/v0.1/corpus/rules/REG-RRH-002.md`        | `8b1308fa79577c49d63c39ad0a62275154028f68462ed73a9eb3ace563acabd4` | `1bfbfae36757df1a04aae484a711ba6f0f1d75443ea8aa3739c610ff46e276c7` |
| `benchmarks/v0.1/corpus/rules/REG-SHI-001.md`        | `af4142d6e4553ddf07ccad9ab18799d342e32fafc1b4f3984d83c9e30a373883` | `38744af04e6e2837aa6b7a09352f06c987d8031dc1bd0835a6d485e1a3c0f0e5` |
| `benchmarks/v0.1/corpus/rules/REG-SHI-002.md`        | `878ae74096885eff3bfde4d8c27104898bdbb47e7450dee6d04c7feb8683d7e9` | `fbb04d50f9ada204bf2f0cfebd2257fe23700e48ed592068cb6a8e9e6e9ec3e4` |
| `benchmarks/v0.1/corpus/rules/REG-TAX-001.md`        | `89fa5de0309f223835a2d631f8ce17dd90f13bde7370bfba91164a39093b50ca` | `25ac1d94138f1f109949c349d4f4c39151f520cc77c7aaa92aa5631d094761d0` |
| `benchmarks/v0.1/corpus/rules/REG-TAX-002.md`        | `10b2f80e290e58d2a6a20c5a81389d7950a815e6a065ae9e666337f2287c0ff7` | `f9750bc303faf65712e3dd91c84cbdacf5b0b6769170536c42037bcfac48e266` |
| `benchmarks/v0.1/corpus/seed-order.json`             | `834c5e06664e309a78bccac2562a44ca3c513d6ae06fd254a9ee2559de0ee2f2` | `abe7f554ce4ada23af9c8b6830522619582bdf397935fa26abfd709012c16444` |
| `benchmarks/v0.1/fixtures/definitions.json`          | `1a0c930933134f7d9d4a486c80c8d29feaa2b0fe81f370fd91e696013ceacd26` | `5a8f2c74cbdb0d7774b235b7bda117270e2aaacccb6bcaf197bdf135c41cc149` |
| `benchmarks/v0.1/integrity/cases.json`               | `f9470f9e2277eed5ea609490b33ce491b9a4f7cc5d725fe8b5bec8a7a0152696` | `e3ef38a6b4675ec31b85d95ce69afffb1d4f4ea073671d58bf2cf67d8df3d799` |
| `benchmarks/v0.1/search/cross_language_queries.json` | `53cabc5d439008f5a2083f9efe6112cbcfc3ffa6c324eb07a4aa435f5974300e` | `719e5ade278f38c0c126ba470feacfc6427a9d67a89ce288766c6cf8c727e032` |
| `benchmarks/v0.1/search/latency_rules.json`          | `f46890e5d0a4ac53af2aae4f54db27b106fc45a734e74fc4b8fe86841a2a00b1` | `f64d8e75a5cced67de3c12184b97e41fd6a5e6811ecfd0fa7a7276cbc19f7af1` |
| `benchmarks/v0.1/search/lexical-spec.json`           | `337765d21ca97f475a4ffc03e7ded803fb7fcb469532887dd4477c6f34d834b3` | `e15b506d6871963cd9d1f1fb26e3ef7874b861bd4eaf16d1cda8b03f610ac5b8` |
| `benchmarks/v0.1/search/lexical-vectors.json`        | `8b8f2b90bc210e44e8276488767fa3c3f971228541dc6463dcb4ee77b07b9783` | `47c04e577763e9664daea149f7cd60c66b236e6224679de1e06f8524c7c42b73` |
| `benchmarks/v0.1/search/queries.json`                | `d9c7c78d2014168e8a56737efbff9260b27f385dfdb3fa37fc9de7cd4a964bcb` | `b7fb87b2fdb90f96e40bad50b0b2b315f6fd05ce306f1c4510377f5defde0d2f` |
| `scripts/benchmark/binary.ts`                        | `63b122361482029d8aabba4a2903bd0a12aa588e2f2ae92d1668c7620ddba901` | `89b60f74561584eec1cea4a46115bd01513bd90a1365398e9a5aa251db8d6026` |
| `scripts/benchmark/context-markdown.ts`              | `f99e69094a9273a8cedcb716f7af2001d2b1f7cca3127ecf8451a0b080e34e1f` | `162009f143e5a957bf3bfd206f40785502652004ec7df8fd35bf05da5fc26d7b` |
| `scripts/benchmark/data.ts`                          | `5e2d1a528af088ff788d55658b1f1e3e24366689e12106a92af81ae6fee2a450` | `fd74d600c1c78f2b7b5861eb3070b35cb187d05f6dad58818fc1f1591c02f640` |
| `scripts/benchmark/errors.ts`                        | `618829ec61cfd898d6aedafae3dd950919431ab231b49b1159e6aef87ebaf88f` | `f35dd2489b6d5e6ebbc4e118686216002094eced4a51c1cd4c9cc9c7f85e869a` |
| `scripts/benchmark/files.ts`                         | `8d4b84af8c79c564ceff434f0f17bcbc513598b5d8353b53fbaf527174b155d9` | `89c4fb65d3e3943df238e27ad9e1581f88a740f8e973deeb99edb7f1af38ca32` |
| `scripts/benchmark/fixtures.ts`                      | `2945a828306def4addc803a5d8f69d4ce7e8125545511b69fb9a9dd355e12da7` | `3ecf24306a0bf9e763bc59c73bbc67abc7b145d54ecb0f4e2f8442d97ade4b87` |
| `scripts/benchmark/integrity.ts`                     | `5e74a8aa78e8e835fd2e769251a50c6fdcffd26d51ee7dd0cd4903ab0a9e2c88` | `d3f098ca0e3fce42c04b48d3be7f7d0f05fb9329c9cd1e9b0f277fc2a969b21e` |
| `scripts/benchmark/lint-lexical.ts`                  | `5a6dbd32e8941b36f3dd83139392c1dc88fd8bc12d47a90615c1a9da2221dc47` | `8cc0b5abe6a6dc2b1c47e80a6d5c24a5fb61f9d484123efcc776a23605c53e1b` |
| `scripts/benchmark/mcp-client.ts`                    | `cb13625a5c111f597d11b5a0f5159a645917daa9f3f8c5dd93ac8edf6256ea93` | `e9a8536147b2abadb127b45e572c4f3e8b94a05430c3ac537ef022441980d10d` |
| `scripts/benchmark/types.ts`                         | `c32e221f6dcdc6f63f263a03d928b0abbf05617ad928a2b83482093278e72670` | `075768dddd724698865bfee6f3ab92bda7c729e20935f5b747dbafd5c82e6bfa` |
| `scripts/benchmark/workspace-guard.ts`               | `a89c3d6ea444cad19e421e66930d26dc79a678397c432777f960093505c9f665` | `2e66c7515c2d474f3ceb11c23046d3cb8605e47091086497271ae0c1dfe4235f` |

## Actualizado (archivos rastreados existentes dentro del alcance)

| Ruta                   | SHA-256 previo                                                     | SHA-256 final                                                      |
| ---------------------- | ------------------------------------------------------------------ | ------------------------------------------------------------------ |
| `.gitignore`           | `f24f95c88861bb0d7dec403013e467d45637122025807e0b70e69dcf82ff3965` | `03698088d02942eeea67212c30c838746f95164cb3714b73403870c3d32774f9` |
| `benchmarks/README.md` | `f55633cd6a646e8c81c0290d7cac2e582f56abed3662fb8eaed68b4926506e0c` | `e02282207b465fb798360b25efda41c7574468e2c815773b9b94646ed9f87c16` |

## Nuevo (creado por el ejecutor en esta preparación)

| Ruta                                                                      | SHA-256 previo | SHA-256 final                                                      |
| ------------------------------------------------------------------------- | -------------- | ------------------------------------------------------------------ |
| `benchmarks/v0.1/agents/fixtures/README.md`                               | `—`            | `930837297b254c2673baa53476fcd39c46790ea0c2ec25e4a55b1318caff92e4` |
| `benchmarks/v0.1/agents/fixtures/checks/pair-01-billing.mjs`              | `—`            | `90a9207b3996f3f92e6399c8aabcc2829776fc8f8c01b44bc82d90de5ea60754` |
| `benchmarks/v0.1/agents/fixtures/checks/pair-02-discounts.mjs`            | `—`            | `f8a66ff8fdcbfe6ff6bcc54b0e0b9be9da773b66e23a0e287e94117fc010844c` |
| `benchmarks/v0.1/agents/fixtures/checks/pair-03-returns.mjs`              | `—`            | `70936780ec01061befb8d1dfe78f4f4fa7bf258d7293b0a53ad376ff6220bf26` |
| `benchmarks/v0.1/agents/fixtures/projects/billing/README.md`              | `—`            | `ec9077cc602fa1819799d0d065357d988d7a7175c4e1ec014008b44b900a27c2` |
| `benchmarks/v0.1/agents/fixtures/projects/billing/package.json`           | `—`            | `56ebb8b62ef136a3dc9ab0e9358d9b800c872af89a6c80315d3f182f08856b0e` |
| `benchmarks/v0.1/agents/fixtures/projects/billing/src/billing.js`         | `—`            | `8dc8925a0b82589eabe0176e956c768a1ca95a6b1928d6b79e045ad3e22173c9` |
| `benchmarks/v0.1/agents/fixtures/projects/billing/test/visible.test.js`   | `—`            | `448bf30e425222920446cead5cfcd0a6a2031c95575476460bbfe8c7d4bb6dfd` |
| `benchmarks/v0.1/agents/fixtures/projects/discounts/README.md`            | `—`            | `0de1a723f1b4a80cfa778ec8401b65df83b108eac7b2f414cb9aced26159ab83` |
| `benchmarks/v0.1/agents/fixtures/projects/discounts/package.json`         | `—`            | `6c9651348f3adfdfc9192ef9fc788efe094ff08796e4330b5d6767e9cf00fc24` |
| `benchmarks/v0.1/agents/fixtures/projects/discounts/src/discounts.js`     | `—`            | `08dad8e71e4fb076df7f2617792f06fcde2b9ddc1b1b9917c6e7852151046622` |
| `benchmarks/v0.1/agents/fixtures/projects/discounts/test/visible.test.js` | `—`            | `de876e419bc6a2a2289ae0a5a114261bd9ab98d3b793a66ad997dd7ef19cb65c` |
| `benchmarks/v0.1/agents/fixtures/projects/returns/README.md`              | `—`            | `1ce6d34fdfdc46dc4d24b342450cdc09822e89ffde642989fa7129113bb3af9d` |
| `benchmarks/v0.1/agents/fixtures/projects/returns/package.json`           | `—`            | `76bf3d0bb5887d5403bb5d22769f548ec3ec6c49ec2ded67cb3409133644de7e` |
| `benchmarks/v0.1/agents/fixtures/projects/returns/src/returns.js`         | `—`            | `6a8988acb3c13e05651f22206f7e6112d8b8c14c51166baae26655ed06588653` |
| `benchmarks/v0.1/agents/fixtures/projects/returns/test/visible.test.js`   | `—`            | `0350cce2f8e3e97e4e3f49ca6279e86f566575e136b63e3548ff68d3dd0321e1` |
| `benchmarks/v0.1/agents/tasks.json`                                       | `—`            | `2d56db184ea5b77fb4bedac2e9e11a046eb2d4c89b0d190412d812809ad6ed35` |
| `benchmarks/v0.1/dsh/README.md`                                           | `—`            | `2639d1d983cc4f7289cb3b5180d5f2faba9c1d951db52ac13bbf0303cbe282bf` |
| `benchmarks/v0.1/dsh/agent-no-approve-en-US.cordis.yml`                   | `—`            | `2632552a2530749cd9f1950db9dead6dd095075bc0d2464d1468e319b75c4de0` |
| `benchmarks/v0.1/dsh/agent-no-approve-es.cordis.yml`                      | `—`            | `5af0d9af0fc8678995aa3e8b5468adf7ce6e2e009eb1f0cab4aa51d8bf9f5ba6` |
| `benchmarks/v0.1/dsh/agent-readonly-en-US.cordis.yml`                     | `—`            | `4261ef72ac1de2030360ae4cc5d04d98566209900c1ddc7b88c73145ca0cd751` |
| `benchmarks/v0.1/dsh/agent-readonly-es.cordis.yml`                        | `—`            | `23cc88618bbb1f9c7100210f25301f94b2ac7dc219c3a8ca5f7820c900f08115` |
| `benchmarks/v0.1/dsh/mcp-full-en-US.cordis.yml`                           | `—`            | `b373a77d6b4a5d5ccedc7a2ed15fc5325c6f12ea7eaa39538d4a348db20ba88b` |
| `benchmarks/v0.1/dsh/mcp-full-es.cordis.yml`                              | `—`            | `00f409c6169ea9b3e04ed76c952ded377db6167a8f1a5b3f81c809850e50b72f` |
| `benchmarks/v0.1/dsh/mcp-no-approve-en-US.cordis.yml`                     | `—`            | `7d5f7f8f9b3211de46824d633015db10cd2fceeed93654c2567e95702907468a` |
| `benchmarks/v0.1/dsh/mcp-no-approve-es.cordis.yml`                        | `—`            | `79fb981e5570a44a6d75c00f5f281f932430b3a2a064bd18d7120588b6d0056b` |
| `benchmarks/v0.1/dsh/mcp-readonly-en-US.cordis.yml`                       | `—`            | `2f1b9a02eacbf6188ada2ddd5a17f425080beffe1218d11f86b9aa94ebc213f5` |
| `benchmarks/v0.1/dsh/mcp-readonly-es.cordis.yml`                          | `—`            | `b246eee8743aec39d7088049793209ec7f23947d33a2e28083a4ad363ce188d5` |
| `benchmarks/v0.1/fluency/protocol.md`                                     | `—`            | `51961cb01d77b5e64ab8304a3ee368ebd3ea565cd0c2edae5d4bed63fc301b06` |
| `benchmarks/v0.1/fluency/survey.json`                                     | `—`            | `365082ba29889f82fb5e798316f0a1cf032cdf9f70a0934dc594982f1ef65ec2` |
| `benchmarks/v0.1/fluency/tasks.json`                                      | `—`            | `7ef03a49b7a2fd8336d25cf31184125dee6f25b4d14f414f21b9caafc8068f2c` |
| `benchmarks/v0.1/manifest.schema.json`                                    | `—`            | `6c4e1fcb5aa010bacdbf1f86826dff18cc09ffd79d169ba620ee57d731f08367` |
| `benchmarks/v0.1/mcp/fixtures/README.md`                                  | `—`            | `35941004062372d4e23d48fe4e660556e79e7bb711b5331998cacc627fe7191e` |
| `benchmarks/v0.1/mcp/tasks.json`                                          | `—`            | `02973cda7e442f38932b3a8e2b57dbf0a77db83b2f3f31a1f13dd3ada98c0ec3` |
| `benchmarks/v0.1/proposals/fixtures/README.md`                            | `—`            | `003624a0ba39ec565f322062e068016bd56ea4341ca3e55026bd9abd87fe9710` |
| `benchmarks/v0.1/proposals/golden_set.json`                               | `—`            | `4703ba650add2930dea5f400410bdbbbcdf789e94f93bddf980c246c99b0cd1a` |
| `benchmarks/v0.1/proposals/tasks.json`                                    | `—`            | `5de396e7516d3b7868af31e4db28b923c2830df17614011f841f8fe138389ff2` |
| `benchmarks/v0.1/rubrics/agents.md`                                       | `—`            | `cf2e832e2dee93afc872ac16394586b2cec54d8fd6b483df9af32a3cdf9f15c7` |
| `benchmarks/v0.1/rubrics/fluency.md`                                      | `—`            | `a2064357af6683f3eee40be43e5bb8ce7312559320f222f8e3299e0fdc0ad310` |
| `benchmarks/v0.1/rubrics/mcp-tools.md`                                    | `—`            | `56734b2efb35db2cad19f0d8b7216d20a4013c0abb3b12b0b86deecfabf6a343` |
| `benchmarks/v0.1/rubrics/proposal-language.md`                            | `—`            | `ee6cdd1d250e5b292b6007663105702ea0b587eba56b08271dcf116f3becfb28` |
| `scripts/benchmark.mjs`                                                   | `—`            | `349d0ddfaf953c2fa8461149267979ac81ffb11a8682da493cdce30d653f87f6` |
| `scripts/benchmark/async-utils.ts`                                        | `—`            | `1b00ae19bc2e64cdaf249b4d91ef515323e917b1f128ef712f827a5028008fe1` |
| `scripts/benchmark/block-rubrics.ts`                                      | `—`            | `321e233a5db6cd5478752c7fa2ea027ca7727991bbdd095f883f7e3d4d4486fa` |
| `scripts/benchmark/cli-args.ts`                                           | `—`            | `21f03a59650b00cfe920545a792b17a84cf1292c108d7e424c03056b38c81f80` |
| `scripts/benchmark/cli.ts`                                                | `—`            | `abb73f2c27c04d83685e91a7962018d094c77325eedbb05f2a044c4d875ea4f6` |
| `scripts/benchmark/dsh-overlays.ts`                                       | `—`            | `efe805bc966a2547ec3ff25481ac565b874b6fce7f5e078f093180f4d307fb31` |
| `scripts/benchmark/dsh-prep-support.ts`                                   | `—`            | `c52ecd06359beb389eae03255f0a6205b2863904905b4bd5a2067087e1639a09` |
| `scripts/benchmark/dsh-prep-tasks.ts`                                     | `—`            | `cf9b814ac1f8d9312e61f33eac911d967ac6d974aaaab70da2ad538c72e72ece` |
| `scripts/benchmark/dsh-prep-types.ts`                                     | `—`            | `b3213b03fe55fe4ce07efaf27105d14748895d0eed3f8fa8ee7b1e715973031c` |
| `scripts/benchmark/dsh-prep-write.ts`                                     | `—`            | `fac71620da72cde5a39854c8cd2e661753472d3e1d6e8cf01659bcffa972e025` |
| `scripts/benchmark/dsh-prep.ts`                                           | `—`            | `2fb5f36a6a0a93798b6d602d8da7f7cb5e3396d218544ac1806ad23d8c651bfb` |
| `scripts/benchmark/finalize-support.ts`                                   | `—`            | `1f723d4c81ac5d867e116d7fa6d206f4bea77e6d21a0bd17a74495ad01693a18` |
| `scripts/benchmark/finalize.ts`                                           | `—`            | `ab737ac187ad97c4cb9c21a1d2a3770adb281ecc74903445561670df53399576` |
| `scripts/benchmark/fixture-actions.ts`                                    | `—`            | `7dab1ce87b757cbd8e779d083c8704613101b21473b8a4dcd3154e41ef53b789` |
| `scripts/benchmark/fixture-declaration.ts`                                | `—`            | `c96e6bd07e42a6cef76fb50e354b322da693a1f5ce5eb1a7db62d3538fb20e74` |
| `scripts/benchmark/fixture-state.ts`                                      | `—`            | `50e036b320342f5d841aed618cf903fa7eb30cd978ef3f06eca49c51c2c04d41` |
| `scripts/benchmark/integrity-b1-mcp.ts`                                   | `—`            | `9b335171b2894cc747dd206cfbe38bbf7d0d259f0aa57d4f0b79c159b876483a` |
| `scripts/benchmark/integrity-b1.ts`                                       | `—`            | `48d9ee6226c93f36d5c0fe4d0b31f84ad26de400064638056f474a6b1184c6d9` |
| `scripts/benchmark/integrity-b3-failures.ts`                              | `—`            | `09e621c1dd733e3fb0f80013e95d2b1ccb8f46b495614904ba91583e0fd48bdb` |
| `scripts/benchmark/integrity-common.ts`                                   | `—`            | `e1d93d10d3cd0b7c3b2cbcef6680eb89f1215211010f564d1bfaae249bd1592e` |
| `scripts/benchmark/integrity-concurrency.ts`                              | `—`            | `9ee6dbbd2ef7a623cb687990b0edcfb7bfc524c5dac87467b39a921a117c6138` |
| `scripts/benchmark/integrity-context.ts`                                  | `—`            | `92d1970b3eca492325eeb0d97a455eef6c5d8e143adede2751622f9ffbe67ae2` |
| `scripts/benchmark/integrity-crash-helpers.ts`                            | `—`            | `002018a78098744d3f5b4c2ab5e85b05619e3b4420999093f0d441b3df9056c0` |
| `scripts/benchmark/integrity-crash.ts`                                    | `—`            | `e47227fb80136765aed086ad3d9f3014face805cfa7da2f28f6e6f6d878e6121` |
| `scripts/benchmark/integrity-double.ts`                                   | `—`            | `3bd93ce2c776620024a9f88a054e62b37ebe63424b886bf4be64ed6daebf406e` |
| `scripts/benchmark/integrity-lock.ts`                                     | `—`            | `236794145c95fe11e36a0c78b3fabb0c303ca26028a47d58df59d04bb90f9032` |
| `scripts/benchmark/integrity-parse.ts`                                    | `—`            | `91473f29c92d8aa26145aeccf077d0b0bf516974c7f753250490b4ff074cc5fa` |
| `scripts/benchmark/integrity-result.ts`                                   | `—`            | `94e44acb4f2461f70af4623aa2d4f45ac9a7e602332d1105a7f083d4d6ad4f13` |
| `scripts/benchmark/integrity-stale.ts`                                    | `—`            | `6c6c070fe42f924ec48798ac35dcfdffba98a9ec712f22adf202ba1e60a89c3b` |
| `scripts/benchmark/integrity-standard.ts`                                 | `—`            | `4b814c79601df375b466caa783ee281910a222e76b7a68379b085f0626ffb99a` |
| `scripts/benchmark/integrity-types.ts`                                    | `—`            | `e361107a190f1aba51d7725b28ebc19486cf0fcddeeb187d39272ff6b9611d18` |
| `scripts/benchmark/integrity-unreadable.ts`                               | `—`            | `029fee4fcbbfc2d7ee0938558c4ad22da078a1caa5bad79b02c4b90588b37aee` |
| `scripts/benchmark/manifest-schema.ts`                                    | `—`            | `4411ec6206c078f8e51111c4397d209621e42d951469a3d47b72d4817dca208a` |
| `scripts/benchmark/mcp-protocol.ts`                                       | `—`            | `bd1e9a7d9f8afa81f4d6970e73a115887e4be4969a2ac05c1dd1ecb10cb9b4d3` |
| `scripts/benchmark/metrics.ts`                                            | `—`            | `958785e21a5186bc565b2a5061184b4f1e2dd41185f37ad57f686acd8a921107` |
| `scripts/benchmark/report.ts`                                             | `—`            | `e1af40f6a1f575a7ab15e853dd8d1fb6096c27e564b71c2833e501e2555b89f0` |
| `scripts/benchmark/rubric-schema.ts`                                      | `—`            | `d0b3d585ab4c5eed9038a729fb02ff5fbff1f1bfa7e163b52296ff7eefb7961b` |
| `scripts/benchmark/rubric-validation.ts`                                  | `—`            | `ebd17a10251678667ba49114b7b32f73fec0444e130ddc67d39f0913ccbb5c4b` |
| `scripts/benchmark/run-deterministic-support.ts`                          | `—`            | `7635e4ffbf921b8424522174857ec2d709361b838a1ac3a7f0fe7237b1d27ec6` |
| `scripts/benchmark/run-deterministic.ts`                                  | `—`            | `6ca2f2ee5f2bf148cc7e1af98c4ddbb1aa2f60d9dd76165db441a40fc7b8fc3f` |
| `scripts/benchmark/run-golden.ts`                                         | `—`            | `0bb1e33e2675cabab9cc4fdf690a259f4ae328fa3bab55f73181ff833793eff6` |
| `scripts/benchmark/sanitize.ts`                                           | `—`            | `d2a5ba3d9d7c7d84362f337f9f344cc780d77e924f4a9e82355940ecdcd285ba` |
| `scripts/benchmark/search-accuracy.ts`                                    | `—`            | `89b4098ab89e622374ee275dc67b22713b2846a31e00175711d707a3405d70ed` |
| `scripts/benchmark/search-aggregate.ts`                                   | `—`            | `bb2992086bddf828c14367eeb924f3454420ae77d2ec1524e167d5147a9127dd` |
| `scripts/benchmark/search-cross.ts`                                       | `—`            | `24885cbd93819bc3a0812fb0055555f1524a3c796225cb35449502cb37d6d9f4` |
| `scripts/benchmark/search-environment.ts`                                 | `—`            | `e45525e16e78bceecfcb0bc03ac3b0b4c4d1dd374ca5828742e59697bec9b931` |
| `scripts/benchmark/search-eval.ts`                                        | `—`            | `074d3048729c1e426730e1a8b883f131f99a55709d26cc33e0bc19a993357efb` |
| `scripts/benchmark/search-latency.ts`                                     | `—`            | `f29551b1f49712148e8f377a78fe55705028f7b6445a16f30f64a4b5aa95db89` |
| `scripts/benchmark/search-order.ts`                                       | `—`            | `69438918a8831ebdde45603e73e4d298c9142932161caecd0dde00699f15e01a` |
| `scripts/benchmark/search-runner.ts`                                      | `—`            | `9ce3ba74e2b2c7896216023c8613492fa0ab17e5809fb0aa9e75c146c9873474` |
| `scripts/benchmark/search-session.ts`                                     | `—`            | `be8a443997a8fe08d4d40f5cca308822fa5dd1bb3eb738584b1c09129a3d0feb` |
| `scripts/benchmark/search-types.ts`                                       | `—`            | `a279e486b8534bd7caeb9b48265674ec3f902e290b80bb4e112b0f3822212dc3` |
| `scripts/benchmark/search-variants.ts`                                    | `—`            | `b1ef8f8823cae38481381030b14701c5f7d4d78957accea1a964dcceaea435fb` |
| `scripts/benchmark/search.ts`                                             | `—`            | `9d6277b8ed4ccda5aedf2ef5f2373e6871eb21aea14712f6c92e0fb373dc3056` |
| `scripts/benchmark/snapshot-manifest.ts`                                  | `—`            | `395580c5b6328502225ced5f917c72aed1603976dfe8f44c4f89d1096e387da0` |
| `scripts/benchmark/snapshots.ts`                                          | `—`            | `48f0860f5db3117cec11b5c474b0f4f5cfc693bfc03921c73cd8dfe7d3f3095f` |
| `scripts/benchmark/task-types.ts`                                         | `—`            | `dc2b9827c977884710b7776b92be335989b7eb9100e00cabe2e20b1636a43052` |
| `scripts/benchmark/transcripts.ts`                                        | `—`            | `f3d813eec772889f949810e69e89e2dace730665c6f6c62e917ee0b5e8ddb185` |
| `scripts/benchmark/validate-core.ts`                                      | `—`            | `ec93cc1d942847c9f45e067715bf7f213aca2c1d922dd622e90714db08e83e4a` |
| `scripts/benchmark/validate-corpus.ts`                                    | `—`            | `a85c70477905fa53352b85c36e6951ba6fb28289b46386422a0d51ad5450fa8a` |
| `scripts/benchmark/validate-cross.ts`                                     | `—`            | `3888bbf4bbd3b982101337db79dfdc2232c4e39abb5002b06c006a7df770055f` |
| `scripts/benchmark/validate-data.ts`                                      | `—`            | `f1aa92a0974ce9fab2f998f906d5ae12bd1793524f15b7cbd6cf8b1450815e94` |
| `scripts/benchmark/validate-docs.ts`                                      | `—`            | `a3c8084451f0327eae64aee97de4e448bf7beab05efab46360a61b62685681e2` |
| `scripts/benchmark/validate-fixtures-sim.ts`                              | `—`            | `cb1f1e2347a7a2ec923989b2f619c2ce04ec2f946a299ddd8322a1dcc742dded` |
| `scripts/benchmark/validate-fixtures.ts`                                  | `—`            | `6746cb9c33cc309abe156141e93df5cbf2262b371d46052f1a8ee17d0d7fad63` |
| `scripts/benchmark/validate-fluency-meta.ts`                              | `—`            | `4d7a6b158dee702d3b88b6bd38cb4f0e501eed4ddfc29c523f685d4eeacd6148` |
| `scripts/benchmark/validate-golden.ts`                                    | `—`            | `ebc7b03ec982f944d49a141085eb376f063becc5b22068ff3330bc20c317770e` |
| `scripts/benchmark/validate-integrity-helpers.ts`                         | `—`            | `0adfb994c7caa461218ddcae6f7c5d16e2ccb5fb10c1051b29c4e78bbd3e0c6e` |
| `scripts/benchmark/validate-integrity-special.ts`                         | `—`            | `75ae3bc06d1ea647542d1f5e25f877c81409375b6f37a1af3463778d521ba1f4` |
| `scripts/benchmark/validate-integrity.ts`                                 | `—`            | `65f6f9d2906653d83b846e3f26c8c8b724a6f18eea0c9cf8e7215be18a2b6348` |
| `scripts/benchmark/validate-latency.ts`                                   | `—`            | `3df5b098a52fd2e9981bf91594a80c8f2bec53355484c95328d013456a358813` |
| `scripts/benchmark/validate-queries.ts`                                   | `—`            | `4f63f247f87de49c8885dbfd8fd26926a9709eeb0200549583e61bea4875d81d` |
| `scripts/benchmark/validate-query-pairs.ts`                               | `—`            | `338b663090e336175929f653b9a26775d905908ae8cb15d2c2b8dc483d6ad6ef` |
| `scripts/benchmark/validate-seed.ts`                                      | `—`            | `54c6904dbcbe901cada78e1f00f27e944beb433f9eecf4a1a74a2ac0f93abfca` |
| `scripts/benchmark/validate-tasks-agents.ts`                              | `—`            | `de794cddbb85de725384ba6c1699378eb1ed1ffdb83fb7c48a3330474ab873e4` |
| `scripts/benchmark/validate-tasks-fluency.ts`                             | `—`            | `0c1d6ec1412396529974981dfa591fe0ed21922a7940ee43152de1eb45e947b0` |
| `scripts/benchmark/validate-tasks-mcp-spec.ts`                            | `—`            | `27dfa5ae3ca9792074ba0192d99e62c472249f526745f583a2f43eedf329527a` |
| `scripts/benchmark/validate-tasks-mcp.ts`                                 | `—`            | `38a7a0ea1d9205ff2b2385baf9bb42b20b4b12ccf7d9bf85a4fb515ce11543e3` |
| `scripts/benchmark/validate-tasks-proposals.ts`                           | `—`            | `536a85ba075f5b9407523e42104bd1d3ff1c7988e71296de08ad53315ebeac4c` |
| `scripts/benchmark/validation-types.ts`                                   | `—`            | `81901f0c6afba953098c60a8a6373693170b42f19e162c2ffd7ce21728f0afb6` |
| `test/benchmark-finalize.test.ts`                                         | `—`            | `d356df155efeb9eef6a210d4b43e321b760ca61dc960427768bfbc243f831a35` |
| `test/benchmark-lexical.test.ts`                                          | `—`            | `14af5be8dbb4b1d4d1a3b4f84e26a8ca973905d54dee898fba003665194e4255` |
| `test/benchmark-runtime.test.ts`                                          | `—`            | `d31bc7227dc88e4eda5779ebd4d5cbaeaec253175f553b7af9ec037919f05744` |
| `test/benchmark-validation.test.ts`                                       | `—`            | `19dce68aa230f2182d8c1c5abd0fcde505e1ac7d6bc3b31cbffdd96de204d239` |
| `test/benchmark-workspaces.test.ts`                                       | `—`            | `4fdf5934ee68b651b29d950594acb759231055b83d6c2a8eca5cf48bd4023ae8` |
| `scripts/benchmark/finalize-traceability.ts`                              | `—`            | `4f42f658a48906271deacf303963c63b05ce144f91c145f0d1f0ddc68c8e34cd` |
| `scripts/benchmark/fluency-survey.ts`                                     | `—`            | `b318ae61c9af067b1d35004b39490c05899f531de6e2263800e3e80b1167985b` |
| `scripts/benchmark/integrity-refs.ts`                                     | `—`            | `7e0e6e925b09207b406eb32f5bb73e070771a14ddb8bfbfecf740ab9b945255a` |
| `scripts/benchmark/manifest-parts.ts`                                     | `—`            | `3102ff9d8c7db0c981ee29ebd0acb59c495ac13e1aed7723f806fd3a6cba20b8` |
| `scripts/benchmark/rubric-evidence.ts`                                    | `—`            | `9c4574a45ca8a55d9ebc1e405b54a238671da82ff3b06bd76c93c4d1e7127a23` |
| `scripts/benchmark/run-manifest.ts`                                       | `—`            | `c5a11b99239cb35efb9761f8599622b4fc2f4121db4537b149ca7a491b70bec3` |
| `scripts/benchmark/task-matrix.ts`                                        | `—`            | `4b8866bb062873f5f5b1805b2e374e81c24a8433f2755943c05870b3ca0dc761` |
| `test/benchmark-data-fixes.test.ts`                                       | `—`            | `a06a6d2e86f717164929bf8deb59005fec4be514f2cb7c89b8bae56de14b5b43` |
| `test/benchmark-finalize-evidence.test.ts`                                | `—`            | `0844978fe3a69c1a77e6444387a92023f518e6300c3b6a89993740bfbf247389` |
| `test/benchmark-finalize-fixtures.test.ts`                                | `—`            | `1cc8f6c70c623b9acab41d768461f2d008413306d687a384b240f6e3ce2e401b` |
| `test/benchmark-finalize-fluency.test.ts`                                 | `—`            | `164990bdb037e93617d345c52bf3f5f572d02a72fc996bdb69835613e284117d` |
| `test/benchmark-finalize-trace.test.ts`                                   | `—`            | `ec44ac0aa13c0cdc72ce31bc7d184cc4c70eb004d2cb78dca36db44c3f1c96db` |
| `test/benchmark-git-guards.test.ts`                                       | `—`            | `fb8c5a6c97f40beb72832f483cba15529006ddde3a3c630007d475b08a398175` |
| `test/benchmark-integrity-refs.test.ts`                                   | `—`            | `610cc0c6ab94f0bff6aa03b008ef0a1b76da66ef4675bf37fddb3d0151c15fd1` |
| `test/benchmark-transcripts.test.ts`                                      | `—`            | `c979381804ab760cfe4621c56511a896601e7b9391ffaca16580cf49f97da72e` |
| `test/benchmark-finalize-archive.test.ts`                                 | `—`            | `c270fbe67dcb3d72afbae8e352db13e9b41f78fc10cb136fea1854d329e38f3f` |
| `scripts/benchmark/hash-map.ts`                                           | `—`            | `cbeac687a02ddcc67f5ab3968b6ad57f754a10cf9990a603893cc1428dfbd6ff` |
| `scripts/benchmark/sanitize-environment.ts`                               | `—`            | `9afe57710e9b488798d70ef4ab5e67d8e8be37318f4d7d553b138371ca1ed12b` |
| `scripts/benchmark/finalize-rubric.ts`                                    | `—`            | `97ab1fe23f20c15114139266c6570f812428c1677c4282047102657a7c819d3d` |
| `test/benchmark-sanitize.test.ts`                                         | `—`            | `443c3d5ef307b070fad072db49bc4c35ad2ab4d6a249cef810e28faafc60f8f2` |
| `test/benchmark-rubric-evidence.test.ts`                                  | `—`            | `45b568d8509f746f8e0816a052a38a1e145e6efe0f231b5fe87583a88a94c96d` |
| `test/benchmark-finalize-archive-helpers.ts`                              | `—`            | `67a295ac7379db36f209ca8ffb640437973de49093428476ea3887df046b9336` |
| `test/benchmark-finalize-artifact.test.ts`                                | `—`            | `3ad09773a01a83924c1e82564b275ef12cd40dc18bd0bec1e5e9dc89fdaece6c` |
| `scripts/benchmark/dsh-config-schema.ts`                                  | `—`            | `6183cab125b73dd0f9f27d4fcaa376a04db356091ce93628595ee9ac138d6023` |
| `scripts/benchmark/dsh-config.ts`                                         | `—`            | `c892c8e3121ff98555d0248b3813b046e09ffe37a30a0cc6a8a604d603ad0a51` |
| `scripts/benchmark/finalize-overlays.ts`                                  | `—`            | `3584a3238c87db80e3fee1ba840ae938cf792c25f70afdc44b2dcb01227612ee` |
| `test/benchmark-dsh-config-fixture.test.ts`                               | `—`            | `8b3093f09368548ae2f42e5ea6ea2c164d09f5193e7973567eee6a12db9ad5b7` |
| `test/benchmark-dsh-config-run.test.ts`                                   | `—`            | `b17da16da985f5b7ccd614a3206e08ee7b146a42f8ef885e026536c345c67ffe` |
| `test/benchmark-dsh-config.test.ts`                                       | `—`            | `bd5dbdd633a7b33ed6299a09142f9d5ba4868daae3437894cf5fc6e3e8034afe` |
| `test/benchmark-dsh-config-rejections.test.ts`                            | `—`            | `2c40f166578bc16a030b8a06fe8f2a3399816f3946fac0f84b3d414a58fa7100` |

## Decisiones abiertas

- Modelos débiles abiertos, hardware y modelo del equipo (decisión abierta 1 de `docs/13`).
- Host DSH (Windows o WSL/Linux) y resolución de `norma`/`norma.exe` en `PATH` (decisión abierta 6).
- Publicación de `v0.1.1` para cerrar M5; firma Windows/F11 en espera temporal.
- Ratificación de umbrales operativos iniciales en M5; los gates duros no se relajan.
- La validación DSH con `--dump-config` y smoke MCP, la construcción de binarios, el snapshot y las corridas oficiales son el siguiente paso tras la revisión pre-congelación.
