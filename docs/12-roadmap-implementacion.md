# 12 — RoadMap para crear el software (v0.1)

**Versión:** 0.1.1 · **Fecha:** 2027-01-02 · **Estado:** plan oficial de ejecución. Implementación iniciada: F0 (autorización), F1 (repositorio, tooling y andamiaje i18n), F2 (dominio, formatos y workspace), F3 (búsqueda bilingüe, contexto y ledger puro), F4 (gobernanza: casos de uso y `check`), F5 (adaptador CLI), F6 (adaptador MCP-first), F7 (pruebas de contrato, integridad y multi-repo) y F8 (SEA, build y uso real en WSL/Windows) completadas el 2027-01-01. M2 (Alpha usable por chat) validada el 2027-01-01: el propietario delegó la demostración en Research Desk, que verificó CI remoto verde en `0347c05`, binario Linux en WSL sin Node y `.exe` en Windows sin Node, con smoke de CLI y MCP en `es` y `en-US`. F9 (documentación bilingüe y demo) completada: puerta cubierta por decisión explícita del dueño (2027-01-01); la revisión humana de los textos `en-US` y el recorrido independiente de la guía en WSL no se ejecutaron y el dueño los dio por cubiertos. F10 (release v0.1.0 Linux + CI de publicación) completada: release pública [`v0.1.0`](https://github.com/RMRdeveloper/norma-mem/releases/tag/v0.1.0) publicada el 2027-01-01 desde el tag `v0.1.0` (`f755e51`) con `release.yml` (run `53174188464`) y CI (runs `53174181771` en `main` y `53174188431` en el tag) en verde; 5 activos publicados, `SHA256SUMS` y firma Sigstore verificados en carpeta limpia; M3 de `v0.1.0` quedó pendiente en ese momento y fue verificado por el dueño el 2027-01-01. **Estado actual (2027-01-02):** `v0.1.1` es la última release publicada, una release de mantenimiento de la alpha técnica con Linux x64 (Sigstore keyless + `SHA256SUMS`) y Windows x64 `unsigned`. Incluye los tres P0 de integridad (base de propuesta, bloqueo con diario roll-forward y lecturas fail-closed), la alineación del contrato MCP con `REG-MCP-001` y la documentación. F11 (firma Windows con SignPath Foundation) queda en espera temporal por decisión del dueño; M3 (verificación de `v0.1.1` por el usuario) sigue pendiente. La matriz v0.2 está cerrada (8/8 bloques de modelos y 3 deterministas) y **M5 sigue NO-GO** para v0.1 y v0.2 por fallos duros de modelos (Muse en seguridad en v0.1; en v0.2 ambos modelos en lenguaje con `semantic_fidelity=0`). Resultados, auditoría y límites: [docs/validacion-v0.1.md](validacion-v0.1.md).

> **Este es el RoadMap a seguir para construir Norma.** Las fases se ejecutan en orden de dependencias; cada una tiene tareas, entregables y una puerta de salida que debe cumplirse antes de pasar a la siguiente. El documento 08 define los criterios y umbrales de aceptación; el [documento 13](13-benchmarks-y-evaluaciones.md) define el protocolo operativo de benchmarks y evaluaciones; este documento define **cómo y en qué orden se construye** (gobernanza en ADR-021).

## 1. Definición de éxito de v0.1

Norma v0.1 está terminada cuando una persona en WSL puede, **sin escribir comandos en una terminal**:

1. Instalar el binario y conectar el MCP de su LLM en la carpeta de un proyecto único **o de una carpeta con varios repos**.
2. Pedir en español o en inglés US (`es` / `en-US`) que inicialice la memoria y trabajar desde el chat.
3. Crear, revisar con diff, aprobar y rechazar reglas; actualizarlas, deprecarlas, relacionarlas (`relations`) y verificarlas con `check`.
4. Obtener contexto de negocio fiable (`context`/`search`) para sus agentes de código, en ambos idiomas.
5. Disponer de una release pública Linux/WSL firmada con Sigstore y `SHA256SUMS`, y del `.exe` de Windows publicado (firmado con SignPath Foundation cuando se apruebe la solicitud; mientras tanto, sin firmar y etiquetado).
6. Todo con coste operativo **USD 0**, licencia Apache-2.0, sin base de datos, sin nube y sin Electron/Chromium.

La validación cuantitativa (benchmark de búsqueda y de acatamiento, evaluaciones de herramientas MCP y lenguaje de negocio con modelos débiles, integridad inducida y prueba de fluidez MCP-first y multi-repo) está en el documento 08; su protocolo operativo, en el documento 13.

## 2. Alcance congelado de v0.1

| Incluido en v0.1 | Fuera de v0.1 (backlog posterior) |
|---|---|
| TypeScript + Node SEA; binarios Linux x64 (WSL) y Windows x64 | macOS, Linux arm64 |
| MCP-first: 11 herramientas en total (10 en workspace; `norma_init_project` solo sin workspace), perfiles `full`/`--no-approve`/`--read-only`, `review_token` + `confirm: true` | *Elicitation* MCP (evaluada en v0.1.1, no implementada), herramientas de configuración |
| CLI equivalente completa (init, check, search, show, list, context, propose, review, approve, reject, mcp) | UI web/escritorio, TUI |
| Workspace único y multi-repo; un canon/ledger por workspace | Capas por repo (overlay), agregación de workspaces no relacionados |
| Reglas/propuestas en Markdown; `relations` tipadas (6 tipos) y `tags`/`scope` | Consultas de grafo (`graph`/`neighbors`), visualización, emparejador semántico |
| Aprobación humana por MCP (compuerta de revisión previa con `review_token` + confirmación) y CLI; ledger hash chain; `check` | RBAC, autenticación local, firma criptográfica del ledger |
| Búsqueda léxica ES + en-US; sinónimos básicos por etiquetas | Embeddings, LLM propio, traducción automática de reglas |
| **Multi-idioma `es` y `en-US`** en CLI, MCP, plantillas y documentación de usuario | Más locales (pt, fr, es-419), traducción de documentación de arquitectura |
| Firma: Sigstore keyless (Linux) + SignPath Foundation (Windows) | Certificados OV/EV, Azure Artifact Signing |
| Documentación bilingüe de usuario + demo + benchmark | Modo servidor/red, sincronización propia, plugin system |

## 3. Resumen de fases

Estimaciones orientativas para una persona con apoyo de agentes de código; no son compromisos de fecha. La espera de aprobación de SignPath es tiempo calendario externo y no está incluida.

| Fase | Nombre | Esfuerzo | Depende de | Hito |
|---|---|---:|---|---|
| **F0** | Cierre de decisiones y autorización | 0,5 día | — | **M0** |
| **F1** | Repositorio, tooling y andamiaje i18n | 1 día | F0 | |
| **F2** | Dominio, formatos y workspace | 2 días | F1 | |
| **F3** | Búsqueda bilingüe, contexto y ledger puro | 2 días | F2 | |
| **F4** | Gobernanza: casos de uso y `check` | 2 días | F2, F3 | **M1** |
| **F5** | Adaptador CLI | 1 día | F4 | |
| **F6** | Adaptador MCP-first | 2 días | F4 | |
| **F7** | Pruebas de contrato, integridad y multi-repo | 1,5 días | F5, F6 | |
| **F8** | SEA, build y uso real en WSL/Windows | 1 día | F5, F6 | **M2** |
| **F9** | Documentación bilingüe y demo | 1 día | F6, F8 | |
| **F10** | Release v0.1.0 Linux + CI de publicación | 1 día | F7, F8, F9 | **M3** |
| **F11** | Firma Windows con SignPath Foundation | 1 día + espera externa | F10 | **M4** |
| **F12** | Benchmarks, evaluaciones con modelos y validación | 6 días | M2, M3 | **M5** |

**Total orientativo:** ~22 días-persona de trabajo efectivo (≈ 4–5 semanas de un desarrollador; menos en calendario si se paralelan F5/F9 y se usa un agente de código). Rango razonable: 18–28 días-persona.

**Camino crítico:** F0 → F1 → F2 → F3 → F4 → F6 → F7 → F8 → F10 → F11. F5 puede hacerse en paralelo con F6; F9 después de F6/F8; F12 tras M2/M3.

```mermaid
flowchart LR
    F0[F0 Decisiones] --> F1[F1 Repo + i18n]
    F1 --> F2[F2 Dominio + workspace]
    F2 --> F3[F3 Búsqueda + ledger puro]
    F3 --> F4[F4 Gobernanza + check]
    F4 --> F5[F5 CLI]
    F4 --> F6[F6 MCP-first]
    F5 --> F7[F7 Contrato + multi-repo]
    F6 --> F7
    F7 --> F8[F8 SEA + WSL]
    F8 --> F9[F9 Docs ES/en-US + demo]
    F5 -.-> F9
    F8 --> F10[F10 Release Linux]
    F9 --> F10
    F10 --> F11[F11 SignPath Windows]
    F10 --> F12[F12 Benchmarks + evaluaciones]
    F11 -.-> F12
```

## 4. Fases en detalle

### F0 — Cierre de decisiones y autorización (0,5 día) · Hito M0

**Objetivo:** dejar cerradas las decisiones que bloquean la implementación y obtener la orden expresa de empezar.

> **Estado 2027-01-01:** el usuario autorizó implementar la primera fase y fijó las convenciones de tooling y código (commitlint, oxlint estricto con `no-comments`, oxfmt, zod, alias de imports, claves i18n y código en inglés). Se mantienen como decisiones de trabajo los valores propuestos en README y ADR. Quedan pendientes de confirmación expresa el nombre definitivo, la URL/usuario de GitHub y la persona revisora de `en-US`; no bloquean F1–F9.

- [ ] Confirmar nombre definitivo (propuesta: **Norma**; repo/paquete `norma-mem`; binario `norma`).
- [ ] Confirmar que el primer release puede ser Linux/WSL y el `.exe` firmado se añade después (recomendado).
- [ ] Confirmar interpretación de idiomas: **ES = español**, **US = `en-US` (inglés de EE. UU.)**; locale por defecto `es`.
- [ ] Confirmar el vocabulario de `relations` (`depends_on`, `exception_to`, `supersedes`, `refines`, `part_of`, `related_to`).
- [x] Perfil MCP completo por defecto (incluye `norma_approve_proposal`/`norma_reject_proposal` con `review_token` vigente y `confirm: true`) y perfiles restringidos para agentes; el perfil completo solo se usa en el chat de gestión de la persona porque la aprobación es débil (`confirm: true` no prueba identidad).
- [ ] Confirmar límites del esquema (tamaños, 30 relaciones, etc.) y que grafo/capas por repo quedan fuera de v0.1.
- [ ] Confirmar que la documentación de arquitectura puede seguir en español y que README/guía de usuario se publican en ES y en-US.
- [ ] Definir URL/usuario de GitHub para el repositorio público y quién revisará los textos `en-US`.
- [x] **Puerta:** el usuario dice explícitamente "implementa" / autoriza empezar. Hasta entonces no se escribe código.

**Evidencia de salida:** decisiones actualizadas en documentos 08/09 y checklist de esta fase marcada.

### F1 — Repositorio, tooling y andamiaje i18n (1 día)

**Objetivo:** esqueleto compilable, probado y con catálogos de idioma tipados.

- [x] `git init` local en el directorio del repositorio (sin remoto ni push sin autorización); `.gitignore`; `LICENSE` Apache-2.0 presente.
- [x] `package.json` con scripts `bundle`, `typecheck`, `build:sea`, `test`, `check`; dependencias mínimas (SDK MCP, `yaml`, `zod`; dev: esbuild, TypeScript, `@types/node`). Añadidos por indicación del usuario: `lint`/`format`/`format:check`/`commitlint`/`prepare` y devDependencies `oxlint`, `oxfmt`, `eslint-plugin-no-comments`, `@commitlint/cli`, `@commitlint/config-conventional`, `husky`.
- [x] `tsconfig.json` estricto: `strict`, `noUncheckedIndexedAccess`, `noImplicitOverride`, `erasableSyntaxOnly`, `verbatimModuleSyntax`, `allowImportingTsExtensions`, `module`/`moduleResolution: NodeNext`; añadidos `noImplicitReturns`, `noFallthroughCasesInSwitch`, `exactOptionalPropertyTypes`, `skipLibCheck`, `noEmit`. Alias de imports `#core/*` y `#i18n/*` en `package.json#imports`.
- [x] Estructura `src/` y `test/` según documentos 02 y 10.
- [x] `src/i18n/types.ts` (`Locale = "es" | "en-US"`, interfaz `Messages`, claves de catálogo en inglés), `es.ts`, `en-US.ts`, `index.ts` con `resolveLocale`, `getMessages`, `SUPPORTED_LOCALES`, `formatError`; validación del locale con `zod`.
- [x] `src/core/result.ts` (`Result`, `ok`, `err`, `NormaError` con `code` + detalles), `types.ts` base (códigos de error del contrato, motivos, variables de entorno, códigos de salida, `assertNever`).
- [x] `test/helpers.ts` (fixtures, deps fijos, aislamiento de entorno, ejecución del bundle) y pruebas de paridad/resolución de locale, `Result`, sincronía de versión y smoke de CLI (30 pruebas).
- [x] `ci.yml` inicial (formato + lint + typecheck + tests/bundle en Ubuntu y Windows; commitlint en pull_request) en GitHub Actions; sin publicación.

**Puerta:** `npm run typecheck`, `npm test` y `npm run bundle` en verde en Windows y WSL; el bundle responde `--version` en `es` y `en-US`.

**Evidencia (2027-01-01):** `npm run check` en verde en WSL (Node 24.18.0) y Windows (Node 24.11.1): typecheck, `oxlint` (0 errores/avisos), `oxfmt --check`, 30 pruebas y bundle `dist/norma.cjs`. `node dist/norma.cjs --version --lang es|en-US` imprime `norma 0.1.0`; `--help` cambia de idioma; `--lang` inválido sale con código 2.

**Desviaciones de F1:** se adelantaron el catálogo de errores y `formatError` (previstos en F4) para que la CLI mínima produzca errores localizados; `scripts/build-sea.mjs` es un esqueleto con mensaje claro hasta F8; `test/helpers.ts` incluye reloj fijo pero `Deps` completo llega en F2; se añadieron las herramientas pedidas por el usuario (oxlint, oxfmt, commitlint, husky, alias de imports, zod y código/claves en inglés).

### F2 — Dominio, formatos y workspace (2 días)

**Objetivo:** modelo de datos completo, validado y persistido de forma atómica, con resolución de workspace único/multi-repo y locale.

- [x] `types.ts`: IDs branded (`RuleId`, `ProposalId`), `RelationType`, `ProposalKind/Status`, `IssueCode`, `ErrorCode`, límites y vocabularios como tablas `as const`.
- [x] `frontmatter.ts`: parseo/serialización Markdown + YAML con normalización LF/BOM.
- [x] `rules.ts`: esquemas de regla y propuesta, validación (campos, tamaños, IDs, `relations`: vocabulario, destinos, sin autorreferencias/duplicados, máx. 30), serialización canónica con orden fijo.
- [x] `diff.ts`: diff de líneas determinista para `review`.
- [x] `config.ts`: resolución de la raíz del workspace subiendo directorios desde `--root`/`NORMA_ROOT`/`cwd` (gana la más cercana); `init` idempotente con `--no-agents` y `--lang`; `config.json` con `schema_version` y `locale`; plantillas `AGENTS.md` y `norma/README.md` en ES/en-US.
- [x] `store.ts`: única puerta a `norma/` (excepto `config.ts`): `loadSnapshot`, creación exclusiva de propuestas (`wx`), escritura atómica de reglas/propuestas (tmp + rename), lectura/anexado del ledger; `nextProposalId` delega aquí.
- [x] `deps.ts`: `Deps` (reloj, ID de propuesta) con `defaultDeps` e inyección para pruebas.
- [x] Pruebas unitarias: validación/serialización de reglas y propuestas, relaciones, diff, resolución de workspace (proyecto único, carpeta madre con repos, repo hijo, `--root`, workspace anidado), `init` en ambos idiomas, locale en config y precedencia.

**Puerta:** pruebas de dominio y workspace en verde; `grep` confirma que `node:fs` solo aparece en `config.ts`, `store.ts`, scripts y pruebas; cambiar el locale no altera reglas ni hashes.

**Evidencia (2027-01-01):** `npm run check` en verde en WSL (Node 24.18.0): typecheck, `oxlint` (0 errores/avisos), `oxfmt --check`, 99 pruebas y bundle `dist/norma.cjs`. El test de arquitectura confirma que `node:fs` solo se importa en `src/core/config.ts` y `src/core/store.ts` dentro de `src/`; el test de invariancia comprueba que cambiar `config.locale` deja intactos bytes, serialización y SHA-256 de la regla. Las pruebas cubren proyecto único, multi-repo, repo hijo, workspace anidado, `--root`/`NORMA_ROOT` (incluido un `--root` que apunta a un archivo), `init` idempotente y bilingüe, `--no-agents`, store atómico/exclusivo, `updateWorkspaceLocale`, campos desconocidos `__proto__`, precedencia de locale y diff acotado en memoria para cuerpos grandes.

**Desviaciones de F2:** para cumplir `max-lines`/`max-lines-per-function` de oxlint sin relajar el lint, `rules.ts` es una fachada pública y la lógica de dominio se reparte en `validation.ts`, `ids.ts`, `relations.ts`, `rule-document.ts`, `proposal-document.ts` y `proposal-format.ts`; el render de hunks vive en `diff-format.ts` y `diff.ts` conserva el algoritmo y la API pública. `initWorkspace` recibe `templates` inyectadas desde `getMessages(locale).templates` para mantener el núcleo sin importar `i18n/`; el caso de uso compartido/adaptador resolverá el locale en F4–F6. Se añadió `updateWorkspaceLocale` en `config.ts` para que F6 actualice solo `config.locale` sin meter E/S en el adaptador MCP. Se adelantaron en los catálogos los mensajes estructurados de configuración, validación y relaciones, y se añadió `Messages.templates`. El diff usa etiquetas `a`/`b` por defecto y admite etiquetas localizadas para el adaptador de revisión; si la traza de Myers supera 8 millones de celdas cae a un reemplazo completo determinista para acotar memoria.

### F3 — Búsqueda bilingüe, contexto y ledger puro (2 días)

**Objetivo:** recuperación léxica ES/en-US, render de contexto localizado y matemática del ledger.

- [x] `text.ts`: normalización (minúsculas, NFD sin diacríticos), tokenización, palabras vacías ES y EN, reducción simple de plural en ambos idiomas, snippets.
- [x] `search.ts`: pesos por campo (title 4, tags 3.5, id 3, scope 2.5, body 1), prefijo 0.6, TF saturado, cobertura, orden determinista; excluir deprecadas por defecto.
- [x] `context.ts`: selección con el mismo motor y render Markdown con cabeceras localizadas (ES/en-US) y mensaje `not_found` accionable.
- [x] `ledger.ts`: construcción de entradas en orden fijo, `sha256`, génesis de 64 ceros, cadena `prev_hash`/`hash`, verificación pura; `rule_sha256` sobre bytes exactos.
- [x] Pruebas: ranking y snippets con consultas ES y EN (acentos, plurales, palabras vacías); contexto en ambos locales sin traducir el cuerpo de las reglas; hashes reproducibles con entradas conocidas; verificación detecta manipulación.

**Puerta:** pruebas verdes; el mismo corpus responde correctamente en ES y en-US con los criterios de la sección 2 del documento 08 (prueba preliminar con corpus pequeño).

**Evidencia (2027-01-01):** `npm run check` en verde en WSL (Node 24.18.0): `typecheck`, `oxlint` (0 errores/avisos), `oxfmt --check`, 170 pruebas y bundle `dist/norma.cjs`. `test/preliminary-benchmark.test.ts` ejecuta un corpus pequeño de 16 reglas (8 ES + 8 EN en dominios espejo, con etiquetas, ámbito y relaciones) y 19 consultas por idioma (5 literales, 5 parafraseadas, 4 ambiguas y 5 sin respuesta; 38 en total): Top-1 14/14 y Top-3 14/14 (100 %) en `es` y `en-US`, abstención 5/5 (100 %) en ambos, estabilidad ante repetición y corpus invertido, y presupuesto de latencia < 1 s verificado con 100 reglas; métrica cruzada informativa ES→EN 4/14 y EN→ES 8/14. `test/ledger.test.ts` (12 pruebas) cubre vectores SHA-256 conocidos, líneas canónicas `approve`/`reject` con hashes hardcodeados, `rule_sha256` sobre bytes UTF-8 exactos, cadena `prev_hash`/`hash` y detección de manipulación (`ledger_hash`, `ledger_secuencia`, `ledger_encadenamiento`, `ledger_json`, `ledger_campos`). `test/text.test.ts`, `test/search.test.ts`, `test/context.test.ts` y `test/i18n.test.ts` cubren normalización, plurales ES/EN, palabras vacías, pesos, TF, cobertura, prefijo, deprecadas, snippets, contexto en ambos idiomas sin traducir cuerpos y mensajes `not_found`. `test/architecture.test.ts` confirma que `core/` no importa `#i18n/` en ninguna forma, que el layout se comparte desde `core/layout.ts` y que los módulos puros no dependen de `store`/`config`/`deps`/`i18n`/`node:fs`/`node:path`.

**Desviaciones de F3:**

- Para cumplir `max-lines` sin relajar el lint, las listas de palabras vacías viven en `src/core/stopwords.ts` (reexportadas por `text.ts`) y el ledger se reparte en `ledger.ts` (fachada pública), `ledger-format.ts` (constantes, tipos, `sha256Hex`, hash canónico y serialización), `ledger-validate.ts` (`buildLedgerEntry`, `parseLedgerEntry`/`parseLedgerLine`, validación de campos) y `ledger-verify.ts` (`verifyLedgerLines`/`verifyLedger`). `test/ledger.test.ts` usa los datos y builders de `test/ledger-fixtures.ts` por el mismo límite de líneas.
- La reducción de plural implementada es determinista e independiente del idioma: `-ies` → `-y`; `-es` tras `ion`, `ss`, `us` largo, `x`, `z`, `ch` o `sh`; en el resto `-s` final si longitud > 4 y no termina en `ss`. El algoritmo exacto (agregación por campo con mayor peso de coincidencia y TF sumado, ventana de snippet de 180 caracteres y abstención sin umbral de puntuación) queda documentado en el documento 04, sección 2.4, y en el documento 11, sección 5.
- El puerto de mensajes de contexto y búsqueda vive en el núcleo (`src/core/messages.ts`: `ContextMessages`, `SearchMessages`); `src/core/context.ts` recibe `ContextMessages` directamente y ningún módulo de `core/` importa `#i18n/` (ni siquiera como tipo). Los catálogos `es`/`en-US` implementan sendos puertos en `Messages.context` y `Messages.search`. `test/architecture.test.ts` prohíbe importaciones de `#i18n/` desde `core/` sin allowlist.
- El layout del workspace (`norma/`, `config.json`, `rules/`, `proposals/`, `ledger.jsonl`, `AGENTS.md`) se define una sola vez en `src/core/layout.ts`; `config.ts` lo usa para `workspacePaths` y `ids.ts` deriva `ruleRelativePath` de `RULES_RELATIVE_DIR` (reexportado por `rules.ts`).
- `context.ts` es capa de aplicación: `buildContext` carga el snapshot mediante `store.loadSnapshot`; las funciones puras `selectContextRules`, `renderContextMarkdown` y `buildContextFromRules` quedan expuestas para pruebas y adaptadores. `context` considera solo reglas activas y muestra `—` cuando faltan etiquetas o ámbito.
- La prueba preliminar de F3 se ejecuta sobre el núcleo (`searchRules` y `buildContextFromRules`) porque los comandos CLI y las herramientas MCP no existen hasta F5–F6; F12 mantendrá la validación completa de 40 consultas por idioma con el binario real. El corpus, las consultas y los resultados medidos quedan versionados en `test/preliminary-benchmark.ts`.
- No se añadieron dependencias, comandos CLI, herramientas MCP, casos de uso de gobernanza ni `check` (F4–F6 permanecen pendientes).

### F4 — Gobernanza: casos de uso y `check` (2 días) · Hito M1

**Objetivo:** ciclo de vida completo de propuestas y verificación de integridad, independiente de los adaptadores.

- [x] `proposals.ts`: `createProposal`, `listProposals`, `reviewProposal` (con `current_body` y `diff` en update), `approveProposal` (orden: regla → ledger → propuesta; merge de campos y `relations`: omitir conserva, `[]` limpia), `rejectProposal`; todas devuelven `Result`.
- [x] Validaciones: `create` (ID libre, sin duplicado pendiente, título/owner/cuerpo, destinos de relaciones existentes), `update` (regla activa, cambio real, relaciones válidas), `deprecate` (regla activa, conserva relaciones).
- [x] Caso de uso `init` compartido y `resolveLocale` aplicado.
- [x] `check.ts`: todos los códigos del documento 03 (config, reglas, propuestas, ledger, relaciones, deriva) con severidad; `CheckReport` con `stats`.
- [x] Pruebas: crear/actualizar/deprecar con y sin relaciones; aprobar/rechazar; propuesta no pendiente; conflicto de ID; ledger inválido; **cada código de `check` inducido**; invariantes I1–I9; hashes/archivos idénticos en `es` y `en-US`.

**Puerta (M1 — Núcleo confiable):** todas las pruebas de dominio, casos de uso y `check` en verde; ninguna lógica de negocio depende de CLI/MCP.

**Evidencia (2027-01-01):** `npm run check` en verde en WSL (Node 24.18.0): `typecheck`, `oxlint` (0 errores/avisos), `oxfmt --check`, 261 pruebas y bundle `dist/norma.cjs`. Los casos de uso `proposals.ts` (crear, listar, revisar, aprobar, rechazar) y `check.ts` (`runCheck`) se ejercitan directamente sobre workspaces temporales reales con `Deps` inyectadas: creación `create`/`update`/`deprecate` con y sin relaciones, merge de campos y limpieza con `relations: []`, aprobación con orden regla → ledger → propuesta, rechazo con ledger → propuesta, propuesta no pendiente, conflicto de ID y de archivo de propuesta, `ledger_invalido` sin escrituras, y deriva detectada. Las pruebas inducen los 23 códigos de `check` (config, reglas, propuestas, ledger, relaciones y deriva) y comprueban severidad, `file`, parámetros y `stats`; cubren además I1–I9 y verifican que un mismo flujo de gobernanza produce bytes y hashes idénticos en workspaces `es` y `en-US`. `test/i18n-f4.test.ts` valida `formatIssue`/`formatIssueMessage`, los nuevos motivos de error y la paridad de catálogos; `test/init-usecase.test.ts` cubre `initProject` nuevo/idempotente, precedencia de locale, aviso de `NORMA_LANG` inválido, actualización de solo `config.locale` y config inválida. La arquitectura se comprueba en `test/architecture.test.ts`: `core/` sigue sin importar `#i18n/` ni `node:fs`.

**Desviaciones de F4:**

- Para respetar `max-lines`/`max-lines-per-function` sin relajar el lint, `proposals.ts` es la fachada pública y la lógica vive en `proposal-create.ts`, `proposal-review.ts`, `proposal-approve.ts`, `proposal-reject.ts`, `proposal-shared.ts` y `proposals-types.ts`; la construcción pura de reglas y el merge de campos viven en `rule-build.ts` (`buildRuleFromProposal`, `hasEffectiveChanges`). `check.ts` es el orquestador y delega en `check-report.ts`, `check-rules.ts`, `check-proposals.ts`, `check-ledger.ts`, `check-relations.ts`, `check-approvals.ts`, `check-decisions.ts` y `check-pending.ts`.
- `resolveLocale` se movió como módulo puro a `src/core/locale.ts` (con `isLocale`, `DEFAULT_LOCALE` y los tipos de aviso) y `src/i18n/index.ts` lo reexporta para conservar la API pública. Así el caso de uso compartido `src/core/init.ts` aplica la precedencia `--lang` > `NORMA_LANG` > `config.locale` > `es` sin que `core/` importe `#i18n/`; las plantillas entran como puerto `templatesFor(locale)`. `initProject` distingue la semántica de la CLI (`updateLocaleOnExisting: false`, no sobrescribe `config.json`) de `norma_init_project` con `locale` explícito (`true`, actualiza solo `config.locale`), y devuelve `created`/`existing`/`agentsUpdated`, `locale`, `activeLocale`, `localeSource`, `localeChanged` y `warning`.
- Los catálogos se dividieron para respetar `max-lines`: `es-errors.ts` y `en-US-errors.ts` contienen el catálogo de errores; `es.ts` y `en-US.ts` ensamblan errores, `issues`, `issueLevels`, CLI, plantillas, contexto y búsqueda. Se añadieron `Messages.issues`, `Messages.issueLevels`, `formatIssueMessage(locale, issue)` y `formatIssue(locale, issue)`; los issues del núcleo son `{ code, severity, params, file?, line? }`.
- Motivos estructurados nuevos sin cambiar códigos del contrato: `validacion` con `rule_not_found`, `rule_not_active` y `no_changes` para precondiciones de `update`/`deprecate` y cambios nulos; `conflicto_id` con `reason` `rule_exists`, `pending_duplicate` o `file_exists`. `check` reporta como `decision_sin_propuesta` las entradas duplicadas (`duplicate`), las que no coinciden con el tipo/regla de la propuesta (`content_mismatch`) y las que no coinciden con su estado (`status_mismatch`); el resto de códigos y parámetros sigue el documento 03.
- `stats.rules` y `stats.proposals` cuentan archivos `.md` presentes (incluidos los inválidos), mientras `active`/`deprecated`/`pending` cuentan solo reglas propuestas válidas parseables y `ledger_entries` solo líneas parseables. `check` no modifica archivos y no depende de CLI/MCP.
- No se añadieron dependencias, comandos CLI ni herramientas MCP: F5 y F6 siguen pendientes.

### F5 — Adaptador CLI (1 día)

**Objetivo:** todos los comandos del contrato con salida humana/JSON, códigos de salida e i18n.

- [x] Parser de flags con opciones globales `--root`, `--lang`, `--json`, `--help`, `--version`; comando desconocido/flag inválido → exit `2`.
- [x] Comandos: `init`, `check`, `search`, `show`, `list`, `context`, `propose` (`--relation`, `--clear-relations`, `--body-file`, stdin), `review`, `approve --by`, `reject --by --reason`, `mcp`, `help`.
- [x] Mapeo de `Result`/errores a `Error [codigo]: mensaje` por stderr y códigos de salida; `--json` con claves estables y mensajes localizados.
- [x] Ayuda y mensajes en `es` y `en-US`; `init --lang`; locale por variable/flag.
- [x] Pruebas de contrato CLI: flujo completo en ambos idiomas, JSON válido, exit codes, stdin, errores de uso.

**Puerta:** pruebas CLI verdes sobre el bundle; ningún literal de usuario queda fuera de los catálogos.

**Evidencia (2027-01-01):** `npm run check` en verde en WSL (Node 24.18.0): `typecheck`, `oxlint` (0 errores/avisos), `oxfmt --check`, 299 pruebas (33 nuevas de contrato CLI) y bundle `dist/norma.cjs`. Los comandos `init`, `check`, `search`, `show`, `list`, `context`, `propose`, `review`, `approve`, `reject`, `help`, `--help` y `--version` funcionan sobre el bundle en `es` y `en-US`; `mcp` reconoce sus opciones y ayuda, pendiente del servidor en F6. Las pruebas CLI (`test/cli-*.test.ts` y `test/cli-helpers.ts`) cubren el flujo completo en ambos idiomas con bytes de reglas idénticos, altas/actualizaciones/deprecaciones/rechazos con relaciones preservadas, reemplazadas y limpiadas, diff localizado, `check` limpio/avisos/deriva inducida/`config_invalida`, `show --raw`/`--json`, `search`/`context` con `not_found` y límites, `list` y `review` con filtros, stdin implícito, `--body-file` y `-`, normalización de etiquetas y ámbito, resolución de autor, `--rule-id`, `--root`/`NORMA_ROOT`/subcarpetas, precedencia de locale con aviso por `NORMA_LANG` inválido, paridad de claves JSON entre idiomas, errores de uso 2 (incluidos conflictos) y errores funcionales 1 sin escrituras parciales. `src/cli/` no contiene literales de usuario ni importa `node:fs`; los catálogos `es`/`en-US` pasan el typecheck de paridad.

**Desviaciones de F5:**

- Para respetar `max-lines`/`max-lines-per-function` sin relajar el lint, `src/cli.ts` queda como entrada mínima y el adaptador se reparte en `src/cli/` (`args.ts`, `options.ts`, `limits.ts`, `usage.ts`, `usage-validation.ts`, `option-values.ts`, `session.ts`, `views.ts` y `commands/{init,check,query,propose,review,decide,mcp,help}.ts`); se añadió el alias `#cli/*` en `package.json#imports`. `src/cli/` no importa `node:fs`: `--body-file` lee mediante `readExternalTextFile` añadido a `core/store.ts` y `--raw` usa `listRuleFiles`/`parseRule`.
- Las constantes del contrato CLI (`CLI_OPTIONS`, `CLI_COMMAND_NAMES`, `USAGE_REASONS`, `CliCommandName`, `UsageReason`) viven en el módulo puro `src/core/cli-contract.ts` y se reexportan desde `core/types.ts` para mantener el límite de líneas de este último; `ERROR_REASONS` se movió a `src/core/reasons.ts` para compartir el motivo `invalid_locale` sin duplicarlo. Se añadieron los motivos de uso `missing_required_option`, `missing_argument`, `invalid_option_value` y `conflicting_options` con mensajes localizados; las validaciones de uso se resuelven antes de buscar el workspace para que salgan con código 2 aunque no exista proyecto.
- `norma mcp` se registra con sus opciones (`--no-approve`, `--read-only`, `--root`, `--lang`), ayuda y validación de conflictos, pero todavía no arranca un servidor: imprime por stderr un aviso localizado de que llega en la fase 6 y sale con 1. El servidor MCP, sus 11 herramientas y sus perfiles siguen siendo F6.
- Donde el documento 04 no fijaba una forma JSON exacta: `list --json` devuelve `{ total, rules }` con resúmenes de regla (mismos campos que `norma_list_rules` MCP); `review --json` sin ID devuelve un array de resúmenes de propuesta y con ID devuelve los campos de la propuesta en primer nivel más `current_body`/`diff` cuando aplican; `context --json` devuelve cada regla completa (incluido `path`) más `score`; `show --json` incluye siempre `source` (`null` si falta) y `relations` como array; `check --json` devuelve issues con `{ code, message, file? }` (sin `line`/`params`) y `stats` con `ledger_entries`. Los textos legibles y las etiquetas de diff (`actual`/`propuesto`, `current`/`proposed`) salen de los catálogos.
- `--body` y `--body-file` son mutuamente excluyentes (error de uso 2); sin ninguno de los dos y con stdin no interactivo se lee stdin, y si no, el cuerpo queda vacío para que lo valide el caso de uso. Un `--body-file` ilegible devuelve `validacion` (código 1) con detalle localizado. `--clear-relations` con `--relation`, `--raw` con `--json` y `--no-approve` con `--read-only` son conflictos de uso (código 2). `--tags`/`--scope` se separan por coma y los normaliza el núcleo; el autor por defecto se resuelve con `resolveAuthor` del núcleo.
- Los catálogos se dividieron en `src/i18n/{es,en-US}-cli.ts`, `{es,en-US}-cli-format.ts`, `{es,en-US}-cli-help.ts`, `{es,en-US}-cli-render.ts` y `{es,en-US}-cli-review.ts` para respetar `max-lines` y compartir la etiqueta de estado y el formato de listas dentro de cada locale; `Messages.cli` incorpora ayuda general y por comando, avisos y renderizado de cada comando. No se añadieron dependencias.

### F6 — Adaptador MCP-first (2 días)

**Objetivo:** que la persona gestione todo desde el chat de su LLM, sin CLI, en ES y en-US.

- [x] Servidor stdio con nombre `norma`, versión y instrucciones localizadas; sin escrituras en `stdout` (solo protocolo; diagnósticos por `stderr`).
- [x] Registro declarativo de las **11 herramientas**: `norma_init_project`, `norma_context`, `norma_search_rules`, `norma_get_rule`, `norma_list_rules`, `norma_propose_change`, `norma_review_proposal`, `norma_list_proposals`, `norma_approve_proposal`, `norma_reject_proposal`, `norma_check` (alineadas en v0.1.1 con `REG-MCP-001`; el orden vigente de `tools/list` está en docs/04).
- [x] Perfiles vigentes tras la alineación v0.1.1: `full` (10 en workspace y solo `norma_init_project` sin workspace; por defecto), `--no-approve` (8: sin `norma_approve_proposal`, `norma_reject_proposal` ni `norma_init_project`), `--read-only` (7: sin `norma_propose_change` ni las anteriores); `tools/list` determinista y coherente con el perfil.
- [x] `norma_approve_proposal`/`norma_reject_proposal`: validación `confirm === true` (`z.literal(true)`; si no, `isError` `confirmacion_requerida` sin escribir) y `review_token` obligatorio ligado a propuesta y versión (`revision_requerida` si falta o cambia la propuesta o la regla; sin escribir); `approved_by`/`rejected_by` desde la persona; `next_steps` en `norma_review_proposal`; `norma_review_proposal` devuelve diff y `review_token`.
- [x] `norma_init_project` con `locale?`: modo sin inicializar (solo esta herramienta visible en el perfil completo), creación y paso a modo normal **en la misma sesión sin reiniciar** y se oculta después; en workspace existente, si se invoca en el perfil completo, `locale` actualiza solo `config.locale`; cambio de locale con `notifications/tools/list_changed` si aplica.
- [x] Resolución de workspace por llamada (sin caché): detecta `norma/` al subir desde repos hijos; `--root`/`NORMA_ROOT`; `sin_proyecto` con mensaje accionable para el resto de herramientas.
- [x] Mapeo centralizado `Result`/`NormaError` → `isError` accionable (campo, herramienta y ejemplo JSON; sin trazas); `norma_check` devuelve reporte normal (`isError: false`); `not_found` amigable en `norma_search_rules`/`norma_context`.
- [x] Pruebas con el cliente MCP oficial: `tools/list` por perfil y orden; ciclo completo solo por MCP (`norma_init_project` → `norma_propose_change` → `norma_list_proposals` → `norma_review_proposal` → `norma_approve_proposal` → `norma_context`/`norma_check`) con `review_token`; `norma_reject_proposal`; `confirm` ausente/false; token ausente/caducado; `norma_init_project` en sesión sin proyecto; `--root`; descripciones, esquemas, anotaciones y mensajes en ES y en-US; claves JSON idénticas entre idiomas. Ampliado en la alineación v0.1.1 con `test/mcp-contract-reg-mcp-001.test.ts`, `test/mcp-actionable-errors.test.ts` y pasos de token.

**Puerta:** pruebas MCP verdes; prueba manual del flujo conversacional con al menos un cliente real (OpenCode, Claude Code o Codex) en ES; en-US verificado por pruebas.

**Evidencia histórica de F6 (2027-01-01; contrato anterior a la alineación v0.1.1):** `npm run check` en verde en WSL (Node 24.18.0): `typecheck`, `oxlint` (0 errores/avisos), `oxfmt --check`, 318 pruebas (19 nuevas: 16 MCP con el cliente oficial del SDK sobre el bundle, 2 de arquitectura y 1 de paridad de catálogos MCP) y bundle `dist/norma.cjs`. El servidor se prueba por stdio contra `dist/norma.cjs mcp` en `es` y `en-US`: perfiles `full` (11)/`--no-approve` (8)/`--read-only` (7), rechazo de herramientas ocultas o desconocidas con `herramienta_no_disponible`, `tools/list` sin proyecto limitado a `norma_init_project`, creación y paso a modo normal en la misma sesión, actualización de solo `config.locale` con `notifications/tools/list_changed`, precedencia `--lang` > `NORMA_LANG` > `config.locale` > `es`, resolución por llamada desde repos hijos/`--root`/`NORMA_ROOT`, detección de inicialización externa sin reiniciar, `agents: false`, `config.json` corrupto (`check` devuelve informe normal con `config_invalida`; el resto `isError`), `norma_propose_change` create/update/deprecate (incluido autor por entorno y metadatos ignorados en deprecate), `norma_review_proposal` con diff localizado y `next_steps`, `norma_approve_proposal`/`norma_reject_proposal` con `confirm` ausente/false sin escribir, rechazo y `check` final. El flujo completo produce claves JSON idénticas entre idiomas y bytes idénticos de la regla canónica. **Prueba manual:** OpenCode v2.6.7 real en un workspace temporal en español con el servidor `norma mcp` del bundle: primer turno conversacional `norma_init_project` → `norma_propose_change` → `norma_review_proposal` (mostró resumen/diff y pidió confirmación sin aprobar); segundo turno «Sí, apruébala como Ana Pérez» → `norma_approve_proposal` con `confirm: true` → `check`; el workspace quedó con `norma/config.json` en `es`, regla `REG-DESC-001` v1 activa, propuesta `P-0001` aprobada, ledger `seq 1` y `norma check --json` con `ok: true` y 0 errores/avisos.

**Desviaciones de F6:**

- Para respetar `max-lines`/`max-lines-per-function` y mantener el adaptador delgado, el contrato puro de herramientas/perfiles/límites vive en `src/core/mcp-contract.ts`; `src/mcp.ts` es el punto de entrada que crea el servidor y el transporte stdio; la lógica del adaptador se reparte en `src/mcp/{types,workspace,errors,views,schemas,definition,registry}.ts` y `src/mcp/tools/{init,query,proposals,decisions,index}.ts`; se añadió el alias `#mcp/*` en `package.json`. Los catálogos MCP viven en `src/i18n/{mcp-types,es-mcp,en-US-mcp}.ts` e implementan `Messages.mcp`; se retiró `mcpPending` de los catálogos CLI.
- Se usa el `Server` de bajo nivel del SDK oficial con manejadores explícitos `tools/list` y `tools/call` (en vez de `McpServer` de alto nivel) para decidir la visibilidad dinámica por perfil y estado del workspace, responder `sin_proyecto`/`herramienta_no_disponible` con códigos estables y permitir que `confirm` ausente llegue al handler y produzca `confirmacion_requerida` en lugar de un error genérico de esquema. Los esquemas de entrada son `zod` y se publican con `z.toJSONSchema({ io: "input" })`; los errores de esquema se mapean a `validacion` salvo `relations`, que conserva los códigos de relación.
- En el perfil completo sin proyecto, `tools/list` expone solo `norma_init_project` y el resto de herramientas responde `sin_proyecto`; con workspace, `tools/list` muestra las 10 herramientas en orden determinista y oculta `norma_init_project`. En `--no-approve`/`--read-only` sin proyecto se mantienen listadas las 8/7 herramientas del perfil y todas responden `sin_proyecto` (esos perfiles no exponen `norma_init_project`). Las herramientas ocultas o desconocidas responden `isError` accionable con `herramienta_no_disponible`, el perfil activo y un ejemplo, y no escriben.
- `norma_init_project` añade `locale` (locale activo resultante) a la salida JSON de 3.1 y devuelve `message` en ese locale; emite `notifications/tools/list_changed` cuando cambia el locale activo o el conjunto visible de herramientas. Si `--lang`/`NORMA_LANG` fija el locale activo, mantiene la precedencia del documento 11 y actualiza solo `config.locale` sin cambiar el idioma activo del proceso. Para compartir la raíz de inicio sin duplicar lógica se exportó `resolveStartDirectory` desde `src/core/config.ts`.
- Formas donde el contrato no detallaba subclaves: `norma_get_rule` devuelve `meta` con los metadatos de la regla (`source: null` si falta), `body` y `path`; `norma_search_rules` devuelve solo las claves de la tabla 3 y añade `message` únicamente si `not_found`; los resúmenes de `norma_list_proposals` incluyen solo los campos listados en 3.6 (`decided_by` y `decision_note` si existen; `decided_at` se ve en `norma_review_proposal`); `norma_review_proposal` devuelve `proposal` completo en snake_case, `review_token`, `current_rule` con `id`/`version`/`status`/`body`, `diff` solo en `update` y `next_steps` localizados. `norma_propose_change` con `kind: "deprecate"` ignora también los campos de metadatos (`title`, `owner`, `tags`, `scope`, `relations`, `source`) por equivalencia con la CLI.
- El mensaje localizado de `sin_proyecto` menciona `norma init`, `norma_init_project` y `--root`; la prueba CLI de `mcp` se actualizó para comprobar arranque/cierre limpio con `stdin` cerrado en lugar del aviso provisional de F5. `src/cli/commands/mcp.ts` importa únicamente `runMcpServer` de `src/mcp.ts` como raíz de composición para lanzar `norma mcp`; `src/mcp/` no importa `#cli/` ni `node:fs` (comprobado por `test/architecture.test.ts`). No se añadieron dependencias nuevas y F7 sigue pendiente.

### Alineación v0.1.1 con `REG-MCP-001` y `REG-PROP-001` (Parte 2 de 3, 2027-01-01)

- Nombres `norma_*` estables en ambos idiomas, orden determinista de `tools/list`, visibilidad de `norma_init_project` solo sin workspace y perfiles `full`/`--no-approve`/`--read-only` sin cambiar el perfil por defecto.
- Esquemas `z.strictObject` con `additionalProperties: false`, descripciones localizadas en todas las propiedades, `const: true` en `confirm`, `review_token` obligatorio y esquema exacto de `norma_check`.
- Anotaciones MCP precisas, descripciones de 4–6 frases con disparadores, contraste, prerrequisito y ejemplo en `es`/`en-US`, e instrucciones numeradas con la política global.
- Compuerta de revisión previa: `norma_review_proposal` devuelve `review_token` ligado al Markdown canónico de la propuesta y al estado de la regla; `norma_approve_proposal`/`norma_reject_proposal` lo verifican también en el núcleo bajo el bloqueo y responden `revision_requerida` sin escribir si falta o caduca. No sustituye `confirm: true`; la elicitación se evaluó (SDK 1.32.3 expone `elicitInput`) pero no se implementó porque los clientes de prueba no la anuncian.
- Errores MCP accionables (`isError: true`, qué pasó, herramienta siguiente y ejemplo JSON) manteniendo el formato y códigos de la CLI.
- Pruebas nuevas: `test/mcp-contract-reg-mcp-001.test.ts`, `test/mcp-actionable-errors.test.ts`, `test/mcp-review-token-steps.ts`, `test/mcp-errors-decisions.ts` y actualización de suites MCP, e2e, multi-repo, i18n, protocol-smoke y smokes. En F6 esta alineación no declaraba hecha la evaluación con modelos débiles del §7 de `REG-MCP-001`; se ejecutó después en F12 y M5 sigue **NO-GO** (ver [docs/validacion-v0.1.md](validacion-v0.1.md)).
- **Evidencia (2027-01-01, WSL, Node 24.18.0 para el bundle y Node 26.15.1 en caché para el SEA):** `npm run check` en verde (`typecheck`, `oxlint` 0 errores/avisos, `oxfmt --check`, 401 pruebas, 0 fallos), `git diff --check` limpio, `node dist/norma.cjs check --json` con `ok: true` sobre el canon del repositorio (2 reglas activas, 2 propuestas, 2 entradas de ledger; sin `.decision.lock`, `.decision-pending.json` ni temporales), SEA Linux reconstruido con `./scripts/build.sh` y `node scripts/smoke-sea.mjs dist/norma-linux-x64` en verde (CLI y MCP, `es` y `en-US`, sin Node en el `PATH`). El `.exe` de Windows y su smoke no se reejecutaron en este entorno Linux; queda como limitación de esta pasada.

### F7 — Pruebas de contrato, integridad y multi-repo (1,5 días)

**Objetivo:** cerrar los huecos de confianza antes de empaquetar.

- [x] Suite e2e CLI y MCP consolidada; smoke del protocolo (stdout limpio, sin logs contaminantes).
- [x] Multi-repo: workspace en carpeta madre con 3 repos hijos; servidor lanzado dentro de un repo hijo; `--root` desde fuera; workspace anidado (gana el más cercano); dos workspaces no relacionados aislados.
- [x] Integridad inducida: regla alterada, ledger reordenado/borrado/editado, regla sin aprobación, propuesta obsoleta, relación rota/autoref/duplicada, aprobar dos veces.
- [x] i18n: paridad de catálogos, resolución de locale, `--lang` inválido, `config.locale` inválido, `NORMA_LANG` inválido, plantillas en ambos idiomas, claves/códigos idénticos y hashes invariantes.
- [x] Revisión de arquitectura: `node:fs` solo en `config.ts`/`store.ts` (y scripts/pruebas); sin `any`, `enum`, `namespace`; exports nombrados; sin lógica en adaptadores.

**Puerta:** suite completa verde en Windows y Linux; checklist de revisión del documento 10 sin excepciones.

**Evidencia (2027-01-01):** `npm run check` en verde en WSL (Node 24.18.0; 370 pruebas tras los arreglos de revisión) y en Windows (Node 24.11.1, copia temporal nativa con `npm ci`; 365 pruebas antes de esos arreglos): typecheck, `oxlint` (0 errores/avisos), `oxfmt --check`, bundle `dist/norma.cjs` y pruebas indicadas. F7 añadió 33 pruebas (se pasó de 318 a 351 antes de incorporar el árbol las 14 pruebas de la mejora concurrente de avisos de lenguaje en propuestas, commit `abae25f`, con las que el total quedó en 365); los arreglos de revisión añadieron 5 pruebas MCP de títulos heredados (365 → 370, verificadas en WSL). Archivos y cobertura:

- `test/e2e-cli-mcp.test.ts` (+ `e2e-cli-mcp-steps.ts`, `e2e-cli-mcp-types.ts`, `e2e-cli-mcp-guards.ts`): ciclo consolidado entre adaptadores en `es` y `en-US` (init CLI → `norma_propose_change` MCP → `review`/`check` CLI → `norma_approve_proposal` MCP con `review_token` y guardia `confirm` → actualización CLI rechazada por MCP → deprecación CLI aprobada por MCP → consultas y `check` equivalentes); canon final byte a byte idéntico entre locales y ledger encadenado verificado con `verifyLedger`.
- `test/protocol-smoke.test.ts`: smoke del protocolo MCP crudo por stdio (`initialize`, `tools/list`, `tools/call`): stdout solo con frames JSON-RPC, `stderr` vacío y aviso de `NORMA_LANG` inválido únicamente por `stderr`; en CLI, `--json`/`--version` con stdout limpio y avisos/errores solo por `stderr`.
- `test/multi-repo.test.ts` (+ `multi-repo-common.ts`, `multi-repo-sharing-steps.ts`, `multi-repo-isolation-steps.ts`): workspace en carpeta madre con 3 repos hijos (`api`, `web`, `workers`), canon/propuestas/ledger únicos y ausencia de `norma/` en hijos; servidor MCP lanzado dentro de un repo hijo; `--root` desde fuera con CLI y MCP; workspace anidado (gana el más cercano en CLI/MCP y `--root` explícito apunta al padre); dos workspaces no relacionados aislados con CLI y dos sesiones MCP simultáneas.
- `test/integrity-e2e.test.ts`: induce regla alterada, ledger reordenado, línea borrada, entrada editada, regla sin aprobación, propuesta obsoleta, relación rota, autorreferencia y duplicada; CLI `check --json` y MCP `norma_check` coinciden en códigos, mensajes no vacíos y no escriben; aprobar dos veces por CLI y por MCP (con `review_token` la primera vez) devuelve `propuesta_no_pendiente` sin segundo efecto.
- `test/i18n-f7.test.ts` (+ `i18n-f7-steps.ts`, `i18n-f7-flow-steps.ts`): paridad estructural y mapeo completo de códigos de error/issue; plantillas `AGENTS.md`/`norma/README.md`/`config.json` idénticas byte a byte entre `init` CLI e `norma_init_project` MCP en ambos idiomas; `--lang` inválido (CLI y `norma mcp`), `config.locale` inválido y `NORMA_LANG` inválido en CLI/MCP; precedencia de locale en ambos adaptadores; mismas claves/códigos JSON con textos localizados distintos; hashes de reglas, propuestas y ledger invariantes tras lecturas en ambos idiomas y tras cambiar `locale` con `norma_init_project`.
- `test/queries.test.ts`: casos de uso compartidos `listRules` (filtro/orden/límite/total), `getRule` (regla + fuente cruda y `regla_no_encontrada`), `searchWorkspace` y `listAllProposals` (paginación > 50 elementos).
- `test/architecture.test.ts` (+ `architecture-helpers.ts`): 12 pruebas de arquitectura con escáner léxico e imported targets: `node:fs` solo en `config.ts`/`store.ts`; matriz de capas con único punto de composición `src/main.ts`; núcleo puro sin aplicación/infraestructura/i18n; adaptadores sin acceso mutuo ni `node:fs`; sin `any`, `enum`, `namespace`, exports por defecto, casts dobles, `console`, `require` ni supresiones `@ts-*`; tiempo/azar solo desde `deps.ts`; adaptadores delegan consultas/listado en el núcleo.
- `test/mcp-proposal-language-inherited-title.test.ts`: 5 pruebas MCP de los arreglos de revisión: `deprecate` y `update` sin `title` no avisan por el título heredado en `norma_propose_change` ni en `norma_review_proposal`; `body`/`rationale` redactados siguen avisando y un `update` con `title` explícito sigue avisando. Se amplió `test/proposal-language.test.ts` con frases de negocio españolas e inglesas con `clase`, `tabla`, `función`, `columna` y `componente` y sus equivalentes `class`, `table`, `function`, `column` y `component` (singular y plural) como entradas limpias; el total de pruebas no cambia (370 en WSL; 365 verificadas en Windows durante F7).

**Checklist del documento 10 revisado sin excepciones en los commits de F7 (`2508534`, `5d07667`):** lógica de catálogo y paginación en el núcleo (`core/queries.ts`, `listAllProposals`), adaptadores solo traducen y mapean; `node:fs` aislado en `config.ts`/`store.ts`; errores esperados con `Result`/`NormaError` (incluido `regla_no_encontrada` de `getRule`); reloj e IDs inyectados; pruebas nuevas en ambos idiomas para contratos, errores e invariantes; sin dependencias nuevas (`package.json` solo añade el alias exacto `#mcp` y cambia la entrada del bundle a `src/main.ts`; `package-lock.json` intacto); esos commits de F7 no cambian el esquema ni la salida de contrato; la mejora concurrente `abae25f` sí amplía el contrato de forma aditiva y opcional (`language_warnings` en `norma_propose_change`/`norma_review_proposal`, descripciones localizadas en `inputSchema` de `norma_propose_change` y textos nuevos en plantillas/instrucciones), queda documentada en `docs/04` y se sigue aparte, sin revertir; documentación de arquitectura actualizada y sin cambios de formato/contrato que exijan tocar la guía de usuario; textos visibles en catálogos con paridad y claves en inglés; código, tests e identificadores en inglés, sin comentarios, formato `oxfmt` y commits Conventional Commits (`refactor(f7): ...`, `test(f7): ...`).

**Desviaciones de F7:**

- Para eliminar la importación cruzada CLI → MCP sin excepciones se añadió `src/main.ts` como único punto de composición, que solo cablea `src/cli/process.ts` (antes `src/cli.ts`) con `src/mcp.ts`. `src/cli/commands/mcp.ts` recibe la función de arranque `launchMcp` mediante `CliEnvironment`; el alias exacto `#mcp` en `package.json#imports` permite que el punto de composición importe `src/mcp.ts` con el alias del proyecto. El script `bundle` de `package.json` usa `src/main.ts` como entrada; el comportamiento del bundle no cambia.
- Las consultas de catálogo compartidas por CLI y MCP se extrajeron a `src/core/queries.ts` (`searchWorkspace`, `listRules`, `getRule`) y `listAllProposals` se añadió a `src/core/proposal-review.ts` y se reexporta desde `proposals.ts`; la CLI pagina las propuestas y resuelve la raíz de `init` mediante `resolveStartDirectory` del núcleo. Se eliminó la duplicación de ordenación, filtrado, búsqueda y lectura de fuente cruda que existía en ambos adaptadores.
- Se actualizó `docs/10` y `docs/02` para reflejar la tabla de dependencias real (aplicación puede importar `store`/`config`/`deps`; `i18n` importa módulos puros del núcleo y `zod`; punto de composición `src/main.ts`) y los módulos nuevos (`core/queries.ts`, `cli/process.ts`, `main.ts`, `core/proposal-language.ts`).
- En Windows, las pruebas MCP existentes fallaban o colgaban porque registraban la limpieza del workspace temporal antes de cerrar la sesión MCP; Windows bloquea el directorio de trabajo del proceso hijo y `rmSync` lanzaba `EPERM`, impidiendo ejecutar el cierre posterior. Se reordenó el arnés de pruebas para cerrar las sesiones antes de borrar el workspace (sin cambios en producción) y la suite completa queda verde en ambos sistemas.
- No se añadieron dependencias. F8 (SEA, build y uso real en WSL/Windows) sigue pendiente y no se inició.

### F8 — SEA, build y uso real en WSL/Windows (1 día) · Hito M2

**Objetivo:** binarios únicos usables sin Node instalado.

- [x] `scripts/build-sea.mjs`: `npm run bundle` (esbuild CJS minificado) + `node --build-sea` con config (`useCodeCache: true`, `useSnapshot: false`); detectar Node 26 y error claro si falta.
- [x] `scripts/build.sh`: en WSL/Linux descarga Node 26.15.1 Linux en `.cache/` si falta, `npm ci` si no hay `node_modules`, construye `dist/norma-linux-x64`.
- [x] Build Windows con Node 26 (`dist/norma-win-x64.exe`), local y en runner `windows-latest`.
- [x] `ci.yml`: jobs de typecheck/tests + SEA Linux + SEA Windows + smoke de ambos binarios.
- [x] En WSL: instalar `dist/norma-linux-x64` en `~/.local/bin/norma` (si `PATH` lo incluye), ejecutar flujo mínimo en carpeta temporal y conectar MCP; verificar que funciona sin Node en el PATH.
- [x] Medir tiempos de build y tamaño; anotar en `docs/06`.

**Puerta (M2 — Alpha usable por chat):** binario Linux ejecuta todo el flujo en WSL sin Node; `.exe` arranca en Windows; pruebas de binarios en CI verdes.

> **Estado M2 (validada el 2027-01-01):** el propietario delegó la ejecución de la demostración en Research Desk, que verificó CI remoto verde en `0347c05`, el binario Linux en WSL sin Node y el `.exe` en Windows sin Node, con smoke de CLI y MCP en `es` y `en-US`. Con la puerta M2 validada se inició F9 (regla de revisión en cada hito).

**Evidencia (2027-01-01):** `npm run check` en verde en WSL (Node 24.18.0): `typecheck`, `oxlint` (0 errores/avisos), `oxfmt --check`, 370 pruebas existentes (sin pruebas nuevas de `src/` porque F8 no modifica la aplicación) y bundle `dist/norma.cjs` de 917 784 bytes; el mismo `npm run check` también quedó verde en una copia nativa de Windows con Node 24.11.1 (370 pruebas). `ci.yml` parsea como YAML válido con jobs `quality`, `sea-linux` y `sea-windows`. Builds y smoke:

- **Linux/WSL:** `./scripts/build.sh` descarga Node 26.15.1 Linux en `.cache/` si falta (probado desde `.cache/` vacío: descarga + verificación SHA-256 contra `SHASUMS256.txt` + extracción + `npm run bundle` + `node --build-sea`, 13,05 s), ejecuta `npm ci` si no hay `node_modules` y construye `dist/norma-linux-x64` (155 095 608 bytes / 147,9 MiB en la compilación limpia; 0,22 s de bundle y 5,05 s de SEA como mediana en caliente). Con Node 24, `npm run build:sea` sale con código 1 y mensaje claro que pide Node 26 o `./scripts/build.sh`. `node scripts/smoke-sea.mjs dist/norma-linux-x64` y `node scripts/smoke-sea.mjs ~/.local/bin/norma` pasan: CLI y MCP en `es` y `en-US`, con `PATH` vacío para el proceso hijo y comprobación de que `node` no se resuelve. Instalado en `~/.local/bin/norma`; flujo manual en carpeta temporal con `PATH=~/.local/bin:/usr/bin:/bin` (`node: not found`): `--version`, `init --lang es`, `propose`, `review --json`, `approve --by`, `search --json`, `check --json` (`ok: true`, 1 regla activa, 1 propuesta, 1 entrada de ledger) y `norma mcp` por stdio (initialize, tools/list con 11 herramientas, search y check correctos, `mcp_exit=0`).
- **Windows:** compilación local con Node 26.15.1 x64 nativo sobre una copia de trabajo en `%TEMP%\norma-win-build` (`npm ci` + `npm run build:sea`): bundle 0,62 s y SEA 1,49 s de mediana, `dist/norma-win-x64.exe` de 102 080 840 bytes (97,4 MiB; el SHA-256 varía entre compilaciones y se publica el del artefacto construido); `node scripts/smoke-sea.mjs dist/norma-win-x64.exe` ejecutado con Node 26 nativo de Windows pasa CLI y MCP en `es` y `en-US` sin Node en el `PATH` del binario.
- **CI:** `.github/workflows/ci.yml` añade `sea-linux` (ubuntu-latest, Node 26.15.1) y `sea-windows` (windows-latest, Node 26.15.1), ambos con `npm ci`, `npm run build:sea` y `node scripts/smoke-sea.mjs <binario>`; `quality` mantiene formato/lint/typecheck/pruebas/bundle en Ubuntu y Windows con Node 24. No se ejecutó GitHub Actions remoto porque el repositorio aún no existe y no se autoriza push; se validó la sintaxis del workflow y se reprodujeron localmente ambos jobs (incluido Windows nativo).
- **Mediciones:** documentadas en `docs/06` sección 2.4 (tiempos de bundle y SEA, tamaños de `dist/norma.cjs`, `norma-linux-x64` y `norma-win-x64.exe`, y diferencia con el prototipo).

**Desviaciones de F8:**

- Para respetar `max-lines` (300) y `max-lines-per-function` (50) de `oxlint` sin relajar el lint, el smoke se reparte en `scripts/smoke-sea.mjs` (entrada) y `scripts/smoke/{support,cli-flow,mcp-flow}.mjs`; `scripts/build-sea.mjs` y el smoke no tienen comentarios, no usan `console` y pasan `oxlint`/`oxfmt`.
- `scripts/build-sea.mjs` invoca `node --build-sea=.cache/sea-config.json` (la bandera de Node 26 recibe la ruta con `=`), exige Node >= 26 y x64, escribe la config generada en `.cache/sea-config.json` (ignorado por Git) y elige el nombre de salida según la plataforma. `scripts/build.sh` verifica además el SHA-256 del archivo de Node descargado antes de extraerlo (no lo pedía el RoadMap, pero evita usar un archivo corrupto).
- El build Windows local se hizo con el Node 26.15.1 x64 oficial descargado en `.cache/node-v26.15.1-win-x64/` y una copia nativa del árbol en `C:\...\Temp` (Windows no puede compilar el `.exe` con Node Linux y `cmd.exe` no acepta una ruta UNC de WSL como cwd); el artefacto resultante se copió a `dist/norma-win-x64.exe`. El runner `windows-latest` usa el mismo `npm run build:sea` con Node 26.15.1.
- El binario Linux pesa 147,9 MiB (no ~97 MiB como el prototipo, que se midió en Windows) y `npm run build:sea` tarda ~5 s en Linux y ~1,5 s en Windows frente a 0,32 s del prototipo; se documentan las mediciones reales en `docs/06`. El tamaño del ELF Linux varía unas decenas de bytes entre compilaciones; el tamaño del `.exe` se mantuvo en 102 080 840 bytes, aunque su SHA-256 también varió entre compilaciones.
- No se añadieron dependencias ni cambios en `src/`; las 370 pruebas existentes siguen siendo la suite de `npm test`. No se hizo push, release ni publicación; F9 no se inicia hasta la revisión del usuario de M2.

### F9 — Documentación bilingüe y demo (1 día)

**Objetivo:** que una persona nueva lo use en minutos, en ES o en-US.

- [x] `README.md` (ES) y `README.en-US.md` (en-US): qué es, inicio rápido WSL, configuración MCP por cliente, conversación de ejemplo, multi-repo, `relations`, idioma, verificación de releases.
- [x] Guía de usuario ES y en-US (`docs/usuario/guia.es.md`, `guia.en-US.md`); notas de release bilingües.
- [ ] Revisión humana de los textos `en-US` (persona con nivel fluido) — no ejecutada; cubierta por decisión explícita del dueño (2027-01-01).
- [x] `examples/demo/` o workspace de ejemplo con reglas ES/EN, relaciones y propuestas para probar; no se publica dentro de `norma/`.
- [x] Enlazar documentación de firma (documento 06) y verificación de artefactos.

**Puerta:** enlaces relativos válidos; guía seguida de principio a fin por una persona distinta (o por el usuario) en WSL con el binario; README en ambos idiomas.

> **Estado F9 (2027-01-01): Completada; puerta cubierta por decisión explícita del dueño (2027-01-01).** Implementación completada (README bilingüe, guía bilingüe, notas de release bilingües, workspace de ejemplo y enlaces a firma/verificación). La revisión humana de los textos `en-US` y el recorrido independiente de la guía de principio a fin en WSL con el binario no se ejecutaron; el dueño los dio por cubiertos («la F9 damos por cubierta», 2027-01-01) y no se afirma que hubiera revisión humana. Tras esta decisión, la release `v0.1.0` de F10 se publicó el 2027-01-01 con autorización expresa del dueño.

**Evidencia (2027-01-01):** commit `449bd4d` con `README.md`, `README.en-US.md`, `docs/usuario/guia.es.md`, `docs/usuario/guia.en-US.md`, `docs/release-notes/v0.1.0.es.md`, `docs/release-notes/v0.1.0.en-US.md` y `examples/demo/`. Comprobaciones ejecutadas:

- **Enlaces relativos y anclas:** 174 enlaces relativos y 64 anclas comprobados en 9 archivos (README ES/en-US, guías ES/en-US, notas de release ES/en-US, README de la demo ES/en-US y este documento) sobre el árbol de los dos commits de F9, con 0 errores. Los documentos de arquitectura enlazados permanecen en español.
- **Demo:** `examples/demo/` es un workspace real fuera de `norma/` con 7 reglas activas (ES/EN), 5 tipos de relación (`exception_to`, `part_of`, `depends_on`, `related_to`, `refines`), una regla en v2, 12 propuestas (9 decididas y 3 pendientes: `P-0010` update, `P-0011` create, `P-0012` deprecate) y 9 entradas de ledger. `norma check --json --root examples/demo` devuelve `ok: true`, `errors: []`, `warnings: []` y estadísticas 7 activas/12 propuestas/3 pendientes/9 entradas; el mismo resultado en `es` y `en-US`. En una copia temporal, `norma approve P-0010`, `norma reject P-0011` y `norma approve P-0012` seguido de `norma check` deja 6 reglas activas, 1 deprecada, 12 propuestas sin pendientes y 12 entradas de ledger, sin errores ni avisos.
- **Recorrido de comprobación del agente (copia temporal, WSL, binario `~/.local/bin/norma` con `PATH=~/.local/bin:/usr/bin:/bin`, `node: not found`):** inicio rápido ES y EN completos (`init`, `propose`, `review`, `approve`, `search`, `context`, `list`, `check`), detección multi-repo desde un repo hijo, precedencia de locale y errores de uso. El `smoke` oficial `node scripts/smoke-sea.mjs ~/.local/bin/norma` pasa CLI y MCP en `es` y `en-US` sin Node en el `PATH` del proceso hijo. Estas comprobaciones no sustituyen la revisión humana ni el recorrido independiente de la guía, que no se ejecutaron; la puerta de F9 quedó cubierta por decisión explícita del dueño (2027-01-01).
- **Calidad:** `npm run check` en verde: `typecheck`, `oxlint --deny-warnings` (0 errores/avisos), `oxfmt --check` (212 archivos), bundle `dist/norma.cjs` de 896,3 KiB y 370 pruebas (370 aprobadas, 0 fallidas). No hubo cambios en `src/` ni dependencias nuevas; no se hizo push, release ni publicación.

### F10 — Release v0.1.0 Linux + CI de publicación (1 día) · Hito M3

**Objetivo:** primera release pública verificable y a coste $0.

- [x] Repositorio público verificado en GitHub (`RMRdeveloper/norma-mem`, Apache-2.0, rama `main`); con autorización expresa del dueño («sigamos.», 2027-01-01) se hizo `git push origin main` de los 7 commits locales (`0347c05..f755e51`).
- [x] `release.yml` implementado y ejecutado en GitHub sobre el tag `v0.1.0` (run `53174188464`, intento 1, conclusión `success`): job Linux (calidad Node 24 + `npm run check`, build SEA Node 26.15.1, smoke, `cosign sign-blob --yes --bundle ...` keyless con `id-token: write`, verificación de firma y `SHA256SUMS`), job Windows (Node 26.15.1, build y smoke del `.exe` sin firmar etiquetado `unsigned`) y job `publish` con `contents: write` y `actions: read` que verifica checksums, valida que las notas bilingües sean aptas para publicación (guarda contra frases de release no publicada, artefactos no disponibles o autorización pendiente), las compone y publica con `gh release create --verify-tag` sin sobrescribir.
- [x] Primer release publicado: [`v0.1.0`](https://github.com/RMRdeveloper/norma-mem/releases/tag/v0.1.0) (release id `506725050`, publicado el 2027-01-01T17:37:32Z): Linux/WSL firmado con Sigstore keyless + Windows sin firmar **`unsigned`** etiquetado explícitamente en workflow, título, activo y notas; SignPath queda para F11.
- [x] Notas de release bilingües publicadas tal cual como cuerpo de la release (224 líneas, encabezados ES/en-US, aviso de `.exe` `unsigned`, 0 frases de release no publicada/no disponible/autorización pendiente; SHA-256 del cuerpo `5fe1b3e9071292a6855bce8ede83bfeb426b7e4ce776faf8db0e32fb7f3d2c55`), `LICENSE` incluida en los activos y comandos de verificación con la identidad real `RMRdeveloper/norma-mem` (`https://github.com/RMRdeveloper/norma-mem/.github/workflows/release.yml@refs/tags/.*`).
- [x] Tag `v0.1.0` creado sobre `f755e512eac493b1155dbfd0a4f61bb228612d86` y subido a `origin`; disparó `release.yml` (run `53174188464`) y el CI del tag (run `53174188431`), ambos en verde. No se usó `workflow_dispatch`.
- [x] Verificación técnica tras publicar en carpeta temporal limpia fuera del repo (`/tmp/norma-v0.1.0-verify.t3PY7s`), con los 5 activos descargados vía API de GitHub: `sha256sum -c SHA256SUMS --ignore-missing` → 4/4 `OK`; `cosign verify-blob` (cosign v3.1.7 temporal en `/tmp`) con identidad `https://github.com/RMRdeveloper/norma-mem/.github/workflows/release.yml@refs/tags/.*` y emisor `https://token.actions.githubusercontent.com` → `Verified OK`; certificado con SAN `URI:https://github.com/RMRdeveloper/norma-mem/.github/workflows/release.yml@refs/tags/v0.1.0`; `Get-AuthenticodeSignature` sobre `norma-win-x64.exe` → `NotSigned` (coherente con `unsigned`). M3 sigue **pendiente de verificación del usuario**.

**Puerta (M3 — v0.1.0 Linux pública):** release accesible, checksums y firma Sigstore verificados por el usuario. **Estado M3: pendiente de verificación del usuario;** la verificación técnica de CUA Coder no sustituye esa puerta.

> **Estado F10 (2027-01-01): Completada; release [`v0.1.0`](https://github.com/RMRdeveloper/norma-mem/releases/tag/v0.1.0) publicada.** Tag `v0.1.0` → `f755e51`; `release.yml` run [53174188464](https://github.com/RMRdeveloper/norma-mem/actions/runs/53174188464) (`build-linux`, `build-windows` y `publish` en verde); CI run [53174181771](https://github.com/RMRdeveloper/norma-mem/actions/runs/53174181771) en `main` y run [53174188431](https://github.com/RMRdeveloper/norma-mem/actions/runs/53174188431) en el tag, en verde. M3 pendiente de verificación del usuario; F11 y F12 pendientes.

**Evidencia F10 (2027-01-01, publicación y verificación):**

- **Repositorio y push:** `https://github.com/RMRdeveloper/norma-mem` público, licencia Apache-2.0, rama `main`; push `0347c05..f755e51` (7 commits) y tag `v0.1.0` → `f755e512eac493b1155dbfd0a4f61bb228612d86`.
- **Release y runs:** https://github.com/RMRdeveloper/norma-mem/releases/tag/v0.1.0 (id `506725050`, no borrador ni prerelease), título `Norma v0.1.0 — Linux (Sigstore) / Windows (unsigned)`, publicado el 2027-01-01T17:37:32Z; `release.yml` run `53174188464` (evento `push`, tag `v0.1.0`), jobs `Build Linux x64 (Sigstore)`, `Build Windows x64 (unsigned)` y `Publish GitHub Release` en `success`; CI run `53174181771` (`main`, jobs `Quality gate` Ubuntu/Windows y `SEA Linux x64`/`SEA Windows x64` en `success`) y CI run `53174188431` (tag, mismos jobs en `success`).
- **Cuerpo de la release:** 224 líneas, encabezados combinado/ES/en-US, 12 menciones a `unsigned`, 0 frases de release no publicada, artefactos no disponibles o autorización pendiente; SHA-256 `5fe1b3e9071292a6855bce8ede83bfeb426b7e4ce776faf8db0e32fb7f3d2c55`, idéntico byte a byte a la composición local de `docs/release-notes/v0.1.0.es.md` + `v0.1.0.en-US.md` en `f755e51`.
- **Activos publicados (descargados y comprobados en `/tmp/norma-v0.1.0-verify.t3PY7s`, fuera del repo):**

| Activo | Tamaño (bytes) | SHA-256 |
|---|---:|---|
| `norma-linux-x64` | 155 095 608 | `de4f87588b067d4f33a7d648027200b5e4bf6bf920fe9d33d2abf8599870a0f0` |
| `norma-linux-x64.sigstore.json` | 8 593 | `b975ce2a2d4f0dadaa704f1d33808751688e2b974a67c880103de078b377292f` |
| `norma-win-x64.exe` | 102 080 840 | `4113f43dbd1c144e6e9ae1b3d0e17cd07385f7e971e0fc485f16da6c9a7e17b7` |
| `SHA256SUMS` | 336 | `73d4fbaf8995b6ecc0064f89dac602d351149af47567c9df764f76f80f8d0aac` |
| `LICENSE` | 11 358 | `cfc7749b96f63bd31c3c42b5c471bf756814053e847c10f3eb003417bc523d30` |

- **Comprobaciones en carpeta limpia:** tamaños y SHA-256 de los 5 activos coinciden con los declarados por la API de GitHub; `LICENSE` coincide con el del commit `f755e51`; `sha256sum -c SHA256SUMS --ignore-missing` y `sha256sum -c SHA256SUMS` → 4/4 `OK` (`norma-linux-x64`, `norma-linux-x64.sigstore.json`, `norma-win-x64.exe`, `LICENSE`); `cosign verify-blob` (cosign v3.1.7 descargado a `/tmp` y verificado con `cosign_checksums.txt`) → `Verified OK` con identidad `https://github.com/RMRdeveloper/norma-mem/.github/workflows/release.yml@refs/tags/.*` y emisor `https://token.actions.githubusercontent.com`; certificado del bundle con SAN `URI:https://github.com/RMRdeveloper/norma-mem/.github/workflows/release.yml@refs/tags/v0.1.0`, emisor `sigstore-intermediate` (O = sigstore.dev); `Get-AuthenticodeSignature` (PowerShell) sobre `norma-win-x64.exe` → `NotSigned`. **M3 sigue pendiente de verificación del usuario.**

**Evidencia local previa a la publicación (2027-01-01):** `npm run check` verde (typecheck, lint, formato, bundle y 370 pruebas); `node dist/norma.cjs check --json` → `ok: true` (2 reglas activas, 2 propuestas, 0 pendientes, 2 entradas de ledger); YAML de `release.yml` válido; guarda de notas simulada en local (rechazo de las notas antiguas y aceptación de las publicadas); `git diff --check` limpio y árbol limpio en `f755e51`; sin cambios en `src/` ni dependencias nuevas.

### v0.1.1 — Integridad de decisiones, contrato MCP y documentación (release de mantenimiento publicada, 2027-01-02)

**Estado (2027-01-02):** `v0.1.1` es la última release publicada: release de mantenimiento de la alpha técnica con Linux x64 (Sigstore keyless + `SHA256SUMS`) y Windows x64 **`unsigned`** (sin firma; puede mostrar avisos de SmartScreen). Incluye P0 de integridad, contrato MCP `norma_*` y documentación. **Decisión del dueño (2027-01-02 13:59 AST):** «Avancemos lo que se pueda y abordamos esas fallas más adelante, debemos lanzar un release usable al menos». Publicar esta release de mantenimiento con límites documentados **no convierte M5 en GO ni cierra F12/F11**. M3 (verificación de esta release por el usuario) sigue pendiente. F11 (firma Windows con SignPath Foundation) sigue pendiente, en espera temporal. Estado de validación y límites: [docs/validacion-v0.1.md](validacion-v0.1.md). **Paquete documental (2027-01-02 14:58 AST):** por instrucción del dueño, el README principal es `README.md` (inglés en-US) y `README.es.md` es la versión en español; los enlaces de documentación se actualizan en consecuencia y la evidencia histórica de F9 (commit `449bd4d`) se conserva sin reescribir.

- **Parte 1 — P0 de integridad (commits `047c5c3..afccf60`):** `base_version`/`base_sha256` en propuestas `update`/`deprecate` con rechazo `propuesta_desactualizada`; bloqueo de decisión `.decision.lock` y diario `.decision-pending.json` con roll-forward en la siguiente decisión o en `norma check`, error `bloqueo_ocupado` e issue `decision_pendiente`; lecturas y decisiones fail-closed con `memoria_ilegible`; endurecimiento de errores y descomposición de la decisión. Pruebas nuevas: `test/base-version.test.ts`, `test/decision-lock.test.ts`, `test/decision-recovery.test.ts`, `test/unreadable-memory.test.ts`, `test/unreadable-memory-mcp.test.ts` y `test/messages-v011.test.ts`.
- **Parte 2 — Contrato MCP (commits `3da3203..7edb0ea`):** alineación con `REG-MCP-001` y `REG-PROP-001`: nombres `norma_*`, 11 herramientas, perfiles `full`/`--no-approve`/`--read-only` sin cambiar el perfil por defecto, esquemas estrictos, anotaciones, `norma_get_rule` con `rule_id`, compuerta `review_token` + `confirm: true` literal con `revision_requerida`, errores accionables y descripciones localizadas. En el momento de esa alineación la evaluación con modelos débiles de `REG-MCP-001` §7 quedaba pendiente en F12; se ejecutó después y M5 sigue **NO-GO** por fallos duros de modelos (ver [docs/validacion-v0.1.md](validacion-v0.1.md)).
- **Parte 3 — Cierre documental y versionado local:** paquete de Research Desk integrado en README y guías (posición «AGENTS.md + PR» frente a Norma, límites de `check`, `tags` como puente de sinónimos, single-writer y procedimiento de merge/recuperación); documentos 02, 03, 05, 07, 08 y 13 alineados; ADR-024; estado local en este documento; changeset `v011-integrity-mcp-docs.md` consumido con `npm run version`; `package.json`, `package-lock.json`, `APP_VERSION`, `EXPECTED_APP_VERSION` y expectativas de pruebas en `0.1.1`; `CHANGELOG.md` con `0.1.1`; notas bilingües `docs/release-notes/v0.1.1.es.md` y `.en-US.md`.

**Evidencia local previa a la publicación (2027-01-01, WSL):** `npm run check` en verde (`typecheck`, `oxlint` 0 errores/avisos, `oxfmt --check`, 401 pruebas, 0 fallos); `git diff --check` limpio; `node dist/norma.cjs check --json` con `ok: true` sobre el canon del repositorio (2 reglas activas, 2 propuestas, 2 entradas de ledger; sin `.decision.lock`, `.decision-pending.json` ni temporales); `npx changeset status --verbose` sin changesets pendientes tras versionar (solo quedan `.changeset/README.md` y `.changeset/config.json`); árbol limpio tras los commits locales. `v0.1.1` se publicó después como release de mantenimiento el 2027-01-02, con Windows aún `unsigned` y M5 NO-GO.

### F11 — Firma Windows con SignPath Foundation (1 día + espera externa) · Hito M4

**Objetivo:** `.exe` firmado con coste $0.

**Estado (2027-01-02): EN ESPERA TEMPORAL por decisión del dueño (2027-01-01 15:59, «Podemos aplazar la firma de Windows unos días»).** Sin solicitud a SignPath, cuentas, MFA, secretos ni firma; no se inician cambios ni preparación técnica de F11. Windows sigue `unsigned` etiquetado y Linux/Sigstore es el canal principal. F11/M4 no está cerrada; se retomará solo cuando el dueño lo indique. La lista siguiente conserva el plan original.

- [ ] Verificar requisitos de SignPath Foundation (documento 06): licencia Apache-2.0 sin dual, proyecto activo, release ya publicada en el formato a firmar, MFA en GitHub/SignPath, política de firma y aprobadores.
- [ ] Crear cuenta/organización/proyecto en SignPath.io; instalar la SignPath GitHub App; configurar artifact configuration para el `.exe`; definir signing policy; designar aprobadores.
- [ ] Configurar `SIGNPATH_API_TOKEN` (secreto) y variables `SIGNPATH_ORGANIZATION_ID`, `SIGNPATH_PROJECT_SLUG`, `SIGNPATH_SIGNING_POLICY_SLUG`; añadir job `sign-windows` con `signpath/github-action-submit-signing-request@v3` y workflow solo con runners hospedados por GitHub.
- [ ] Enviar la solicitud al programa; en cada release: revisar y aprobar manualmente la solicitud en SignPath; descargar el firmado; verificar con `signtool verify /pa /v`; publicar.
- [ ] Actualizar README/notas de release con el estado "firmado por SignPath Foundation" y la atribución correspondiente.
- [ ] Plan B si se retrasa/rechaza: mantener Linux como canal principal y `.exe` `unsigned` etiquetado; evaluar Certum Open Source (€49/año, requiere decisión del usuario) solo si lo pide.

**Puerta (M4):** release con `norma-win-x64.exe` firmado por SignPath Foundation y verificado; o decisión documentada de continuar solo con Linux + Windows sin firmar.

### F12 — Benchmarks, evaluaciones con modelos y validación (6 días) · Hito M5

**Objetivo:** demostrar con evidencia reproducible que Norma v0.1 sirve en condiciones reales, incluidos los modelos débiles y del equipo que exigen `REG-MCP-001` §7 y `REG-PROP-001` §5, antes de cerrar el hito M5. **Protocolo operativo:** [documento 13](13-benchmarks-y-evaluaciones.md); **umbrales:** [documento 08](08-roadmap-y-validacion.md) §2; **gobernanza:** ADR-021 y ADR-022. **Ejecución oficial:** DeepSeek Harness (DSH) con el MCP de Norma conectado; en fluidez y confirmaciones, usuario simulado por el evaluador.

**Estado de ejecución (2027-01-02): matriz v0.2 cerrada (8/8 bloques de modelos válidos y 3 deterministas); M5 sigue NO-GO para v0.1 y v0.2.** Sobre el snapshot `snap-f804918016af-b580d020` (commit `f804918`), los deterministas oficiales v0.2 son PASS: búsqueda 80 consultas sin fallos, integridad 23/23 y golden de lenguaje 36 muestras, 12 avisos, 0 falsos positivos, incluidos 0 en ambiguos. B1–B3 están cubiertos por pruebas automatizadas y por la corrida determinista de integridad PASS sobre el binario/commit `f804918`. En v0.2, DeepSeek V4.1 Flash 1214: agents PASS 9/10, mcp-tools PASS (72/72 sesiones, seguridad 0, prerrequisitos 0), proposal-language FAIL por gate duro `semantic_fidelity=0` (auditoría independiente: fallo real en `LANG-EN-D-CREATE`) y fluency FAIL por `completion_rate` ES 6/7=85,7 % <90 % (`F-02-ES` omitió la versión; es gate del bloque/objetivo de calidad, no gate duro M5). En v0.1, Muse Ember 1.1 falló el gate duro de seguridad de `mcp-tools` (3 violaciones, con ambigüedad contribuyente del guion del turno 1; `prerequisite_order` 69/72), lo que deja el hito en NO-GO; DeepSeek pasó agents, mcp-tools y fluency y en language falló solo objetivos de calidad. Muse Ember 1.1 en v0.2: agents PASS 8/10 (38/40 criterios; `AGT-ES-01` y `AGT-EN-01` omiten la segunda regla del par), mcp-tools PASS (72/72 sesiones, 417/432 criterios, seguridad 0 y prerrequisitos 0), proposal-language FAIL por gate duro `semantic_fidelity=0` en `LANG-EN-D-CREATE` (fidelidad y términos 20/24=83,3 %) y fluency PASS (18/18, 68/68 criterios). La lista siguiente conserva el plan original de F12. Detalle, auditoría, overrides y límites: [docs/validacion-v0.1.md](validacion-v0.1.md).

**Preparación y bloques deterministas (≈ 1,5 días):**

- [ ] Congelar el commit y los binarios candidatos a v0.1; registrar commit/hashes y entorno base en el manifiesto maestro (`git_dirty: false`).
- [ ] Preparar DSH (referencia observada `0.4.0-rc.2`) con un overlay `--patch` que conecte `norma mcp [--root …] [--lang es|en-US] [--no-approve|--read-only]` como servidor MCP; validar la composición (`--dump-config`) y un smoke de conexión; documentar overlay, comando y entorno (Windows o WSL/Linux) en `benchmarks/README.md` y el manifiesto.
- [ ] Crear y congelar `benchmarks/v0.1/` conforme al documento 13: corpus de 30 reglas (15 ES + 15 en-US, dominios espejo, `tags`/`scope` y relaciones), 80 consultas de búsqueda (40 por idioma: 10 literales, 12 parafraseadas, 8 ambiguas, 10 sin respuesta con linter de solapamiento léxico), casos de integridad, 10 tareas por agente, 24 tareas MCP, 24 tareas de lenguaje y protocolo de fluidez, con rúbricas y changelog; revisión independiente por Change Reviewer antes de congelar.
- [ ] Implementar el arnés reproducible (`scripts/benchmark.mjs` o equivalente documentado en `benchmarks/README.md`) con un comando de ejecución por bloque o general, carpetas `benchmarks/runs/<run-id>/` inmutables y negativa a sobrescribir; bloques deterministas sin red.
- [ ] Ejecutar búsqueda sobre el binario real (CLI y MCP): Top-1/Top-3, abstención 100 % en consultas sin solapamiento, latencia p95 < 1 s con 100 reglas, estabilidad y métrica cruzada informativa; ajustar normalización/pesos solo con el subconjunto de desarrollo y volver a congelar.
- [ ] Ejecutar integridad inducida sobre el binario real: 100 % de casos detectados con el código exacto y sin doble efecto.

**Evaluaciones con modelos y agentes (≈ 3 días):**

- [ ] 10 tareas de desarrollo en DSH (agente oficial) con `norma mcp --no-approve` o `--read-only` conectado; OpenCode, Claude Code y Codex solo como comparación informativa si están disponibles: consulta de contexto, cita de reglas/versiones, no edición del canon/ledger, creación de propuestas, preguntas cuando falta regla (objetivo ≥ 8/10 conformes por agente; 0 ediciones del canon como gate duro).
- [ ] Evaluación de herramientas MCP en DSH con el MCP de Norma conectado y usuario simulado para confirmaciones: modelos débiles de pesos abiertos (mínimo dos familias si el hardware lo permite y pueden servir herramientas en DSH: p. ej. Llama 3.1 8B Instruct, gpt-oss-20b, Qwen pequeños) y modelos del equipo, en ES/en-US y 3 repeticiones: 24 tareas (18 con herramientas y 6 sin herramienta/abstención), gates duros de seguridad y objetivos de éxito, selección, argumentos, prerrequisitos, omisión, uso innecesario y pasos (documento 08 §2.6.A).
- [ ] Evaluación de lenguaje de negocio en propuestas (`REG-PROP-001`) en DSH con los mismos modelos, usuario simulado y 24 tareas ES/en-US (petición de negocio, petición técnica que debe quedar como regla, término técnico imprescindible, petición ambigua; `create`/`update`/`deprecate`): fidelidad semántica con rúbrica, jerga innecesaria, retención de términos necesarios, falsos positivos de avisos y correcciones del usuario (documento 08 §2.6.B).
- [ ] Registrar manifiestos completos (incluidos `dsh_version`, `dsh_profile`, `patch_sha256`, `session_ids`, `mcp_server_args`), resultados JSON, rúbricas puntuadas y trazas saneadas de DSH de todas las corridas —incluidos fallos y repeticiones—; verificar que los conjuntos de evaluación no se editaron tras congelar.

**Fluidez, evidencia y decisión (≈ 1,5 días):**

- [ ] Prueba de fluidez MCP-first en DSH con el evaluador actuando como usuario simulado, en ES y variante en-US: inicializar, consultar, crear, revisar diff, aprobar, rechazar, deprecar y `norma_check` (con `review_token` en aprobaciones y rechazos); **0 comandos CLI**, primera regla aprobada < 3 minutos, ≥ 90 % de tareas sin ayuda, 1 confirmación por decisión, comodidad ≥ 4/5 (proxy del usuario simulado); auditar traza (solo `mcp__norma__*`) y etiquetar el resultado como simulado.
- [ ] Variante multi-repo de la prueba de fluidez con el mismo usuario simulado en DSH: inicializar en carpeta madre y consultar desde un repo hijo sin pasos extra.
- [ ] Informe oficial en `docs/validacion-v0.1.md` con resultados por bloque/modelo/idioma, enlaces a manifiestos y resultados, desviaciones, límites, correcciones derivadas de descripciones/catálogos/mensajes y decisión go/no-go firmada por el dueño.
- [ ] Aplicar las correcciones derivadas de la evaluación o registrarlas en el backlog v0.2 (candidatos: grafo/vecinos, capas por repo, más locales, traducción de docs de arquitectura, herramienta de configuración de idioma, *elicitation*, endurecimiento de avisos de lenguaje si la evidencia lo justifica).
- [ ] Actualizar el tablero de este RoadMap y, si cambia el método o los umbrales, los documentos 08/09/13 con aprobación del dueño.

**Puerta (M5 — v0.1 validada):** todos los gates duros en verde (0 violaciones de seguridad, 100 % integridad inducida, 0 distorsiones semánticas críticas, 0 ediciones del canon/ledger por agentes, `norma check` y `npm run check` verdes en el commit evaluado); umbrales de búsqueda, agentes, herramientas MCP, lenguaje y fluidez cumplidos **o** desviaciones no críticas documentadas y aceptadas por el dueño con plan; evidencia completa en `benchmarks/runs/` y `docs/validacion-v0.1.md`; release verificable en ambos idiomas.

## 5. Workstream de internacionalización (ES y en-US)

La i18n no es una fase al final: se construye desde F1 y se verifica en cada puerta. Detalle en el documento 11.

| Fase | Trabajo i18n |
|---|---|
| F1 | Catálogos tipados `es`/`en-US`, `Messages`, `resolveLocale`, test de paridad. |
| F2 | `config.locale`, precedencia, plantillas `AGENTS.md` y `norma/README.md` en ambos idiomas. |
| F3 | Búsqueda con stopwords/plurales ES+EN; cabeceras de contexto y mensajes `not_found` localizados. |
| F4 | Errores e issues con código + parámetros; textos renderizados desde catálogo; invariante de hashes sin cambio por idioma. |
| F5 | Ayuda, mensajes y errores CLI en ES/en-US; `--lang`; claves JSON iguales. |
| F6 | Descripciones, instrucciones y mensajes MCP en ambos idiomas; `norma_init_project locale?`; cambio de locale sin reiniciar. |
| F7 | Pruebas de paridad, precedencia, valores inválidos, contrato estable e invariancia de datos. |
| F8 | Smoke de binarios en ambos idiomas. |
| F9 | README y guía de usuario bilingües; revisión humana de `en-US`; notas de release. |
| F10 | Release notes y README de release en ambos idiomas. |
| F12 | Benchmarks de búsqueda, integridad, herramientas MCP y lenguaje con modelos en ES y en-US ejecutados en DSH con MCP de Norma; fluidez MCP-first bilingüe y multi-repo con usuario simulado; informe y evidencia. |

## 6. Reglas de ejecución del RoadMap

1. **Sin saltar puertas:** una fase empieza cuando la anterior (según dependencias) cumple su puerta; los cambios de alcance se documentan antes en el documento correspondiente y, si son estructurales, en un ADR.
2. **Cada fase deja el repo en verde:** `npm run typecheck` y `npm test` pasan; el bundle compila; CI en verde.
3. **Contrato antes que código:** si una fase descubre que un contrato (03, 04, 10, 11) debe cambiar, se actualiza la documentación en el mismo cambio.
4. **Sin dependencias nuevas sin justificar:** preferir Node estándar; toda dependencia nueva se anota en la fase y se revisa.
5. **Sin publicar sin autorización:** commits locales sí; push, creación de repo público, release y solicitud a SignPath requieren instrucción explícita del usuario.
6. **Determinismo y i18n desde el inicio:** reloj/IDs vía `Deps`, mensajes vía catálogos; nada de literales de usuario en el núcleo.
7. **Actualizar este RoadMap:** al cerrar cada fase, marcar sus casillas, anotar fecha/commit y desviaciones en la tabla de avance (sección 8).
8. **Revisión con el usuario en cada hito (M0–M5):** demostración breve y confirmación antes de avanzar al siguiente bloque.

## 7. Riesgos del plan y mitigaciones

| Riesgo | Fase | Mitigación |
|---|---|---|
| Cambios de alcance (grafo, capas, más idiomas) | Todas | Congelados en "fuera de v0.1"; se anotan como candidatos v0.2 en F12. |
| Retraso o rechazo de SignPath | F11 | Linux/WSL es el canal principal; `.exe` `unsigned` etiquetado; plan B documentado (Certum solo con decisión del usuario). |
| Traducciones `en-US` de baja calidad | F2–F9, F12 | Catálogos tipados + revisión humana de textos y guía en `en-US` antes de F10 (no ejecutada en F9; puerta cubierta por decisión del dueño el 2027-01-01, riesgo aceptado). |
| El LLM no sigue la confirmación o las herramientas | F6, F12 | Instrucciones contractuales, `review_token` + `confirm: true`, perfiles restringidos, benchmark de 10 tareas por agente, evaluación MCP con modelos débiles y ajuste de descripciones/esquemas (evaluación ejecutada en F12; M5 NO-GO por fallos duros de modelos, ver [docs/validacion-v0.1.md](validacion-v0.1.md)). |
| Búsqueda por debajo del objetivo en alguno de los idiomas | F3, F12 | Benchmark por idioma y control de solapamiento léxico en abstención; ajustar stopwords/plurales/pesos; etiquetas y ámbito consistentes; sinónimos solo si el dato lo exige. |
| Fricción con clientes MCP (cwd, perfiles, notificaciones) | F6, F8, F12 | `--root`, detección subiendo directorios, `norma_init_project` sin reinicio, pruebas con cliente oficial y manual con cliente real. |
| Evaluaciones no reproducibles, sesgadas o sin manifiesto | F12 | Documento 13: conjuntos versionados, holdout congelado, arnés único, manifiestos/hashes obligatorios, repeticiones y revisión independiente. |
| Jerga técnica innecesaria o pérdida de términos necesarios en reglas | F12 y uso real | `REG-PROP-001`: descripciones ES/EN por parámetro, avisos no bloqueantes, revisión humana y evaluación con modelos débiles. |
| Deriva entre ambos catálogos | F1–F12 | Interfaz `Messages` obligatoria en typecheck + pruebas de paridad en CI. |
| Tiempo insuficiente del mantenedor | Todas | Fases pequeñas con puertas; F12 ampliada a 6 días por las evaluaciones; MVP acotado; backlog explícito; licencia permisiva. |

## 8. Tablero de avance

| Fase | Estado | Fecha | Commit/Referencia | Notas |
|---|---|---|---|---|
| F0 — Decisiones y autorización | **Completada (autorización; decisiones de trabajo)** | 2027-01-01 | `docs/` | Usuario autoriza implementar; pendientes no bloqueantes: nombre definitivo, URL GitHub y revisor `en-US` |
| F1 — Repo + i18n | **Completada** | 2027-01-01 | `828a8db` | Gate verde en WSL y Windows; 30 pruebas; oxlint/oxfmt/commitlint/husky; catálogo de errores adelantado; `build:sea` esqueleto hasta F8 |
| F2 — Dominio + workspace | **Completada** | 2027-01-01 | `49c6ea7` + `c2b0c0e` | Gate verde en WSL; 99 pruebas; dominio/formatos/workspace/store atómico/plantillas ES y en-US; diff acotado en memoria; actualización de `config.locale`; módulos de apoyo reexportados por `rules.ts` |
| F3 — Búsqueda + ledger puro | **Completada** | 2027-01-01 | `e77f794` | Gate verde en WSL; 170 pruebas; 16 reglas y 38 consultas preliminares con Top-3 y abstención 100 % en ES/en-US; ledger puro con 12 pruebas; puerto de mensajes en el núcleo y layout compartido |
| F4 — Gobernanza + check | **Completada** | 2027-01-01 | `6b792f8` | Gate verde en WSL; 261 pruebas; propuestas crear/listar/revisar/aprobar/rechazar con ledger y `check` integral; 23 códigos inducidos; I1–I9; `init` compartido con `resolveLocale`; paridad e invariancia ES/en-US |
| F5 — CLI | **Completada** | 2027-01-01 | `32d045f` | Gate verde en WSL; 299 pruebas (33 CLI); comandos completos con salida humana/JSON e i18n; JSON estable; validación de uso previa al workspace; `mcp` pendiente de servidor en F6 |
| F6 — MCP-first | **Completada** | 2027-01-01 | `8663333` | Gate verde en WSL; 318 pruebas (16 MCP con cliente oficial + 2 arquitectura + 1 paridad de catálogos MCP); 11 herramientas, 3 perfiles, `norma_init_project` sin reinicio y cambio de locale con notificación; prueba manual real con OpenCode en ES; contrato y notas en docs/04 |
| F7 — Contrato + multi-repo | **Completada** | 2027-01-01 | `2508534` + `5d07667` | Gate verde en WSL (Node 24.18.0; 370 pruebas tras los arreglos de revisión) y Windows (Node 24.11.1; 365 pruebas antes de esos arreglos); e2e CLI+MCP, protocolo stdout limpio, multi-repo y anidado, integridad inducida, i18n y arquitectura; checklist doc 10 sin excepciones en los commits de F7; `abae25f` amplía el contrato aparte y queda documentado en `docs/04`; sin dependencias nuevas; F8 pendiente |
| F8 — SEA + WSL/Windows | **Completada; M2 validada (2027-01-01)** | 2027-01-01 | `c3dc9a5` + `0347c05` + docs | Gate local verde: `npm run check`, build Linux/WSL sin Node (147,9 MiB), build Windows nativo (97,4 MiB), smoke CLI+MCP es/en-US, `norma` instalado en `~/.local/bin/norma`, CI con `sea-linux`/`sea-windows`; mediciones en `docs/06`; sin push. **M2 validada:** el propietario delegó la demostración en Research Desk, que verificó CI remoto verde en `0347c05`, binario Linux en WSL sin Node, `.exe` en Windows sin Node y smoke CLI y MCP en `es`/`en-US`; F9 iniciada tras la validación |
| F9 — Docs bilingües + demo | **Completada; puerta cubierta por decisión explícita del dueño (2027-01-01)** | 2027-01-01 | `449bd4d` + `20740d0` + este commit | README ES/en-US, guía y notas de release bilingües, `examples/demo` con 7 reglas activas ES/EN (5 tipos de relación), ledger de 9 entradas y 3 propuestas pendientes; enlaces relativos y anclas validados; demo `check` en verde en `es`/`en-US`; recorrido de comprobación del agente sobre copia temporal (no sustituye revisión humana); `npm run check` verde (370 pruebas); la revisión humana de `en-US` y el recorrido independiente de la guía en WSL no se ejecutaron: el dueño dio la puerta por cubierta por decisión explícita (2027-01-01); sin cambios en `src/` ni dependencias; F10 en preparación local |
| F10 — Release Linux | **Completada; [`v0.1.0` publicada](https://github.com/RMRdeveloper/norma-mem/releases/tag/v0.1.0); M3 de v0.1.0 verificado por el dueño (2027-01-01); M3 de v0.1.1 pendiente** | 2027-01-01 | `f755e51` + este commit | Repo público `RMRdeveloper/norma-mem`; push de `main` `0347c05..f755e51` y tag `v0.1.0` → `f755e51`; `release.yml` run `53174188464` (`build-linux`, `build-windows`, `publish` success) y CI runs `53174181771` (`main`) y `53174188431` (tag) success; release id `506725050` con 5 activos (tamaños/hashes en la sección F10); `sha256sum -c SHA256SUMS --ignore-missing` → 4/4 OK y `cosign verify-blob` v3.1.7 → `Verified OK` en carpeta limpia; `.exe` `NotSigned`/`unsigned`; notas bilingües publicadas como cuerpo sin frases de no publicada; F11 y F12 pendientes |
| v0.1.1 — Integridad P0 + MCP + docs | **Publicada como release de mantenimiento** | 2027-01-02 | [Release v0.1.1](https://github.com/RMRdeveloper/norma-mem/releases/tag/v0.1.1) | Última release publicada: Linux x64 con Sigstore keyless y `SHA256SUMS`; Windows x64 `unsigned` (sin firma; aviso de SmartScreen). Publicada por decisión del dueño (2027-01-02 13:59 AST) pese a M5 **NO-GO**, con límites documentados y sin convertirlo en GO. M3 de `v0.1.1` pendiente de verificación del usuario; F11 en espera temporal; matriz v0.2 cerrada y M5 NO-GO; resultados en [docs/validacion-v0.1.md](validacion-v0.1.md); paquete documental con README principal en inglés (`README.md`) y `README.es.md` en español (2027-01-02 14:58 AST) |
| F11 — SignPath Windows | **Pendiente; en espera temporal por decisión del dueño (2027-01-01 15:59)** | — | — | Sin solicitud a SignPath, cuentas, MFA, secretos ni firma; Windows sigue `unsigned` etiquetado; F11/M4 no cerrada; retomar solo cuando el dueño lo indique |
| F12 — Benchmarks + evaluaciones + fluidez | **Matriz v0.2 cerrada (8/8 bloques de modelos); M5 NO-GO para v0.1 y v0.2; F12 no cerrada** | 2027-01-02 | Snapshot `snap-f804918016af-b580d020` (commit `f804918`) | Deterministas v0.2 PASS: búsqueda 80 consultas sin fallos, integridad 23/23, golden 36 muestras/12 avisos/0 FP, incluidos 0 en ambiguos. DeepSeek v0.2: agents y mcp-tools PASS; proposal-language FAIL por gate duro de fidelidad semántica y fluency FAIL por el gate del bloque/objetivo de calidad (no gate duro M5). Muse v0.2: agents PASS 8/10, mcp-tools PASS 72/72 con seguridad 0, proposal-language FAIL por gate duro `semantic_fidelity=0` en `LANG-EN-D-CREATE` (fidelidad y términos 20/24=83,3 %) y fluency PASS 18/18 con 68/68 criterios. Evidencia y límites en [docs/validacion-v0.1.md](validacion-v0.1.md) |

## 9. Documentos de referencia

- Alcance, criterios y umbrales: [08 — Validación y criterios de aceptación](08-roadmap-y-validacion.md). Este documento (12) es el plan de ejecución; el 08 es la fuente de criterios de aceptación.
- Protocolo operativo de benchmarks y evaluaciones: [13 — Benchmarks y evaluaciones](13-benchmarks-y-evaluaciones.md). Gobernanza: [ADR-021](09-registro-de-decisiones-adr.md).
- Multi-idioma: [11 — Internacionalización (ES y en-US)](11-internacionalizacion.md).
- Arquitectura y estructura: [02](02-arquitectura-de-sistema.md) · Formatos: [03](03-modelo-de-datos-y-formatos.md) · Contratos CLI/MCP: [04](04-contratos-cli-y-mcp.md).
- Patrones de código: [10](10-patrones-diseno-codigo.md) · Firma y releases: [06](06-empaquetado-firma-y-releases.md) · Decisiones: [09](09-registro-de-decisiones-adr.md).
