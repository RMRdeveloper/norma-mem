# 10 — Patrones de diseño de código

**Versión:** 0.1 · **Fecha:** 2027-01-01 · **Estado:** propuesta base vigente; F1 (andamiaje, `Result` y catálogos i18n), F2 (dominio, formatos y workspace), F3 (búsqueda bilingüe, contexto y ledger puro), F4 (gobernanza: casos de uso y `check`), F5 (adaptador CLI), F6 (adaptador MCP-first), F7 (pruebas de contrato, integridad y multi-repo) y F8 (build SEA, smoke de binarios y CI) implementadas.

Este documento define **cómo se escribe Norma**: capas, patrones tácticos, reglas de dependencia entre módulos, convenciones de TypeScript, manejo de errores, pruebas y antipatrones. Es la referencia para revisar cualquier implementación futura.

## 1. Principios rectores

1. **Funcional en el núcleo, imperativo en los bordes (Functional Core, Imperative Shell).** La lógica de negocio son funciones puras sobre datos inmutables; solo los bordes hacen E/S (archivos, argumentos, stdio).
2. **Un núcleo, dos adaptadores delgados.** CLI y MCP traducen entrada/salida y delegan en los mismos casos de uso. Ninguna regla de negocio vive en `src/cli/` ni en `src/mcp/`; `src/main.ts` solo los cablea.
3. **Archivos como único estado.** No hay singletons, cachés persistentes ni estado oculto; cada operación parte de lo que hay en disco.
4. **Simplicidad antes que patrón.** Se usa un patrón solo si elimina duplicación, aísla efectos secundarios o hace comprobable un invariante. Sin framework de DI, sin bus de eventos, sin plugins prematuros.
5. **Los errores esperados son datos; los bugs son excepciones.** Validaciones, conflictos y "no encontrado" se devuelven como `Result`; solo lo inesperado lanza excepción.
6. **Límites explícitos y comprobables.** El compilador (`strict`, `erasableSyntaxOnly`, `verbatimModuleSyntax`) y las pruebas son la primera línea de defensa; las reglas de dependencia se revisan en PR (y podrán automatizarse si el tamaño lo justifica).
7. **Síncrono por defecto en el núcleo.** El almacén y los casos de uso son síncronos: los archivos son pequeños, el uso es local y secuencial, y así el orden de escritura es obvio y las pruebas deterministas. La asincronía queda en el transporte MCP y en la lectura de `stdin` de la CLI.
8. **Preparado para evolucionar, sin sobreingeniería.** Los puntos de extensión reales son: ranking de búsqueda, vocabulario de relaciones y futuras consultas de grafo. No se construyen abstracciones para hipótesis sin evidencia.

## 2. Capas lógicas y regla de dependencias

```text
┌──────────────────────────────────────────────────────────────┐
│ Adaptadores de entrada (imperativo, sin lógica de negocio)   │
│   src/cli/     ·   src/mcp.ts                                │
└───────────────────────────┬──────────────────────────────────┘
                            │ llaman a casos de uso y mapean Result
┌───────────────────────────▼──────────────────────────────────┐
│ Aplicación / casos de uso                                    │
│   proposals.ts · check.ts · context.ts · init/workspace      │
└───────────────┬──────────────────────────────┬───────────────┘
                │ usan dominio puro            │ usan repositorio
┌───────────────▼──────────────────┐  ┌────────▼─────────────────┐
│ Dominio (puro, sin fs ni red)    │  │ Infraestructura          │
│ types · result · rules · text ·  │  │ store.ts (fs atómico) ·  │
│ diff · search · ledger (hash)    │  │ config.ts · deps.ts      │
└──────────────────────────────────┘  └──────────────────────────┘
```

**Reglas de dependencia (obligatorias):**

| Desde | Puede importar | No puede importar |
|---|---|---|
| `src/main.ts` (punto de composición) | solo `src/cli/process.ts` y `src/mcp.ts` para cablear el arranque de ambos adaptadores | cualquier otra capa, `node:fs`, lógica o textos |
| `src/cli/process.ts`, `src/cli/*`, `src/mcp.ts`, `src/mcp/*` | cualquier módulo de `src/core/`; `src/i18n/`; `node:path`/`process` del adaptador | entre sí (`cli` ↔ `mcp`), `node:fs` directo; la CLI recibe `launchMcp` inyectado por `src/main.ts` |
| Dominio puro (`types`, `result`, `validation`, `ids`, `layout`, `messages`, `locale`, `reasons`, `author`, `relations`, `rule-document`, `rule-build`, `proposal-document`, `proposal-format`, `proposal-language`, `proposal-review-token`, `proposals-types`, `rules`, `text`, `stopwords`, `diff`, `diff-format`, `search`, `frontmatter`, `ledger`, `check-report`, `check-rules`, `check-proposals`, `check-ledger`, `check-relations`, `check-approvals`, `check-decisions`, `check-pending`, `cli-contract`, `mcp-contract` y sus módulos de apoyo) | `types.ts`, `result.ts`, `node:crypto`, `yaml`, `zod` | `node:fs`, `node:path` para E/S, `store.ts`, `config.ts`, `deps.ts`, `cli.ts`, `mcp.ts`, `i18n/` |
| Aplicación (`proposals`, `check`, `context`, `init`, `queries` y sus módulos de apoyo con E/S) | dominio + `store.ts` + `config.ts` + `deps.ts`; `context.ts` recibe `ContextMessages` y `init.ts` recibe `templatesFor` como puertos implementados por los catálogos | `cli.ts`, `mcp.ts`, `node:fs` directo, `i18n/` |
| Infraestructura (`store`, `config`, `deps`) | `node:fs`, `node:path`, `node:crypto`, dominio | `cli.ts`, `mcp.ts`, aplicación, `i18n/` |
| `src/i18n/` | `types.ts`, `result.ts`, `check-report.ts`, `locale.ts`, `messages.ts`, `reasons.ts`, `mcp-contract.ts` (núcleo puro) y `zod` | `node:fs`, `store.ts`, `config.ts`, `deps.ts`, `cli.ts`, `mcp.ts` |

- **`node:fs` solo se importa en `store.ts` y `config.ts`** (más scripts de build y pruebas). Cualquier otro módulo que lo necesite debe recibir los datos ya cargados. `test/architecture.test.ts` comprueba la matriz completa de capas y que el punto de composición no importe nada más que los dos adaptadores.
- **Sin `console.log` en el núcleo:** el núcleo devuelve datos o strings; los adaptadores deciden cómo imprimirlos. En MCP, `stdout` está reservado al protocolo.
- **Sin textos de usuario en el núcleo:** el dominio y los casos de uso devuelven **códigos + parámetros** (`NormaError`, issues de `check`, vistas estructuradas); los adaptadores y `context.ts` (recibiendo `ContextMessages`) renderizan con `src/i18n/` (documento 11). El núcleo define los puertos `ContextMessages` y `SearchMessages` en `core/messages.ts`; los catálogos `src/i18n/` los implementan (`Messages.context`, `Messages.search`). Ningún archivo de `core/` importa `#i18n/`, ni siquiera como tipo; el test de arquitectura lo comprueba sin excepciones.
- **Sin estado a nivel de módulo:** nada de `let` global mutable, singletons ni cachés. Las constantes inmutables (`RELATION_TYPES`, `STOPWORDS`, límites) sí están permitidas.

## 3. Catálogo de patrones

| # | Patrón | Cómo se aplica en Norma | Dónde |
|---:|---|---|---|
| 1 | **Functional Core, Imperative Shell** | Validar, construir reglas, calcular ranking, diff y hashes son funciones puras. Leer archivos, parsear argv y hablar MCP son efectos en los bordes. | Dominio vs `src/cli/`/`src/mcp/`/`store.ts` |
| 2 | **Adaptador de entrada + casos de uso** | Cada comando CLI y cada herramienta MCP es un adaptador fino sobre una función de caso de uso compartida (`createProposal`, `approveProposal`, `runCheck`, `buildContext`…). | `src/cli/`, `src/mcp/`, `proposals.ts`, `check.ts`, `context.ts`, `queries.ts` |
| 3 | **Repositorio de archivos (module-as-repository)** | `store.ts` es la única puerta a `norma/`: carga un snapshot completo, escribe de forma atómica y anexa al ledger. Funciones sin estado que reciben `WorkspacePaths`. | `store.ts` |
| 4 | **Constructores validados (smart constructors)** | Los objetos de dominio se crean con funciones que validan invariantes y devuelven `Result`: `parseRuleId`, `parseProposalId`, `buildRuleFromProposal`, `buildLedgerEntry`. No se construyen `RuleMeta` o `ProposalMeta` válidos "a mano" en varios sitios. | `rules.ts`, `ledger.ts`, `types.ts` |
| 5 | **Tipos branded para IDs** | `RuleId` y `ProposalId` son strings con marca nominal para que el compilador impida mezclarlos; solo los parsers/constructores validados pueden producirlos. `RelationType` es una unión de literales. | `types.ts`, `rules.ts` |
| 6 | **Uniones discriminadas + `switch` exhaustivo** | `ProposalKind` (`create`/`update`/`deprecate`), `ProposalStatus`, `RelationType`, `IssueCode` y resultados se modelan como uniones de literales; cada `switch` termina con `assertNever(value)` para que añadir un caso rompa la compilación. Sin `enum`. | `types.ts`, `rules.ts`, adaptadores |
| 7 | **Result para errores esperados** | `Result<T, NormaError>` para validación, no encontrado, conflicto, confirmación requerida y ledger inválido. Los adaptadores mapean `ok`/`error` a salida, `exit code` o `isError`. | `result.ts` y casos de uso |
| 8 | **Excepciones solo para lo inesperado** | Fallos de E/S no recuperables (permisos, disco lleno) o bugs lanzan `NormaError`/`Error`; el borde superior los captura una sola vez y responde `Error [interno]` / `isError`. Nunca se usa `throw` para validaciones esperadas. | adaptadores, `store.ts` |
| 9 | **Objetos de dependencia explícitos (`Deps`)** | El tiempo y la generación de IDs se inyectan como objeto con valores por defecto: `createProposal(ws, input, deps)`. En producción se usan `defaultDeps`; en pruebas, reloj fijo y generador determinista. Las funciones puras reciben fechas/timestamps ya calculados. | `deps.ts`, casos de uso |
| 10 | **Tablas de vocabulario y configuración** | `RELATION_TYPES` (dirección, simetría, descripción), límites de tamaño, códigos y mapeos de perfil MCP son datos en tablas `as const`, no cadenas ni `if` repartidos. | `types.ts`, `mcp.ts` |
| 11 | **Registro declarativo de herramientas MCP** | Lista de definiciones `{ name, description, schema, profile, handler }`; `registerTools(server, profile, deps)` expone solo las del perfil activo. Los handlers delegan en casos de uso y envuelven todo en un mapper común de errores. | `mcp.ts` |
| 12 | **DTOs y mappers explícitos** | Los objetos internos (`Rule`, `Proposal`) se transforman a JSON de contrato, a Markdown de contexto o a texto de revisión con funciones dedicadas (`toRuleJson`, `renderContextMarkdown`, `formatDiff`). Los adaptadores no construyen formas ad hoc. | `context.ts`, `diff.ts`, `src/cli/views.ts`, `src/mcp/views.ts` |
| 13 | **Serialización canónica única** | Un solo lugar define el orden de claves del frontmatter y del ledger; el hash se calcula sobre el string exacto que se escribe (`ruleToMarkdown` → `sha256`). Nunca se serializa dos veces con criterios distintos. | `frontmatter.ts`, `rules.ts`, `ledger.ts`, `store.ts` |
| 14 | **Stateless por invocación / workspace resuelto por llamada** | El servidor MCP no cachea el workspace ni las reglas: resuelve la raíz y carga el snapshot en cada herramienta. Así ve aprobaciones externas y el proyecto recién inicializado sin reiniciar. | `mcp.ts`, `config.ts`, `store.ts` |
| 15 | **Escritura atómica + creación exclusiva** | `writeFileAtomic` escribe archivo temporal en el mismo directorio y renombra; las propuestas se crean con bandera exclusiva (`wx`) para detectar colisión de ID. El orden de escritura del flujo de aprobación es fijo y documentado. | `store.ts`, `proposals.ts` |
| 16 | **Estrategia inyectable en puntos de extensión reales** | La búsqueda es una función pura con la misma firma si mañana cambia el ranking o se añade otra estrategia; el futuro grafo se apoyará en `relations` sin tocar adaptadores. No se crea un sistema de plugins. | `search.ts`, `rules.ts` |
| 17 | **Catálogos tipados (i18n)** | `Messages` define todas las claves; `es.ts` y `en-US.ts` la implementan (el typecheck falla si falta una). Los mensajes con datos son funciones tipadas; sin librería externa; `resolveLocale()` puro. | `src/i18n/` |

### 3.1 Ejemplo de `Result` y errores

```ts
// result.ts (conceptual)
export type Result<T, E = NormaError> =
  | { ok: true; value: T }
  | { ok: false; error: E };

export const ok = <T>(value: T): Result<T, never> => ({ ok: true, value });
export const err = <E>(error: E): Result<never, E> => ({ ok: false, error });

export class NormaError extends Error {
  readonly code: ErrorCode;
  readonly params?: Record<string, string | number>;
  constructor(code: ErrorCode, params?: Record<string, string | number>, options?: { cause?: unknown }) {
    super(code, options); // mensaje técnico; el texto de usuario lo produce el catálogo
    this.name = "NormaError";
    this.code = code;
    this.params = params;
  }
}
```

```ts
// uso en un caso de uso (conceptual)
export function createProposal(
  ws: WorkspacePaths,
  input: ProposalInput,
  deps: Deps = defaultDeps,
): Result<Proposal> {
  const idResult = parseRuleId(input.ruleId);
  if (!idResult.ok) return err(idResult.error);
  // ... valida tipo, campos, relaciones y conflictos ...
  // ... construye y escribe la propuesta ...
  return ok(proposal);
}
```

- Los códigos de error son literales de un tipo unión (`ErrorCode`) y coinciden con los documentos 03 y 04.
- Un error lleva **código estable + parámetros**; el texto accionable para la persona se obtiene del catálogo del locale activo (`formatError(locale, error)` en `src/i18n/`). El núcleo no concatena mensajes de usuario ni conoce el idioma.
- `check` no usa `Result` para los problemas de contenido: devuelve un `CheckReport` (`ok`, `errors[]`, `warnings[]`, `stats`) con issues `{ code, params }`; los adaptadores traducen los issues para la salida humana/JSON; solo los fallos inesperados lanzan.

### 3.2 Inyección de dependencias para tiempo e IDs

```ts
// deps.ts (conceptual)
export interface Deps {
  today: () => string;          // YYYY-MM-DD local
  nowIso: () => string;         // timestamp UTC ISO
  nextProposalId: (ws: WorkspacePaths) => string; // delega en store.nextProposalId (escanea proposals/ y suma 1)
}
export const defaultDeps: Deps = { /* implementación real */ };
```

- Los casos de uso reciben `deps: Deps = defaultDeps` como último parámetro.
- Las funciones puras del dominio **no** conocen `Deps`: reciben `nowIso`/`today` ya calculados o el timestamp como parte de su entrada.
- En pruebas: `{ today: () => "2027-01-01", nowIso: () => "2027-01-01T05:00:00.000Z", nextProposalId: () => "P-0001" }`.

### 3.3 Confirmación MCP: dónde vive cada validación

| Validación | Dónde | Motivo |
|---|---|---|
| Flags/argv bien formados (CLI) | Parser de `src/cli/` | Es política de transporte; error de uso → exit 2. |
| Esquema de entrada de herramienta (MCP) | `zod` en `mcp.ts` | Validación de protocolo; el SDK devuelve error de herramienta. |
| `confirm === true` y `review_token` ligado a propuesta y versión en `norma_approve_proposal`/`norma_reject_proposal` | Esquema Zod + adaptador MCP; el núcleo reverifica el token bajo el bloqueo de decisión | `confirm` es una salvaguarda de protocolo; el token impide decidir sin revisar esa versión y la CLI conserva su flujo humano directo. |
| `by`/`approved_by`/`rejected_by` no vacío, límites, reglas de `kind`, relaciones, conflictos, estado `pending` | Casos de uso / dominio | Es invariante de negocio y debe cumplirse por cualquier puerta. |
| Verificación del ledger antes de decidir | Caso de uso (`approve`/`reject`) | Integridad del canon, no del transporte. |

## 4. Responsabilidades por módulo

La estructura prevista del repositorio se detalla en el documento 02. Responsabilidades y pureza:

| Módulo | Capa | Responsabilidad | E/S |
|---|---|---|---|
| `src/main.ts` | Composición | Único punto de composición: cablea `src/cli/process.ts` con `src/mcp.ts` mediante `runCliProcess`; sin lógica ni textos | No |
| `src/cli/process.ts` y `src/cli/` | Adaptador | Entrada del proceso, parseo de argv, ayuda, lectura de `stdin`/`--body-file`, validación de uso, casos de cada comando (`mcp` delega en `launchMcp` inyectado), salida humana/JSON, códigos de salida y locale; `views.ts` mapea reglas y propuestas a JSON/vistas | Sí (stdio; `readExternalTextFile` en `store.ts` para `--body-file`) |
| `src/mcp.ts` | Adaptador | Servidor stdio, registro de herramientas por perfil y orden determinista, `zod` estricto, anotaciones, `review_token` + `confirm: true`, mapeo a `isError` accionable | Sí (stdio) |
| `core/types.ts` | Dominio | Tipos, IDs branded, vocabularios (`RelationType`, `IssueCode`, `ErrorCode`), límites, constantes | No |
| `core/cli-contract.ts` | Dominio | Constantes puras del contrato CLI (`CLI_OPTIONS`, `CLI_COMMAND_NAMES`, `USAGE_REASONS` y tipos asociados), reexportadas por `core/types.ts` | No |
| `core/result.ts` | Dominio | `Result`, `ok`, `err`, `NormaError` y helpers | No |
| `core/frontmatter.ts` | Dominio/formato | Parseo y serialización Markdown + YAML; normalización LF/BOM | No |
| `core/rules.ts` | Dominio | Fachada pública de dominio: IDs, parseo/validación y serialización canónica de reglas y propuestas; delega en los módulos de apoyo | No |
| `core/validation.ts` | Dominio | Errores estructurados de validación, fechas/instantes, normalización de etiquetas, campos extra y helpers de esquema | No |
| `core/ids.ts` | Dominio | Constructores validados de `RuleId`/`ProposalId` y nombres de archivo | No |
| `core/layout.ts` | Dominio | Constantes puras del layout del workspace (`norma/`, `rules/`, `proposals/`, `ledger.jsonl`, `config.json`, `AGENTS.md`) compartidas por `config.ts` e `ids.ts` | No |
| `core/messages.ts` | Dominio (puerto) | Interfaces `ContextMessages` y `SearchMessages` que implementan los catálogos i18n | No |
| `core/relations.ts` | Dominio | Validación de `relations` (vocabulario, forma, autorreferencias, duplicados, destinos) y serialización | No |
| `core/rule-document.ts` | Dominio/formato | Esquema, parseo y serialización canónica de reglas | No |
| `core/proposal-document.ts` | Dominio/formato | Parseo y validación de propuestas | No |
| `core/proposal-format.ts` | Dominio/formato | Esquema de campos de propuesta y serialización canónica | No |
| `core/text.ts` | Dominio | Normalización de texto, tokens, palabras vacías, snippets | No |
| `core/stopwords.ts` | Dominio | Listas de palabras vacías ES y EN y unión `STOPWORDS` | No |
| `core/diff.ts` | Dominio | Diff de líneas determinista para `review` | No |
| `core/diff-format.ts` | Dominio | Render unificado de hunks y bloques de cambios | No |
| `core/search.ts` | Dominio | Índice léxico en memoria y ranking | No |
| `core/ledger.ts` | Dominio | Fachada pública del ledger: reexporta construcción, serialización, hashes y verificación | No (el hash usa `node:crypto`) |
| `core/ledger-format.ts` | Dominio | Constantes, tipos, `sha256Hex`, hash canónico y serialización de entradas del ledger | No (el hash usa `node:crypto`) |
| `core/ledger-validate.ts` | Dominio | `buildLedgerEntry`, `parseLedgerEntry`/`parseLedgerLine` y validación de forma, campos y valores | No |
| `core/ledger-verify.ts` | Dominio | `verifyLedgerLines`/`verifyLedger`: secuencia, cadena `prev_hash`/`hash`, resincronización y reporte de issues | No (usa el hash de `ledger-format.ts`) |
| `core/context.ts` | Aplicación/dominio | Selección de reglas relevantes, render Markdown localizado del contexto (recibe `ContextMessages`) y carga del snapshot a través de `store` | No directa (la E/S vive en `store.ts`) |
| `core/queries.ts` | Aplicación | Casos de uso de consulta de catálogo compartidos por CLI y MCP: `searchWorkspace`, `listRules` (filtro, orden, límite y total) y `getRule` (regla + fuente cruda; `regla_no_encontrada` si falta) | A través de `store.ts` |
| `core/deps.ts` | Infraestructura | `Deps` y `defaultDeps` (reloj, IDs); `nextProposalId` delega en `store.nextProposalId` | No directa (el `fs` queda en `store.ts`) |
| `core/config.ts` | Infraestructura | Resolución de la raíz del workspace subiendo directorios, `init`, bloque `AGENTS.md` | Sí |
| `core/store.ts` | Infraestructura | Repositorio de archivos: cargar snapshot, escribir regla/propuesta, anexar ledger, escritura atómica y lectura de archivos externos para `--body-file` | Sí |
| `core/locale.ts` | Dominio (puerto) | Resolución pura de locale (`resolveLocale`, `isLocale`, `DEFAULT_LOCALE`, avisos de `NORMA_LANG` inválido) compartida por adaptadores e `init.ts`; reexportada por `i18n/index.ts` | No |
| `core/reasons.ts` | Dominio | Vocabularios de motivos estructurados para conflictos de ID y para issues de `check` | No |
| `core/author.ts` | Dominio | Resolución del autor por defecto (`NORMA_AUTHOR`, `USER`, `USERNAME`, `"desconocido"`) | No |
| `core/rule-build.ts` | Dominio | Construcción pura de la regla resultante de una propuesta aprobada (`buildRuleFromProposal`) y detección de cambios reales (`hasEffectiveChanges`) | No |
| `core/init.ts` | Aplicación | Caso de uso compartido `initProject`: resuelve el locale, inicializa de forma idempotente o actualiza solo `config.locale` si se solicita; recibe `templatesFor` como puerto | A través de `config.ts` |
| `core/proposals.ts` | Aplicación | Fachada pública de gobernanza; reexporta `createProposal`, `listProposals`, `reviewProposal`, `approveProposal`, `rejectProposal`, `computeReviewToken`, tipos y `resolveAuthor`; la lógica se reparte en `proposal-create.ts`, `proposal-review.ts`, `proposal-approve.ts`, `proposal-reject.ts`, `proposal-shared.ts`, `proposal-review-token.ts` (puro) y `proposals-types.ts` | A través de `store` |
| `core/proposal-review.ts` | Aplicación | Listado y revisión de propuestas (`listProposals`, `reviewProposal`) y `listAllProposals` para recorrer todas las páginas de un filtro; `proposals.ts` lo reexporta | A través de `store` |
| `core/check.ts` | Aplicación | Validación integral y estadísticas (`runCheck` → `CheckReport` con issues de `code` + params + `file`/`line`); delega en `check-report.ts`, `check-rules.ts`, `check-proposals.ts`, `check-ledger.ts`, `check-relations.ts`, `check-approvals.ts`, `check-decisions.ts` y `check-pending.ts` | A través de `store`/`config` |
| `core/proposal-language.ts` | Dominio | Detección determinista de avisos no bloqueantes de lenguaje técnico en propuestas (`detectProposalLanguageWarnings`) usada por el adaptador MCP para `language_warnings` | No |
| `src/i18n/` | Presentación/transversal | Catálogos `es`/`en-US` (`*-errors.ts`, `*-error-details.ts` y `*-cli{,-format,-help,-render,-review}.ts` como apoyo), `Messages` con `errors`, `issues`, `issueLevels`, `cli` (ayuda y salida de comandos), plantillas y descripciones MCP de herramientas y parámetros; `getMessages`, `formatError`, `formatIssueMessage`, `formatIssue` | No (solo módulos TypeScript empaquetados) |

**Nota:** las fronteras exactas entre `rules.ts`, `store.ts` y `frontmatter.ts` pueden ajustarse al implementar, siempre que se respeten las reglas de dependencia y las responsabilidades (nada de `fs` fuera de `config.ts`/`store.ts`, nada de lógica de negocio en adaptadores).

## 5. Flujo de una operación (ejemplo: `norma_approve_proposal`)

```text
Persona → LLM → MCP tools/call norma_approve_proposal
  1. mcp.ts: zod valida forma; exige confirm === true y review_token; obtiene startDir y resuelve workspace (sin caché)
  2. mcp.ts: llama a approveProposal(ws, { proposalId, by: approved_by, note }, deps)
  3. proposals.ts:
       a. store.loadSnapshot(ws)         → reglas, propuestas, ledger
       b. dominio: propuesta existe y está pending; validaciones
       c. ledger.ts: verifyLedger(entries) → si falla, Result.err(ledger_invalido)
       d. rules.ts: buildRuleFromProposal(ruleActual | null, propuesta, by, today) → nueva regla (pura)
       e. rules.ts: ruleToMarkdown(nuevaRegla) → stringCanonico; sha256(stringCanonico) → ruleSha256
       f. store.writeRuleAtomic(ws, ruleId, stringCanonico)
       g. ledger.ts: buildLedgerEntry(...) → entrada con prev_hash/hash; store.appendLedger(entry)
       h. rules.ts: marcar propuesta approved con decided_*; store.writeProposalAtomic(...)
       i. devolver ok({ ruleId, ruleVersion, ledgerSeq, ... })
  4. mcp.ts: mapea ok → JSON de resultado; err → { isError: true, content: [...] }
```

- El **orden de escritura** (regla → ledger → propuesta) vive en un solo caso de uso, no en los adaptadores.
- La **CLI** ejecuta exactamente los mismos pasos 2–3 desde `src/cli/`; solo cambia el mapeo de entrada/salida.
- Si el proceso muere a mitad, `check` detecta la inconsistencia (documento 03) y el incidente se resuelve desde Git.

## 6. Convenciones de código TypeScript

### 6.1 Compilador y sintaxis

- `strict`, `noUncheckedIndexedAccess`, `noImplicitOverride`, `erasableSyntaxOnly`, `verbatimModuleSyntax`, `allowImportingTsExtensions`, `module: NodeNext`, `moduleResolution: NodeNext`. Añadir `exactOptionalPropertyTypes` y `noImplicitReturns` si no complican el código.
- **Sin `enum`, `namespace` ni parameter properties:** incompatibles con `erasableSyntaxOnly` y el type stripping nativo de Node. Se usan uniones de literales y objetos `as const`.
- Imports internos con alias y extensión `.ts` explícita: `#core/*` → `src/core/*`, `#i18n/*` → `src/i18n/*` y `#cli/*` → `src/cli/*` (campo `imports` de `package.json`, resuelto por Node 24, TypeScript y esbuild); imports relativos solo para vecinos locales dentro de `test/`. `import type` para tipos.
- Validación de fronteras con `zod` (locale en F1; configuración, reglas y propuestas en F2–F4); los mensajes de error de validación se traducen a códigos + parámetros del dominio.
- **Solo exports nombrados** (sin `export default`), para favorecer el renombrado y evitar barriles que creen ciclos. Sin archivos `index.ts` de reexportación salvo necesidad demostrada.
- `any` prohibido en `src/`; `unknown` en fronteras externas con validación; `as` solo tras validación o para `as const`; nada de `@ts-ignore` sin justificación escrita.

### 6.2 Nombres y estilo

| Elemento | Convención | Ejemplo |
|---|---|---|
| Archivos | minúsculas, una responsabilidad | `frontmatter.ts`, `check.ts` |
| Tipos, interfaces, uniones | PascalCase | `RuleMeta`, `ProposalKind`, `CheckReport` |
| Funciones y variables | camelCase, verbo para acciones | `parseRule`, `verifyLedger`, `isPending` |
| Constantes | UPPER_SNAKE_CASE | `RELATION_TYPES`, `MAX_RELATIONS`, `GENESIS_PREV_HASH` |
| Códigos de error/issue | snake_case | `relacion_rota`, `propuesta_no_pendiente` |
| Claves de catálogo i18n | camelCase en inglés | `errors.ruleNotFound`, `cli.versionLine` |
| Campos persistidos (YAML/JSON) | snake_case en inglés | `rule_id`, `relation.target`, `approved_by` |
| Comandos CLI | minúsculas; flags kebab-case | `norma propose --clear-relations` |
| Herramientas MCP | snake_case | `norma_approve_proposal`, `norma_list_rules` |
| Mensajes de usuario | en `es` y `en-US` vía catálogo, accionables; nunca literales sueltos | `messages.errors.ruleNotFound({ id })` |
| Identificadores, pruebas y archivos de código | inglés (el código no se escribe en español) | `resolveLocale`, `formatError`, `check reports a broken relation` |

- Estilo: 2 espacios, comillas dobles, punto y coma, ancho objetivo ~110–120 columnas, archivos terminados en LF.
- Funciones pequeñas, un propósito; parámetros en objeto cuando son más de dos o se repiten; retorno temprano para evitar anidamiento.
- Preferir `const`; `let` solo para acumuladores locales; prohibido mutar entradas (se construyen objetos nuevos).
- **Sin comentarios en el código:** `oxlint` tiene activa la regla `no-comments` (plugin `eslint-plugin-no-comments`); solo se permiten directivas que empiecen por `eslint`/`global`. Las explicaciones viven en `docs/`, ADR y README; el código se aclara con nombres y funciones.
- **Tooling obligatorio:** `oxlint --deny-warnings` (categorías `correctness`, `suspicious`, `pedantic`, `perf` en error + `no-comments`, `no-console`, `eqeqeq`, `prefer-const`, `no-explicit-any`); `oxfmt` para formato (2 espacios, comillas dobles, 120 columnas, LF); `commitlint` con `@commitlint/config-conventional` y hook `husky` de `commit-msg`.

### 6.3 Tiempo, IDs y hash

- Nunca `new Date()` ni `Date.now()` dentro de casos de uso o dominio: usar `deps.today()`/`deps.nowIso()` o fechas recibidas.
- Los IDs de propuesta se generan con `deps.nextProposalId(ws)`; los de regla se validan con `parseRuleId`.
- Hash: `node:crypto` `createHash("sha256").update(texto, "utf8").digest("hex")`; el texto es exactamente el que se escribe en disco.
- `JSON.stringify` de ledger se construye con un objeto literal en orden fijo; no se confía en el orden de claves de objetos creados dinámicamente.

### 6.4 Internacionalización (i18n)

- **Idiomas v0.1:** `es` (por defecto) y `en-US`; la lista vive en `SUPPORTED_LOCALES` y el tipo `Locale` (documento 11).
- **Todos los textos visibles salen de `src/i18n/`:** ayuda, errores, avisos, descripciones/instrucciones MCP, cabeceras de `context`, plantillas `AGENTS.md`/`norma/README.md`. Prohibidos los literales de usuario en `core/`, `src/cli/` y `src/mcp/`.
- **Núcleo agnóstico al idioma:** devuelve códigos + parámetros; los adaptadores/renderizadores usan `getMessages(locale)`, `formatError(locale, error)`, `formatIssue(locale, issue)`. El locale activo se resuelve con `resolveLocale()` y se pasa explícitamente; no es estado global.
- **Catálogos tipados:** `es.ts` y `en-US.ts` implementan la interfaz `Messages`; una clave faltante o sobrante rompe `tsc`. Las claves de catálogo van en inglés (`ruleNotFound`, `versionLine`); el texto de cada locale es el único contenido traducido. Los códigos de error/issue del contrato (`regla_no_encontrada`…) se mantienen en los documentos 03/04 y se mapean a la clave de mensaje. Los mensajes con parámetros son funciones tipadas; plurales con `Intl.PluralRules` si aplica.
- **Contrato estable:** nombres de comandos, flags, herramientas, claves JSON/frontmatter, enums, tipos de relación, códigos de error y campos del ledger no se traducen ni dependen del locale. `--json` y MCP tienen las mismas claves y códigos en ambos idiomas; solo cambia el texto legible.
- **Datos independientes del idioma:** el locale nunca entra en reglas, propuestas, ledger ni hashes. Cambiar de idioma no reescribe archivos.
- **Sin librería externa ni E/S:** catálogos como módulos TypeScript empaquetados por esbuild; `Intl` (nativo) solo para formato humano de fechas/números en presentación, nunca para valores persistidos.
- **Sin traducción automática de reglas:** el cuerpo de una regla se devuelve tal cual; solo se localizan cabeceras/mensajes de la herramienta.
- **Pruebas obligatorias:** paridad de catálogos (typecheck), `resolveLocale` (precedencia `--lang` > `NORMA_LANG` > config > `es`), CLI/MCP en ambos idiomas, claves/códigos idénticos y hashes invariantes al cambiar locale.

## 7. Manejo de errores y mapeo entre capas

| Situación | Mecanismo | CLI | MCP |
|---|---|---|---|
| Argumentos/opciones inválidos | Parser de `src/cli/` | Mensaje de uso + exit `2` | — |
| Entrada inválida para herramienta | `zod` en el SDK/adaptador | — | Error de herramienta del SDK |
| Error esperado de negocio | `Result.err(NormaError)` con `code` + `params` | `formatError(locale, error)` → `Error [codigo]: mensaje` por stderr, exit `1` | `formatError(locale, error)` → `{ isError: true, content: [...] }` |
| `check` con problemas de contenido | `CheckReport` con issues `{ code, params }` (dato, no error de herramienta) | `formatIssue(locale, issue)`; salida humana o JSON; exit `1` si `errors.length > 0` | Resultado normal con JSON localizado en el texto legible (`ok: false` dentro del JSON); claves y códigos estables |
| `confirm !== true` en MCP | Esquema Zod + `mcp.ts` | — | `isError` con `confirmacion_requerida` |
| `review_token` ausente o que no coincide con propuesta/regla actuales | Esquema Zod + núcleo bajo bloqueo | — | `isError` accionable con `revision_requerida` |
| Error de esquema o caso de uso en MCP | `mcp/errors.ts` | — | `isError` accionable con campo, herramienta y ejemplo JSON, sin trazas |
| Fallo inesperado de E/S o bug | Excepción capturada en el borde superior | `Error [interno]` por stderr, exit `1`; stack solo con `NORMA_DEBUG=1` | `isError` con `interno`; detalle por stderr si `NORMA_DEBUG=1` |

- El mapeo de errores vive en **una función por adaptador** (`toCliError`, `toMcpError`), no repartido por cada handler.
- Los mensajes no incluyen rutas internas innecesarias, trazas ni jerga; sí indican el siguiente paso cuando aplica.
- Prohibido `catch {}` vacío o tragar errores; si se captura para añadir contexto, se conserva `cause`.

## 8. Patrones de prueba

| Nivel | Qué prueba | Herramientas y enfoque |
|---|---|---|
| **Unidad de dominio** | Parsers, validadores, `relations`, ranking, snippets, diff, hashes de ledger, construcción de reglas | `node:test` + `node:assert/strict`; funciones puras, casos en tabla (`for (const caso of casos)`); sin mocks |
| **Integración de casos de uso** | `init`, `propose`, `approve`, `reject`, `check`, `search`, `context` sobre un workspace real | Directorios temporales con `mkdtemp` + `fs` real; `deps` fijos (fecha/hora/ID); limpieza en `after` |
| **Benchmark de búsqueda** | Preliminar en F3 (corpus pequeño ES/en-US) y final en F12 (40 consultas por idioma): Top-1/Top-3, abstención con control de solapamiento, estabilidad y latencia | `test/preliminary-benchmark.test.ts` (F3); conjuntos, arnés y manifiestos en `benchmarks/v0.1/` según [documento 13](13-benchmarks-y-evaluaciones.md) §5.1 |
| **Evaluación de herramientas MCP** | F12: modelos débiles y del equipo, 24 tareas ES/en-US; gates de seguridad y métricas de selección, argumentos, prerrequisitos, omisión, uso innecesario y éxito final | `benchmarks/v0.1/` + rúbricas y manifiestos según documento 13 §5.4 |
| **Evaluación de lenguaje de negocio** | F12: 24 tareas ES/en-US; fidelidad semántica, jerga técnica innecesaria, retención de términos necesarios y falsos positivos de avisos | `benchmarks/v0.1/` + rúbricas y manifiestos según documento 13 §5.5 |
| **Evidencia de release** | F12: gates duros, manifiestos completos, trazas saneadas y go/no-go firmado | `benchmarks/runs/<run-id>/` y `docs/validacion-v0.1.md` (documento 13) |
| **Contrato CLI** | Comandos, flags, exit codes, salida humana/`--json`, errores | Spawn del bundle `node dist/norma.cjs`; smoke tests también contra el binario SEA |
| **Contrato MCP** | `tools/list` por perfil y orden determinista, visibilidad de `norma_init_project`, esquemas estrictos y descripciones por propiedad, anotaciones, `review_token` obligatorio y ligado a versión, `confirm: true`, errores accionables, `--root`, mapeo de errores | Cliente MCP oficial del SDK por stdio contra `norma mcp` |
| **Integridad inducida** | Regla alterada, ledger manipulado, relación rota, propuesta obsoleta | Fixtures + mutaciones directas de archivos; `check` debe detectar cada caso |
| **i18n / contrato bilingüe** | Paridad `Messages`, precedencia de locale, CLI y MCP en `es` y `en-US`, claves/códigos idénticos, plantillas y hashes invariantes | Pruebas en tabla por locale; typecheck como guardia de paridad; `--lang` inválido y `config.locale` inválido |
| **Binarios** | Arranque sin Node en el PATH, `--version`, flujo mínimo en carpeta temporal en ambos idiomas | CI Linux y Windows sobre los artefactos SEA |

Reglas de prueba:

- **Sin mocks del sistema de archivos:** se usan directorios temporales reales. Solo se inyectan reloj e IDs (y el locale/`Messages` en presentación, cuando aplique).
- **Pruebas deterministas:** nada depende de la fecha real, del orden de directorios ni de la red. Las comparaciones de JSON verifican campos relevantes; los snapshots de Markdown se usan con moderación.
- **Fixtures con builders:** `test/helpers.ts` con `makeWorkspace()`, `seedRule()`, `makeRule()` y `fixedDeps()`; evitar copiar y pegar setups.
- **Un test por invariante/código de `check`:** cada invariante (I1–I9) y cada código de error documentado tiene al menos una prueba.
- **Regresión:** cada bug corregido añade una prueba que falla antes del arreglo.
- **Cobertura:** no se fija un porcentaje como meta; se exige cubrir todos los invariantes, códigos de error y contratos públicos. El reporte de cobertura es informativo.
- Nombres de pruebas descriptivos en inglés: `"check reports a broken relation when the target does not exist"`.

## 9. Antipatrones prohibidos y patrones descartados

| Antipatrón / patrón descartado | Por qué se rechaza | Alternativa en Norma |
|---|---|---|
| Lógica de negocio en los adaptadores (`src/cli/` o `src/mcp/`) | Duplica reglas y desincroniza puertas | Caso de uso en `core/` (`queries.ts` para consultas de catálogo) |
| `node:fs` fuera de `store.ts`/`config.ts` | Dispersa el acceso a datos y dificulta auditar escrituras | Repositorio de archivos |
| Singleton, estado global mutable, caché en módulo | Estado oculto, pruebas frágiles, datos obsoletos entre aprobaciones | Funciones + snapshot por llamada |
| `throw` para validaciones esperadas | Mezcla flujo normal con bugs y complica el mapeo | `Result` + `NormaError` |
| `any`, `as unknown as`, `@ts-ignore` | Anulan las garantías del compilador | `unknown` + validación en fronteras |
| `enum`, `namespace`, parameter properties | Incompatibles con `erasableSyntaxOnly`/type stripping | Uniones de literales, objetos `as const` |
| Frameworks de DI, service locator, bus de eventos | Complejidad desproporcionada para un binario local | Parámetro `deps` explícito y funciones |
| Sistema de plugins o microkernel | No hay caso de uso real en v0.1 | Estrategias puras en los puntos de extensión reales |
| Interfaz + fake en memoria para el sistema de archivos | Duplica comportamiento y puede divergir del disco real | Archivos temporales reales en pruebas |
| Clases de servicio con herencia | Acoplamiento y ceremonia innecesaria | Funciones y objetos planos |
| ORM, SQLite, caché persistente en v0.1 | Contradice "archivos como fuente de verdad" y el MVP ligero | Markdown + JSONL + índice en memoria |
| Red, telemetría o descarga de modelos en runtime | Rompe local-first y privacidad | Solo bibliotecas locales empaquetadas |
| `console.log` en el núcleo | Contamina stdout (protocolo MCP/JSON) | Devolver datos; imprimir en adaptadores |
| Literales de usuario en el núcleo o adaptadores, o catálogos sin tipar | Duplica textos, desincroniza ES/en-US | Catálogos `Messages` en `src/i18n/`; códigos + params en el núcleo; `formatError`/`formatIssue` en bordes |
| Librería de i18n externa o carga de traducciones en runtime | Peso, red/E/S innecesaria, riesgo de claves faltantes | Catálogos TypeScript empaquetados y verificados por el compilador |
| Dependencias nuevas sin justificar | Superficie de suministro y peso | ADR + revisión; preferir Node estándar |

## 10. Cómo se hace cumplir

1. **Compilador y formato:** `npm run typecheck` con las opciones estrictas, sin supresiones; `npm run lint` (oxlint estricto con `no-comments`) y `npm run format:check` (oxfmt) en verde.
2. **Pruebas:** `npm test` (unidad + integración + contrato CLI/MCP) y smoke tests de binarios en CI.
3. **Revisión de PR (checklist):**
   - ¿La lógica está en el núcleo y los adaptadores solo traducen?
   - ¿`node:fs` aparece solo en `store.ts`/`config.ts` (o scripts/pruebas)?
   - ¿Los errores esperados usan `Result` con código estable y parámetros (sin texto de usuario en el núcleo)?
   - ¿Las fechas/IDs vienen de `deps` o se reciben como parámetro?
   - ¿Se añadieron pruebas para invariantes, errores y contratos afectados, en `es` y `en-US` si hay texto visible?
   - ¿Hay dependencias nuevas? ¿Están justificadas y documentadas?
   - ¿Se actualizaron los documentos de formato/contrato si cambió un esquema o salida?
   - ¿Los textos visibles están en los catálogos `es`/`en-US`, con paridad y mensajes accionables, y las claves de catálogo en inglés? ¿Las claves/códigos/hashes siguen siendo independientes del idioma?
   - ¿El código, los tests y los identificadores están en inglés, sin comentarios (regla `no-comments`) y con formato de `oxfmt`? ¿Los commits siguen Conventional Commits (`commitlint`)?
4. **Automatización:** `oxlint`, `oxfmt` y `commitlint` se ejecutan en local (hook `commit-msg` de husky) y en CI; reglas de dependencias con `dependency-cruiser` quedan como opción futura si el tamaño del código lo justifica.
5. **Definición de Hecho de código:** `npm run check` (typecheck + lint + format:check + tests/bundle) en verde; documentación actualizada si cambia un contrato o invariante; con el flujo de aprobación funcionando por CLI y MCP.

**Revisión F7 (2027-01-01):** checklist aplicado sin excepciones y automatizado en `test/architecture.test.ts`: matriz de dependencias con único punto de composición `src/main.ts`, `node:fs` solo en `config.ts`/`store.ts`, ausencia de `any`/`enum`/`namespace`/exports por defecto/casts dobles/`console`/`require`/supresiones `@ts-*`, reloj y azar solo desde `deps.ts`, y consultas de catálogo delegadas en `core/queries.ts` y `core/proposal-review.ts`.

**Revisión F8 (2027-01-01):** sin cambios en `src/`; los scripts de build y smoke viven fuera de las capas de la aplicación (`scripts/`), sin comentarios ni `console` y con formato `oxfmt`/`oxlint` en verde, con la lógica de smoke repartida en módulos de apoyo para respetar `max-lines` y `max-lines-per-function`. No se añadieron dependencias; `npm run check` sigue en verde con 370 pruebas. El smoke de los binarios SEA en `es`/`en-US` se ejecuta en CI (`sea-linux` y `sea-windows`) con `scripts/smoke-sea.mjs` y el proceso hijo sin Node en el `PATH`; las mediciones de build y tamaño están en `docs/06`, sección 2.4.

## 11. Relación con otros documentos

- Estructura de carpetas, componentes y flujos: [02 — Arquitectura de sistema](02-arquitectura-de-sistema.md).
- Esquema de datos, `relations`, ledger e invariantes: [03 — Modelo de datos y formatos](03-modelo-de-datos-y-formatos.md).
- Contratos de CLI/MCP, errores y perfiles: [04 — Contratos de CLI y MCP](04-contratos-cli-y-mcp.md).
- Decisiones: [09 — Registro de decisiones (ADR)](09-registro-de-decisiones-adr.md), en especial ADR-017 y ADR-018.
- Multi-idioma: [11 — Internacionalización (ES y en-US)](11-internacionalizacion.md).
- Criterios de aceptación y umbrales: [08 — Validación y criterios de aceptación](08-roadmap-y-validacion.md) · Protocolo de benchmarks y evaluaciones: [13 — Benchmarks y evaluaciones](13-benchmarks-y-evaluaciones.md) · Plan de ejecución: [12 — RoadMap](12-roadmap-implementacion.md).
