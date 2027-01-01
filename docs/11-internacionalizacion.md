# 11 — Internacionalización (ES y en-US)

**Versión:** 0.1 · **Fecha:** 2027-01-01 · **Estado:** requisito del usuario (multi-idioma, empezar por ES y US); F1 implementada: catálogos tipados `es`/`en-US`, `resolveLocale`, `formatError` y validación del locale con `zod`; F2 añade `config.locale`, plantillas `AGENTS.md` y `norma/README.md` en ambos idiomas y mensajes estructurados de configuración, validación y relaciones; F3 añade `Messages.context` y `Messages.search` y la búsqueda bilingüe ES/en-US sin traducir cuerpos de reglas; F4 añade `Messages.issues`, `Messages.issueLevels`, `formatIssue`/`formatIssueMessage`, motivos de validación/conflicto localizados, resolución pura de locale en `core/locale.ts` reexportada por `i18n/index.ts` y verificación de que un flujo completo de gobernanza produce bytes y hashes idénticos en `es` y `en-US`; F5 añade la ayuda general y por comando, los mensajes de salida y los errores de uso de la CLI en ambos idiomas (catálogos `es`/`en-US` ampliados en `cli`, con módulos de apoyo `*-cli*.ts`), mantiene las claves JSON idénticas entre idiomas y verifica el flujo CLI completo y la paridad de claves sobre el bundle; F6 añade `Messages.mcp` (`mcp-types.ts`, `es-mcp.ts`, `en-US-mcp.ts`) con instrucciones, títulos/descripciones de las 11 herramientas, mensajes de resultado y `next_steps` en ambos idiomas, cambio de locale en caliente con `notifications/tools/list_changed` y pruebas MCP de paridad de claves y textos; F7 consolida las pruebas i18n de cierre (`test/i18n-f7.test.ts` y pasos): paridad estructural y mapeo completo de códigos, plantillas idénticas en disco entre `init` CLI e `norma_init_project` MCP en `es`/`en-US`, `--lang`/`config.locale`/`NORMA_LANG` inválidos en ambos adaptadores, precedencia de locale, claves/códigos idénticos con textos localizados distintos e invariancia de hashes tras lecturas en ambos idiomas y cambios de locale; F8 añade el smoke de los binarios SEA Linux/Windows en `es`/`en-US` (CLI y MCP) sin Node en el `PATH`. La alineación v0.1.1 con `REG-MCP-001` añade descripciones por propiedad, nombres `norma_*`, mensajes de error accionables y `review_token` estable entre idiomas; no declara hecha la evaluación con modelos de F12.

## 1. Alcance e interpretación

- **Idiomas soportados en v0.1:** `es` (español, idioma por defecto) y `en-US` (inglés de Estados Unidos). En este documento "ES" = español y "US" = `en-US`.
- **Qué significa multi-idioma:** la interfaz de la herramienta (CLI), las herramientas y descripciones MCP, las plantillas generadas (`AGENTS.md`, `norma/README.md`) y la documentación de usuario están disponibles en ambos idiomas.
- **El contenido de negocio no se traduce:** las reglas y propuestas las escribe su autor en el idioma que quiera (ES, en-US u otro). Norma no traduce automáticamente reglas ni mantiene copias paralelas.
- **Sin coste ni red:** catálogos de mensajes empaquetados en el binario; sin servicios de traducción, descargas ni cuentas.
- **Contrato estable independiente del idioma:** comandos, flags, claves JSON/frontmatter, valores de enum, tipos de relación, códigos de error y campos del ledger no cambian con el idioma.

## 2. Qué se traduce y qué no

| Se localiza (ES / en-US) | No se localiza (contrato estable) |
|---|---|
| Ayuda y mensajes de la CLI (humanos) | Nombres de comandos y flags (`init`, `--lang`, `--clear-relations`…) |
| Mensajes de error y avisos mostrados al usuario | Códigos de error e issue (`regla_alterada`, `relacion_rota`, `confirmacion_requerida`…) |
| Títulos, descripciones de herramientas y de cada propiedad de sus esquemas, instrucciones, mensajes y errores MCP | Nombres de herramientas (`norma_context`, `norma_approve_proposal`, `norma_init_project`…), claves y restricciones de esquemas, anotaciones y `review_token` |
| Instrucciones del servidor MCP | Claves JSON (`proposal_id`, `ledger_seq`, `not_found`…), `ok`, `count` |
| Plantillas generadas: bloque de `AGENTS.md`, `norma/README.md`, mensajes de `init` | Campos del frontmatter (`id`, `title`, `relations`, `relation.type`, `status`…) |
| Cabeceras y textos fijos del Markdown de `norma_context` (y CLI `context`) | Valores de enum (`active`, `deprecated`, `pending`, `approved`, `rejected`, `create`, `update`, `deprecate`) |
| Campo `message`/`description` legible dentro de JSON y resultados MCP | Tipos de relación (`depends_on`, `exception_to`, `supersedes`, `refines`, `part_of`, `related_to`) |
| README y guía de usuario (ES y en-US); notas de release bilingües | Cuerpo de reglas, propuestas, títulos, etiquetas, snippets y cuerpos devueltos por `norma_context`/`norma_get_rule` |
| Formato humano de fechas/números (solo presentación) | IDs, hashes, timestamps ISO, `seq`, nombres de archivo y valores del ledger |

- **Claves y códigos iguales en ambos idiomas:** `--json` de la CLI y las respuestas MCP tienen exactamente las mismas claves y códigos en `es` y `en-US`; solo cambia el texto legible (mensajes, descripciones, cabeceras).
- **Los datos persistidos no dependen del idioma:** cambiar el locale **nunca** reescribe reglas, propuestas ni ledger, ni altera sus hashes. El locale no forma parte de `rule_sha256` ni de las entradas del ledger.

## 3. Configuración y resolución del locale

### 3.1 Archivo de configuración

`norma/config.json` gana un campo opcional `locale` (compatible con `schema_version: 1`):

```json
{
  "schema_version": 1,
  "locale": "es"
}
```

| Campo | Tipo | Obligatorio | Descripción |
|---|---|---|---|
| `locale` | `"es" \| "en-US"` | no | Idioma de la interfaz del workspace. Ausente = `es`. Un valor no soportado produce `config_invalida`. |

- **Por defecto:** `es`. Un workspace existente sin `locale` se comporta como `es`.
- El `locale` del workspace es independiente del idioma en que estén escritas las reglas.

### 3.2 Precedencia

Para CLI y MCP, el locale activo se resuelve en este orden (gana el primero presente):

1. Flag `--lang <locale>` de la invocación (CLI o `norma mcp`).
2. Variable de entorno `NORMA_LANG`.
3. Campo `locale` de `norma/config.json` del workspace activo.
4. Valor por defecto `es`.

- `--lang` con un valor no soportado: error de uso (CLI, exit `2`; MCP, error de configuración al arrancar o `isError` de validación según el caso).
- `NORMA_LANG` con valor no soportado: se ignora con aviso por `stderr` y se continúa con la siguiente fuente.
- `locale` inválido en `config.json`: `config_invalida`.
- `--help` y `--version` usan `--lang` > `NORMA_LANG` > `es` (no dependen de que exista un workspace).

### 3.3 CLI

- `--lang <es|en-US>` es una opción global de `norma` (ayuda, mensajes, errores y salida humana).
- `norma init --lang en-US` crea `norma/config.json` con `"locale": "en-US"` y genera las plantillas (`AGENTS.md`, `norma/README.md`) en ese idioma. Sin `--lang`, usa `NORMA_LANG` o `es`. Reejecutar `init` no sobrescribe un `config.json` existente.
- Cambiar de idioma más tarde: editar `locale` en `norma/config.json`, usar `--lang` o `NORMA_LANG`, o —desde MCP— llamar a `norma_init_project` con el nuevo `locale` en el perfil completo (actualiza solo `config.locale`; la herramienta solo se muestra en `tools/list` cuando aún no hay workspace y se oculta después). Un comando dedicado de configuración queda fuera de v0.1.
- En F5, todos los comandos `init`, `check`, `search`, `show`, `list`, `context`, `propose`, `review`, `approve`, `reject` y `help` resuelven el locale con la precedencia indicada (`--lang` > `NORMA_LANG` > `config.locale` > `es`); `--help`, `--version` y `help <comando>` usan `--lang` > `NORMA_LANG` > `es` sin necesitar workspace. `--lang` inválido produce error de uso localizado (código 2), `NORMA_LANG` inválido avisa por stderr en el locale activo y continúa. Las claves y valores de enum de `--json` son estables entre idiomas; solo cambian textos legibles, etiquetas de estado y las cabeceras del diff (`actual`/`propuesto` frente a `current`/`proposed`).

### 3.4 MCP

- `norma mcp --lang <es|en-US>` fija el locale del servidor (precedencia de la sección 3.2).
- **Servidor sin inicializar:** usa `--lang` > `NORMA_LANG` > `es` para instrucciones, descripciones y mensajes.
- **`norma_init_project locale?`:** guarda el locale en `norma/config.json` al inicializar y solo se muestra en `tools/list` cuando no existe workspace en el perfil completo. En un workspace ya inicializado, si se invoca en el perfil completo, pasar `locale` actualiza solo `config.locale` (sin tocar reglas, propuestas ni ledger; equivale a cambiar el idioma del workspace desde el chat). Si el locale activo cambia, las respuestas siguientes usan el nuevo idioma y el servidor emite `notifications/tools/list_changed` (si el cliente lo soporta) para que refresque descripciones; si no lo soporta, las descripciones se actualizan al reconectar.
- **Descripciones e instrucciones:** títulos, descripciones de las 11 herramientas (4–6 frases con disparadores, contraste y ejemplo en ambos idiomas), descripciones de cada propiedad de sus esquemas y las instrucciones numeradas del servidor se generan en el locale activo a partir de los catálogos. Los **nombres** de herramientas, las claves y restricciones de los esquemas (`additionalProperties: false`, `const: true`, enums, límites), las anotaciones MCP y el `review_token` son estables entre idiomas.
- **Cambio de idioma en caliente:** los handlers leen el locale activo en cada llamada; no se cachean mensajes antiguos en respuestas.

## 4. Catálogos y arquitectura de código

```text
src/i18n/
├── types.ts      # Locale = "es" | "en-US"; interfaz Messages (estructura de claves, incluida CliMessages)
├── es.ts         # catálogo español (implementa Messages)
├── es-errors.ts  # mensajes de error del catálogo español
├── es-cli.ts, es-cli-format.ts, es-cli-help.ts, es-cli-render.ts, es-cli-review.ts   # ayuda y salida de CLI en español
├── en-US.ts      # catálogo inglés US (implementa Messages)
├── en-US-errors.ts, en-US-cli*.ts                                  # equivalentes en inglés US
└── index.ts      # SUPPORTED_LOCALES, resolveLocale(), getMessages(), formatError(), formatIssue()
```

- **Catálogos tipados:** `es.ts` y `en-US.ts` implementan la misma interfaz `Messages`; si falta una clave o sobra una, **falla el typecheck**. Las claves de catálogo van en inglés (`errors.ruleNotFound`, `cli.versionLine`); los códigos de error/issue del contrato se mantienen en sus valores documentados (documentos 03/04) y se mapean a la clave mediante `ERROR_MESSAGE_KEY_BY_CODE`. No se usa una librería externa de i18n; el locale se valida con `zod` (`z.enum(SUPPORTED_LOCALES)`).
- **Mensajes con parámetros:** las entradas que interpolan datos son funciones tipadas (p. ej. `ruleNotFound: (id: string) => string`); para plurales se usa `Intl.PluralRules` si hace falta. Fechas/números solo se formatean con `Intl` en presentación; los datos guardados siguen en ISO.
- **El núcleo no contiene textos de usuario:** devuelve **códigos + parámetros** (`NormaError` con `code` y `params`; issues de `check` con `code`, `severity`, `params`, `file` y `line` cuando aplica). Los adaptadores y renderizadores aplican el catálogo (`formatError(locale, error)`, `formatIssueMessage(locale, issue)`, `formatIssue(locale, issue)`, `messages.context.*`, `messages.search.*`, descripciones MCP). `Messages.issues` e `Messages.issueLevels` están tipados en `i18n/types.ts` y se mapean desde `ISSUE_MESSAGE_KEY_BY_CODE`; `es-errors.ts` y `en-US-errors.ts` separan el catálogo de errores por límite de líneas y delegan el detalle de validación en `es-error-details.ts`/`en-US-error-details.ts`; los mensajes de error MCP son accionables (qué pasó, herramienta siguiente y ejemplo JSON) en ambos idiomas, con el mismo código estable (`revision_requerida`, `validacion`, etc.). El puerto `ContextMessages` (y `SearchMessages`) vive en `core/messages.ts`; `core/context.ts` recibe `ContextMessages` como parámetro, `core/init.ts` recibe `templatesFor` como función del catálogo y ningún módulo de `core/` importa `#i18n/` (ni siquiera como tipo); el test de arquitectura lo verifica sin excepciones.
- **Plantillas:** el bloque de `AGENTS.md` y el `README.md` que crea `init` son funciones del catálogo (`messages.templates.agentsBlock()`, `messages.templates.normaReadme()`).
- **Sin E/S de catálogos:** se importan como módulos TypeScript y esbuild los incluye en el bundle; no se leen archivos de idioma en runtime.
- **Fallback:** si en tiempo de ejecución faltara una clave (no debería ocurrir por el tipado), se usa `es`; las pruebas de paridad y el typecheck lo impiden en CI.
- `resolveLocale({ flag?, env?, config? })` es una función pura (implementada en `core/locale.ts` y reexportada desde `i18n/index.ts`) que devuelve un `LocaleResolution` (`Result` con aviso opcional): `{ ok: true, value: { locale, source, warning? } }` o `{ ok: false, error, warning? }`. `--lang` inválido devuelve `error` con código `uso`; `NORMA_LANG` inválido devuelve `warning` (`invalid_env_locale`) y continúa con la siguiente fuente; `config.locale` inválido devuelve `error` con código `config_invalida`. Se prueba con casos de precedencia, valores vacíos y tipos no textuales; el caso de uso `initProject` la aplica tanto al crear un workspace como al resolver el locale activo de uno existente.

## 5. Búsqueda y contenido multilingüe

- **Búsqueda independiente del idioma de interfaz:** el motor léxico soporta consultas y documentos en ES y en-US en el mismo workspace:
  - normalización de acentos/diacríticos y mayúsculas;
  - palabras vacías de español e inglés (`core/stopwords.ts`) y eliminación de tokens de un carácter;
  - reducción simple de plural determinista e independiente del idioma (`-ies` → `-y`; `-es` tras `ion`, `ss`, `us` largo, `x`, `z`, `ch` o `sh`; `-s` final si longitud > 4 y no termina en `ss`), aplicada igual a consulta y documento, más coincidencia por prefijo (peso 0.6);
  - pesos por campo (title 4, tags 3.5, id 3, scope 2.5, body 1), TF saturado y cobertura sin cambios; detalle exacto en el documento 04, sección 2.4.
- **El cuerpo de la regla no se traduce:** si una regla está en español y la interfaz en `en-US`, se devuelve su texto original; solo se traducen las cabeceras del contexto (`Messages.context`), los estados (`activa`/`active`, `deprecada`/`deprecated`) y los mensajes de ausencia de `norma_context`/`norma_search_rules`. Ejemplo de contexto en `en-US`: `# Business context (Norma)`, `Task: …`, `Source: norma/rules/ · Relevant active rules: N`, `## [ID] Título`, `- Version: N · Status: active · Owner: …`, `- Tags: … · Scope: …`.
- **Abstención y `not_found`:** si la consulta o tarea no produce tokens tras la normalización o ninguna regla coincide léxicamente, `norma_search_rules` devuelve `not_found` y `norma_context` devuelve `markdown` con el mensaje accionable localizado (`Messages.search.notFoundMessage` / `Messages.context.notFoundMessage`); no hay umbral de puntuación.
- **Sin búsqueda semántica ni traducción automática en v0.1:** una consulta en inglés no encuentra por sinónimos una regla escrita solo en español salvo coincidencia léxica; se mitiga con etiquetas/ámbito consistentes y se mide con el benchmark en ambos idiomas. Sinónimos configurables quedan para después.
- **Plantillas generadas:** `AGENTS.md` y `norma/README.md` se generan en el locale del workspace; el bloque de `AGENTS.md` incluye las mismas reglas de gobernanza en ambos idiomas.

## 6. Documentación y releases

- **README bilingüe:** `README.md` (español, principal) y `README.en-US.md` (inglés US), enlazados entre sí.
- **Guía de usuario bilingüe:** `docs/usuario/guia.es.md` y `docs/usuario/guia.en-US.md` (inicio rápido en WSL, conversación MCP de ejemplo, comandos CLI de referencia).
- **Documentación de arquitectura:** puede permanecer en español durante v0.1; su traducción al inglés es un entregable posterior (ver RoadMap, documento 12). Lo que se publique como documentación de usuario debe existir en ambos idiomas.
- **Notas de release:** bilingües ES/en-US en cada versión.
- **Atribución de firmas:** textos legales/licencias (Apache-2.0, atribución de SignPath) no se traducen; se conserva el texto oficial.

## 7. Pruebas y aceptación

| Prueba | Criterio |
|---|---|
| Paridad de catálogos | `tsc --noEmit` falla si falta una clave o un parámetro en `es` o `en-US`. |
| Resolución de locale | Casos para `--lang` > `NORMA_LANG` > config > `es`; valores inválidos producen el error/aviso especificado. |
| CLI en ambos idiomas | `--help`, errores, `init`, `check`, `propose`, `review`, `approve`, `reject` revisados en `es` y `en-US`. |
| MCP en ambos idiomas | `tools/list` con las 10 herramientas de workspace en orden determinista (`norma_init_project` solo sin workspace), 8/7 en perfiles restringidos; descripciones de herramientas y de todas las propiedades de los esquemas en el idioma activo; mismos nombres, esquemas, anotaciones, `review_token` y códigos; errores accionables. La evaluación con modelos débiles de `REG-MCP-001` §7 sigue pendiente en F12. |
| Contrato estable | Para la misma operación, las claves JSON y códigos son idénticos en ambos locales; solo cambian textos legibles. |
| Invariante de datos | Cambiar el locale no modifica archivos de `rules/`, `proposals/` ni `ledger.jsonl` ni sus hashes. |
| Cierre F7 | `test/i18n-f7.test.ts` verifica paridad estructural y de códigos, plantillas idénticas CLI/MCP en ambos idiomas, valores inválidos de `--lang`/`config.locale`/`NORMA_LANG`, precedencia, claves/códigos idénticos y hashes invariantes. |
| Cierre F8 | `scripts/smoke-sea.mjs` ejecuta CLI y MCP en `es` y `en-US` sobre `dist/norma-linux-x64` y `dist/norma-win-x64.exe` (CI `sea-linux`/`sea-windows`), con el proceso hijo sin Node en el `PATH`; `--help`/`--version` y respuestas salen en el idioma activo. |
| Plantillas | `init --lang es` y `init --lang en-US` generan `AGENTS.md` y `norma/README.md` en el idioma correcto, con los mismos marcadores `<!-- norma:start/end -->`. |
| Búsqueda | El benchmark de 40 consultas por idioma (ES y en-US) cumple los umbrales de la sección 2 del documento 08, con control de solapamiento en la abstención. En F3 se ejecuta la prueba preliminar con corpus pequeño (`test/preliminary-benchmark.test.ts`); la validación completa es F12. |
| Herramientas MCP y lenguaje | Las evaluaciones con modelos débiles y del equipo se ejecutan en `es` y `en-US` según los documentos 08 §2.6 y 13 §5.4–5.5; los conjuntos declaran cobertura y resultados por idioma. |
| Documentación | README y guía de usuario existen en ambos idiomas y sus enlaces relativos funcionan. |

## 8. Evolución futura (fuera de v0.1)

- Añadir locales adicionales (p. ej. `es-419`, `pt`, `fr`) creando un nuevo catálogo que implemente `Messages` y registrándolo en `SUPPORTED_LOCALES`; sin cambiar el formato de datos.
- Herramienta/comando de configuración para cambiar el locale sin editar archivos.
- Sinónimos/alias entre idiomas para búsqueda; traducciones oficiales de documentación de arquitectura.
- Traducción de reglas: nunca automática por defecto; si se necesita, se haría como propuestas explícitas y aprobadas, no como copia oculta.

## 9. Decisiones abiertas

1. Confirmar que "ES" = español (neutro) y "US" = `en-US` (inglés de EE. UU.).
2. Confirmar `es` como locale por defecto (recomendado para el usuario actual; `en-US` puede seleccionarse en `init --lang en-US`).
3. Confirmar que la documentación de arquitectura puede seguir en español durante v0.1 y que README/guía de usuario se traducen desde el primer release.
4. Validación humana de los textos en `en-US` por una persona con nivel fluido antes del release (los catálogos generados por IA deben revisarse). En F9 la puerta quedó cubierta por decisión explícita del dueño (2027-01-01) sin ejecutar la revisión humana; se mantiene como recomendación para textos futuros.
