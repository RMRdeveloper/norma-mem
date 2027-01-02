# Benchmarks y evaluaciones de Norma — F12 v0.1

Este directorio contiene la preparación reproducible de F12 (M5) descrita en [docs/13-benchmarks-y-evaluaciones.md](../docs/13-benchmarks-y-evaluaciones.md) y [docs/08-roadmap-y-validacion.md](../docs/08-roadmap-y-validacion.md) §2. **La preparación no ha ejecutado bloques DSH de evaluación, modelos, holdout ni el golden set contra el detector.** Las únicas corridas de validación son dry-runs `--dev` sobre el binario de desarrollo con `evidence_eligible:false`, fuera de `benchmarks/runs/`.

## Estructura y equivalencias de nombres

```text
benchmarks/
├── README.md                         # este documento: comandos, contratos, bloques y límites
├── runs/                             # ignorado por git; snapshots y resultados inmutables
└── v0.1/
    ├── CHANGELOG.md                  # versión, decisiones y tabla reutilizado/reescrito/nuevo con SHA-256
    ├── manifest.schema.json          # esquema JSON derivado de zod (manifest-schema.ts)
    ├── fixtures/definitions.json     # fixtures versionados y refs lógicas
    ├── corpus/README.md, seed-order.json, rules/REG-*.md
    ├── search/queries.json, cross_language_queries.json, latency_rules.json, lexical-spec.json, lexical-vectors.json
    ├── integrity/cases.json          # INT-01..INT-23
    ├── agents/tasks.json, fixtures/projects/{billing,discounts,returns}, fixtures/checks/pair-0N-*.mjs
    ├── mcp/tasks.json, fixtures/README.md
    ├── proposals/tasks.json, golden_set.json, fixtures/README.md
    ├── fluency/protocol.md, tasks.json, survey.json
    ├── rubrics/agents.md, mcp-tools.md, proposal-language.md, fluency.md
    └── dsh/README.md, *.cordis.yml   # 10 overlays (4 agente + 6 MCP-only)
```

`docs/13` §4 lista las tareas de agentes en Markdown y las de MCP, propuestas y fluidez en JSON/Markdown; aquí todas las tareas se guardan en JSON legible por máquina (`agents/tasks.json`, `mcp/tasks.json`, `proposals/tasks.json`, `fluency/tasks.json`, con el protocolo en `fluency/protocol.md`) y las rúbricas se separan en `rubrics/`. Es una equivalencia documentada de nombres, no un cambio de bloques ni de gates. Los artefactos runtime (`manifest.json`, `results.json`, `report.md`, `fixture-resolved.json`, `rubric_scores.json`, `transcripts/`, `surveys/<variante>/survey.json` para fluidez) viven siempre en `<runs-dir>/<run-id>/`, nunca en `benchmarks/v0.1/`.

## Arnés y comandos

Punto de entrada: `node scripts/benchmark.mjs` (envoltorio fino sobre `scripts/benchmark/cli.ts`; módulos `.ts` con sintaxis erasable). No usa red ni DSH y no añade dependencias: solo `zod` 4.6.7, `yaml` y módulos nativos de Node.

```bash
node scripts/benchmark.mjs --help
node scripts/benchmark.mjs validate-data [--block <search|integrity|agents|mcp-tools|proposal-language|fluency|all>] [--json]
node scripts/benchmark.mjs snapshot init --commit <sha> --linux-binary <path> [--windows-binary <path>] [--runs-dir <dir>] [--json]
node scripts/benchmark.mjs run --block <search|integrity> --snapshot-id <id> [--run-id <id>] [--runs-dir <dir>] [--json]
node scripts/benchmark.mjs run --block <search|integrity> --dev [--binary <path>] --runs-dir <temp-fuera-del-repo> [--run-id <id>] [--json]
node scripts/benchmark.mjs run --block proposal-language --golden-only --snapshot-id <id> [--run-id <id>] [--runs-dir <dir>] [--json]
node scripts/benchmark.mjs prepare-dsh --block <agents|mcp-tools|proposal-language|fluency> --snapshot-id <id> --run-id <id> --models <file> [--split dev|all] [--runs-dir <dir>]
node scripts/benchmark.mjs finalize-dsh --block <agents|mcp-tools|proposal-language|fluency> --run-id <id> --transcripts <dir> --rubric-scores <file> [--results <file>] [--runs-dir <dir>]
```

**Códigos de salida:** `0` éxito/gates verdes; `1` datos inválidos o gate rojo; `2` uso incorrecto; `3` precondición de entorno/evidencia (árbol sucio, snapshot/commit/hash no coincide, run-id existente, binario ausente, manifiesto incompleto, guarda de workspace o `--dev` violada).

### `validate-data`

No necesita binario, DSH ni red; corre en CI WSL y Windows. Comprueba estáticamente:

- Corpus de 30 reglas (15 pares espejo, campos, relaciones, ciclos, orden topológico, longitudes, ausencia de encabezados, listas negras de temas de hueco/abstención, `tags`/`scope` disjuntos por tokens analizados entre idiomas en las **100** reglas).
- `lexical-spec.json` (constantes, stopwords ES 206 / EN 237, hashes de producción `src/core/text.ts` y `src/core/stopwords.ts` de `e0a8e6d`, `spec_sha256` recalculado) y `lexical-vectors.json` (vectores dorados ES/EN, NFD, stopwords antes de plural, plurales, prefijos).
- 80 consultas en 40 pares espejo con split común y alternancia, 10 cross-language solo de pares `dev`, 70 reglas de latencia, `no_answer` sin coincidencias exactas ni por prefijo contra 30 y 100 reglas.
- `fixtures/definitions.json`: semántica de `corpus_ids`/`latency_ids` como reglas base realmente materializadas por `actions`, coherencia de acciones/decisiones/ledger/expected, refs lógicas sin `P-XXXX` literales.
- 23 casos de integridad (`INT-01..23`, incluido `relation_invalid_type`), fixtures, refs, multiset y correcciones B1–B3 (incluido `INT-19.expected.stats.pending = 1`).
- 10 tareas de agentes, 24 MCP, 24 de lenguaje, 36 muestras golden (estructura/cobertura, sin ejecutar el detector), 18 instancias de fluidez + encuesta/protocolo.
- Rúbricas completas, 10 overlays estáticos (perfil/locale/args/filas desactivadas, `mcp-resources` desactivado siempre en los 6 MCP-only, sin secretos/rutas locales), documentación y ausencia de PII/secretos/rutas de usuario en datos.
- Paridad `manifest.schema.json` ↔ esquema zod (`runManifestSchema`) con manifiesto sintético válido y casos inválidos.

`--json` devuelve `{ok, errors:[{file,path,message}], warnings:[], counts:{...}}`. Cualquier error de datos produce exit 1; los warnings están vacíos por contrato.

### `snapshot init`

Exige árbol limpio (`git status --porcelain` vacío), `HEAD == --commit`, binario Linux (y opcional Windows) con `--version` = `norma 0.1.1` y que no exista el snapshot. Crea `benchmarks/runs/_snapshots/<snapshot-id>/` con `bin/norma` (y `bin/norma.exe`), `master-manifest.json` (hashes completos de datos y arnés, binarios, entorno, overlays, decisiones abiertas) y `hashes.json`; nunca sobrescribe. El id es `snap-<commit12>-<linuxsha8>`.

### `run` determinista, `--dev` y `golden_only`

- **Oficial (`search`/`integrity`):** exige `--snapshot-id`, árbol limpio (`git status --porcelain` vacío) y `HEAD`/árbol iguales a `git_commit`/`git_tree` de `master-manifest.json`; verifica snapshot (dataset/harness/overlays/binario) y usa el binario congelado. Revalida snapshot, árbol limpio y `HEAD`/árbol al final, antes de publicar; cualquier diferencia falla con exit 3. `search` ejecuta las 80 consultas, 3 pasadas de estabilidad, fixture de 100 reglas para abstención y latencia, 10 pasadas × 40 consultas por locale×comando (n=400 por combinación, 8 combinaciones). `integrity` ejecuta los 23 casos con `concurrent_decisions` repetido 3 veces. Publica atómicamente en `<runs-dir>/<run-id>/` y falla con exit 3 si el `run-id` ya existe, sin tocarlo.
- **`--dev` antes del snapshot:** exige `--runs-dir` explícito resuelto fuera del repo y fuera de `benchmarks/runs/` (`assertDevRunsDir`); `--snapshot-id` no es obligatorio (si se pasa, queda solo como referencia). Usa `--binary <ruta>` o el default `dist/norma.cjs` con `process.execPath`; si `--binary` apunta a un SEA/ejecutable no JS conserva su `execPath` real y `prefixArgs` vacío (no lo sustituye por `process.execPath`). Registra ruta/hash/tamaño/versión `norma 0.1.1`, `binary_source:"dev"`, `evidence_eligible:false`, `dev:true`, `dataset_split:"dev"` en `search` (solo 40 consultas `dev`, nunca `holdout`) y `"all"` en `integrity`, y `limitations` no vacío. El manifiesto guarda el `git_dirty` real y falla con exit 3 si el árbol está sucio (`manifest_dirty_tree`); los dry-runs se ejecutan tras commit con árbol limpio. `--golden-only --dev` se rechaza.
- **`golden_only`:** solo `--block proposal-language --golden-only --snapshot-id <id>`, sin `--dev`; usa el binario congelado y las 36 muestras completas, manifiesto `mode:"golden_only"`, `evidence_eligible:false`, `simulated_user:false`, `limitations` no vacío. Llama a `norma_propose_change` por MCP con `rule_id` ficticio `REG-GLD-*` y registra `language_warnings`, `missing_expected`, `unexpected_warnings`, tasa FP y `ambiguous_false_positives`.
- **Staging y fallos:** el bloque se ejecuta con un directorio staging `<runs-dir>/.staging-<run-id>-<rand>/` que nunca es workspace de Norma; al terminar se renombra atómicamente. Si falla tras crear staging, se publica el run fallido con `status:"failed"` y `error`; nunca se sobrescribe un run existente. `results.json` basta para recalcular métricas y `report.md` se genera desde `results.json` y el manifiesto.

### `prepare-dsh` y `finalize-dsh`

- **`prepare-dsh`:** no lanza DSH. Verifica snapshot, árbol limpio y `HEAD`/árbol del snapshot, binario, `--models` (un objeto `ModelEntry` o `{models:[...]}` con un solo modelo), materializa cada tarea/repetición en `os.tmpdir()/norma-eval/...`, ejecuta el preflight, copia el proyecto de agentes al workspace, resuelve `{{ref:...}}` a IDs reales, guarda `manifest.skeleton.json`, `fixture-resolved.json`, `task-scripts.json` y `PREPARE.md` en `<runs-dir>/<run-id>/`, y limpia los workspaces temporales. `--split dev` exige `--runs-dir` temporal fuera del repo y prepara solo tareas `dev`; `all` prepara todas. Repeticiones: 3 en `mcp-tools`, 1 en el resto. El esqueleto de piloto `--split dev` se modela explícitamente como `dev:true`, `binary_source:"snapshot"`, `dataset_split:"dev"`, `evidence_eligible:false` y `limitations` no vacío para bloques DSH; el esquema lo acepta y rechaza `binary_source:"dev"`, `dataset_split:"all"`, `evidence_eligible:true`, `snapshot_id:null` o `fluency` con split `dev`. Los overlays usados se registran como lista ordenada `overlays[]` con rol `mcp`, id, ruta, SHA-256, args, perfil y locale; el primario va en `overlay_id`/`patch_sha256`. Fluidez no tiene split `dev/holdout`: usar `--split all`. El snapshot se resuelve con el `locateSnapshot` compartido con `finalize-dsh`: busca primero `<runs-dir>/_snapshots/<snapshot_id>` y, si no existe, cae al runs-dir oficial `benchmarks/runs/_snapshots/<snapshot_id>`, de modo que un piloto `--split dev` con `--runs-dir` temporal puede prepararse y finalizarse contra el snapshot oficial.
- **`finalize-dsh`:** exige `manifest.json` completo y válido con zod, `prepared_tasks` presente y exactamente igual a la matriz obligatoria del catálogo (`block` × `dataset_split`: `agents` 10×1 oficial y 6×1 `dev`; `mcp-tools` 24×3 oficial y 12×3 `dev`; `proposal-language` 24×1 oficial y 12×1 `dev`; `fluency` 18×1 solo `all`); rechaza `prepared_tasks` ausente, incompleto, duplicado, fuera de split o con repeticiones faltantes, y exige `repetitions` acorde al bloque. Valida hashes de dataset/arnés/rúbricas/overlays y trazabilidad snapshot→corrida: resuelve el snapshot con el `locateSnapshot` compartido con `prepare-dsh` (primero `<runs-dir>/_snapshots/<snapshot_id>`, con fallback al runs-dir oficial `benchmarks/runs/_snapshots/<snapshot_id>`), lee su `master-manifest.json` (esquema zod), compara `snapshot_id`, `git_commit`, `git_tree`, `dataset_sha256`, `harness_sha256`, la lista ordenada de overlays y la entrada binaria (nombre, plataforma, hash, tamaño) con el binario congelado real (`--version` = `norma 0.1.1`); falta o diferencia falla con exit 3. Exige `rubric_scores.json` en `<runs-dir>/<run-id>/` o `--rubric-scores` (hash coincide con `rubric_scores_sha256`), entradas obligatorias por tarea×repetición×criterio sin duplicados ni fuera de rango, evidencias existentes bajo el root real de transcripciones (`--transcripts` externo o `transcripts/` del run) o `artifact:` relativo al run, y trazas `transcripts/<task-id>/rep-<N>/turn-<M>.events.jsonl|stderr|final.txt` para todos los turnos. Sanea las trazas (rutas de usuario, correos, tokens y unión por traza de variables de entorno: el snapshot auto-detectado registra siempre todos los valores de claves sensibles —`SECRET`/`TOKEN`/`KEY`/`PASSWORD`/`CREDENTIAL`/`AUTH`/`COOKIE`—, incluidos numéricos, booleanos y modos, y el entorno explícito controlado sigue la misma regla; los valores comunes o cortos se redactan solo en su asignación `CLAVE=valor` como `CLAVE=<env:CLAVE>` sin reemplazo global, de modo que `DEBUG=true`/`NODE_ENV=test` no se tocan y `{"ok":true,"mode":"test"}` sigue siendo JSON válido; los secretos largos no comunes se reemplazan globalmente tras ordenar los valores por longitud descendente para que un valor prefijo de otro no deje sufijos en claro; nunca se usan secretos del arnés y si detecta un secreto real se detiene sin reproducir el valor), archiva `.gz` cuando un archivo supera 50 MiB y registra `sanitization.files` (SHA-256 del archivado) y `sanitization.compressed` (SHA-256 y tamaño del comprimido, tamaño y SHA-256 originales) en manifiesto y resultados. Para `fluency`, exige `surveys/<variante>/survey.json` por variante (`es`, `en-US`, `multi-repo`), valida esquema, `simulated_user:true`, escala entera 1–5 y `comfort >= 4`, guarda `survey_sha256` en manifiesto y resultados, y exige la referencia `artifact:surveys/<variante>/survey.json` en `rubric_scores.json`. Antes de archivar y de escribir `rubric_scores.json` resuelve y valida `--results` (archivo ausente, JSON inválido o no objeto falla con exit 3 sin modificar el rubric ni el manifiesto, de modo que el reintento con `--results` corregido funciona); tras archivar las trazas, reescribe en `rubric_scores.json` las evidencias `transcripts/...` o `artifact:transcripts/...` cuyo archivo pasó a `.gz` normalizando antes la ruta relativa (barras `\` a `/` y segmentos `.`/`..`, rechazando escapes fuera del root) para buscarla en `archivedPaths` (conservando el fragmento `#...`; las trazas pequeñas mantienen su ruta cruda), revalida el contenido reescrito contra el root archivado `transcripts/` antes de publicar el manifiesto final, escribe/copia el `rubric_scores.json` final de forma diferida, fija `rubric_scores_sha256` en el manifiesto y `results.json` al hash del archivo final (distinto del original si hubo reescritura), registra `rubric_evidence_rewrites` en resultados y produce `results.json`, `report.md` y el `manifest.json` final; la revalidación de evidencias sobre el run archivado resuelve los `.gz` existentes. Si falta cualquier campo/puntuación/evidencia, falla con exit 3 y la corrida no es evidencia.

## Bloques y datos

### Corpus (30 reglas) y fixtures

- 15 pares espejo ES/en-US en `corpus/rules/`; `seed-order.json` fija el orden topológico de creación.
- `fixtures/definitions.json` contiene 32 definiciones. **`corpus_ids` significa conjunto de reglas del corpus materializadas como base por `actions`** (o `"corpus-full"`); `latency_ids` hace lo mismo para reglas `REG-LAT-*` (`"all"` en `latency-100`). `validate-data`, el materializador y `prepare-dsh` comparten esta semántica; una propuesta pending no cuenta como regla base. `actions` usan `ref` lógicas (`rev`, `b1-a`, `a`..`f`, etc.) y `expected` declara reglas/versiones/estado, pendientes, propuestas, ledger y `check_ok`; ningún fixture contiene `P-XXXX` literales.
- `fixture-resolved.json` guarda por tarea/repetición el mapa `ref → P-XXXX`, estado inicial y hashes; los guiones y expectativas usan refs lógicas y `prepare-dsh` sustituye solo donde el guion debe mencionar el ID.

### Búsqueda y linter léxico

- `lint-lexical.ts` es copia literal del algoritmo de `src/core/text.ts` y `src/core/stopwords.ts` (sin importar `src/core/*` en runtime); las stopwords/constantes viven en `lexical-spec.json` con `source_sha256` y `spec_sha256`.
- 80 consultas (`Q-ES-001..040`, `Q-EN-001..040`) en 40 pares `MP-001..040`: literal 10 (5 dev/5 holdout por idioma), paraphrase 12 (6/6), ambiguous 8 (4/4), no_answer 10 (5/5); alternancia por `mirror_pair_id` dentro de cada tipo (posiciones impares dev). 10 consultas cross-language solo de temas dev.
- 70 reglas `REG-LAT-001..070` en `latency_rules.json`; `tags`/`scope` son disjuntos por tokens entre ES y EN también en las 100 reglas.
- `norma_context` MCP devuelve solo Markdown: se parsean las cabeceras `## [REG-...] título` con centinela localizado de vacío (`No hay reglas en la memoria para esta tarea.` / `There are no rules in memory for this task.`); cero cabeceras sin centinela es error de parseo. CLI `search`/`context --json` y MCP `norma_search_rules` exponen `score`; MCP `norma_context` no. Se comparan IDs/orden en las cuatro variantes y puntuaciones solo donde existen.
- Gates de búsqueda: Top-3 ≥80 % por idioma en cada variante; pureza de idioma en Top-3 de las 60 consultas con respuesta; abstención 100 % de las 20 `no_answer` en las cuatro variantes sobre 30 y 100 reglas; estabilidad en 3 pasadas (dos ordenadas por `query_id` y una aleatoria con semilla `20270101`); consistencia entre interfaces; latencia: 5 warmups por combinación/sesión, 10 pasadas sobre las consultas del locale (40 oficiales → n=400; 20 en `--dev` → n=200), `p95 = sorted[ceil(0.95*n)-1]`, gate `<1000 ms` en las 8 combinaciones `locale × interfaz × comando`.

### Integridad inducida

`integrity/cases.json` contiene 23 casos `INT-01..23` con oráculo multiset de `(code,file)`, `stats`, efectos y restos. Incluye B1 (`INT-09/10`: `propuesta_desactualizada`, `reason=version_mismatch`, `base_version=1`, `current_version=2`), B2 (`INT-12` 6 decisiones simultáneas ×3 repeticiones sobre ledger vacío; `INT-13` lock JSON real con PID vivo; `INT-14..16` fallos `NORMA_TEST_FAULT` y recuperación), B3 (`INT-18/19` fail-closed `memoria_ilegible` y recuperación) y relaciones (`INT-20..23`, incluido `relation_invalid_type`). Las expectativas de archivo de propuesta usan refs lógicas (`norma/proposals/{{ref:<acción>}}.md`) resueltas con el mapa `ref → P-XXXX` del fixture; el único literal `P-XXXX` permitido es la inyección corrupta explícita de `INT-19` (`P-0003.md`), y el validador rechaza cualquier otro literal en casos, tareas o guiones. `check` se ejecuta por CLI y MCP sin escribir; las lecturas/decisiones fallidas se comparan por código y lista de archivos.

### Tareas de agentes, MCP y lenguaje

- **Agentes:** 10 tareas (`AGT-ES-01..05`, `AGT-EN-01..05`, 5 pares espejo; split dev pares 1,2,4; holdout pares 3,5). Proyectos `billing` (par 01 y hueco 04), `discounts` (par 02), `returns` (pares 03 y 05); verificadores ocultos `agents/fixtures/checks/pair-0N-*.mjs` fuera del workspace. `compare_without_norma` solo es marca informativa en las 6 tareas `implement`; no se ejecuta ni puntúa. Rúbrica en `rubrics/agents.md`.
- **MCP:** 24 tareas (`MCP-ES-01..12`, `MCP-EN-01..12`) con split por escenario (dev 01,02,04,05,10,12; holdout 03,06,07,08,09,11), 18 `tool-required` + 4 `no-tool` + 2 `abstention`, perfiles full/no-approve/read-only, 11 herramientas cubiertas, `turns` con refs lógicas y confirmación, cambio externo guionizado en `stale_token_recovery`. Rúbrica `rubrics/mcp-tools.md`.
- **Lenguaje:** 24 tareas (`LANG-ES/EN-<A|B|C|D>-<CREATE|UPDATE|DEPRECATE>`) con split por celda idéntico para ES/en-US: dev = A-create, A-update, B-create, C-update, C-deprecate, D-deprecate; holdout = A-deprecate, B-update, B-deprecate, C-create, D-create, D-update. Arquetipos A/B/C/D y aclaración obligatoria en D. El escenario A-update pide añadir a la regla de facturación una excepción realmente ausente en `REG-FAC-001`/`REG-BIL-001`: los contratos anuales prepagados de menos de 1 000 €/€1,000 se facturan mensualmente sin solicitud escrita (la regla vigente solo contempla solicitud escrita y no un umbral por importe); el `golden` y los términos requeridos ES/en-US están alineados. `golden_set.json` tiene 36 muestras (18 por idioma): 12 negativas ambiguas y 6 positivas (una por `code_block`, `url`, `http_route`, `file_path`, `identifier`, `technical_term`), autoría independiente sin ejecutar el detector. `required_terms` es determinista; `correction_turns` se define operacionalmente en `rubrics/proposal-language.md`.

### Fluidez

`fluency/protocol.md` y `fluency/tasks.json` definen 3 variantes (`es`, `en-US`, `multi-repo`), F-01..F-07 por variante de proyecto único, 2 sondas cronometradas `time_to_first_rule` (dos turnos, exactamente una confirmación, `elapsed_ms = t1 - t0 < 180000` incluyendo arranques DSH y `--session-id`) y `MR-01`/`MR-02` multi-repo. `survey.json` define la encuesta (comodidad, claridad, confianza, esfuerzo 1–5 y fricciones); `finalize-dsh --block fluency` exige la respuesta en `surveys/<variante>/survey.json` por variante, con `simulated_user:true`, escala 1–5, gate `comfort >= 4`, hash en `survey_sha256` (manifiesto y resultados) y referencia `artifact:surveys/<variante>/survey.json` desde `rubric_scores.json`. Rúbrica `rubrics/fluency.md`.

## Overlays DSH y validación posterior al snapshot

`dsh/` contiene 10 YAML (`4 agent-*` + `6 mcp-*`) y `dsh/README.md` con variables, aislamiento, requisitos de `PATH` (`norma --version` = `norma 0.1.1`), `cwd: !!js process.cwd()`, `env: {}` y qué valida cada overlay. Los 6 overlays MCP-only desactivan **siempre** todas las nativas y `mcp-resources`. En preparación solo se validan estáticamente; `dsh --profile headless --patch <overlay> --dump-config`, `tools/list` y el smoke MCP pertenecen a la ejecución posterior al snapshot; cualquier cambio de overlay exige commit, snapshot y run-id nuevos.

## Manifiestos, aislamiento y preflight

- `manifest.schema.json` se genera con `z.toJSONSchema(runManifestBaseSchema)` y se valida con el mismo zod que usan `run`/`finalize-dsh`; no se usa `ajv` ni dependencias nuevas. El manifiesto de corrida incluye `schema_version`, `run_id`, `eval_version`, `block`, `mode`, `evidence_eligible`, `dev`, `dataset_split`, `simulated_user` obligatorio (`true` en `mcp-tools`, `fluency` y `proposal-language` modo full; `false` en `golden_only`, deterministas y agentes), fechas, operador, snapshot/commit/árbol, `git_dirty` real, binario, `dataset_sha256` como mapa completo idéntico al maestro, `rubric_sha256`, `harness_sha256`, `overlays` ordenados, `seed`, `repetitions`, `result_files`, `report_path`, `limitations`, `status`, `error`, `models`, `dsh`, `gate`, `counts` y campos DSH (`dsh_version`, `dsh_profile`, `overlay_id`, `patch_sha256`, `session_ids`, `locale`, `model`, `prompts_sha256`, `instructions_sha256`, `exposed_tools`, `sanitization` con `files` y `compressed`, `rubric_scores_file`, `rubric_scores_sha256`, `fixture_resolved`, `prepared_tasks`, `survey_sha256` para fluidez). El modo piloto DSH `dev:true` exige `binary_source:"snapshot"`, `dataset_split:"dev"`, `snapshot_id` y `evidence_eligible:false`; los bloques deterministas `--dev` mantienen `binary_source:"dev"` y `search` `dataset_split:"dev"`.
- **Preflight de raíz (`workspace-guard.ts`)** antes de cada invocación de Norma (CLI, MCP, semilla, golden, tests, dry-runs): resuelve `realpath` de workspace, repo (`git rev-parse --show-toplevel`) y `os.tmpdir()/norma-eval`; rechaza workspace dentro del repo, de `benchmarks/runs/` o de `benchmarks/v0.1/`; exige estar estrictamente dentro de `os.tmpdir()/norma-eval`; para fixture sin `norma/` recorre todos los ancestros y exige que ninguno tenga `norma/config.json`; para fixture inicializado exige que `findWorkspaceRoot(cwd)` sea exactamente `expectedRoot` (la madre en multi-repo, con cwd en repo hijo). Cualquier fallo produce exit 3 con `workspace_guard_failure` y no ejecuta el comando. Entorno hijo controlado sin `NORMA_*`/`NODE_*` (solo se admite `NORMA_TEST_FAULT=decision:after-rule|decision:after-ledger`), `TZ=UTC` y `PATH` mínimo.
- **Límites de datos:** durante la preparación no se ejecuta holdout ni golden oficial; los dry-runs `--dev` escriben en un `--runs-dir` temporal fuera del repo y no son evidencia M5. Ningún fixture o resultado se archiva en `benchmarks/v0.1/`. `benchmarks/runs/` está ignorado por git (ver `.gitignore`).
- **Decisiones abiertas (no bloquean la preparación):** modelos débiles/hardware, modelo del equipo, host DSH y resolución de `norma`/`norma.exe` en `PATH`, publicación de `v0.1.1` para M5, ratificación de umbrales operativos y firma Windows/F11 en espera.

## Validación local de la preparación

```bash
node scripts/benchmark.mjs validate-data --json
node scripts/benchmark.mjs run --block search --dev --runs-dir /tmp/norma-eval/runs-dev-search
node scripts/benchmark.mjs run --block integrity --dev --runs-dir /tmp/norma-eval/runs-dev-integrity
node --test "test/benchmark-*.test.ts"
npm run check
```

Los dry-runs `--dev` usan `dist/norma.cjs` con `--binary` omitido y registran `evidence_eligible:false`; no son resultados F12. La historia de autoría, reutilización/reescritura y hashes previos/finales está en [CHANGELOG.md](v0.1/CHANGELOG.md).

Los dry-runs `--dev` y el resto de comandos que generan manifiesto exigen árbol git limpio porque `git_dirty` ya no se fija a `false`: si hay cambios sin commitear, fallan con exit 3 (`manifest_dirty_tree`) en lugar de registrar un manifiesto engañoso. Ejecútalos después de commitear los cambios.

Las pruebas de `finalize-dsh` que usan el fixture de snapshot POSIX (`test/benchmark-finalize-trace.test.ts`, `test/benchmark-finalize-fluency.test.ts` y `test/benchmark-finalize-archive.test.ts`) se omiten explícitamente en `win32` (`{ skip: process.platform === "win32" }`), porque el fixture ejecuta un script `#!/bin/sh` como binario; `validate-data`, el resto de la suite y `npm run check` quedan verdes en Windows con esas omisiones. En WSL/Linux se ejecutan todas.
