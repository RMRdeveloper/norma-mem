# 03 — Modelo de datos y formatos

**Versión:** 0.1 · **Fecha:** 2027-01-01 · **Estado:** especificación vigente; formatos, validación y serialización de reglas/propuestas implementados en F2 (2027-01-01); construcción, hash encadenado y verificación pura del ledger implementados en F3 (2027-01-01); casos de uso de gobernanza y `check` integral implementados en F4 (2027-01-01); comandos CLI sobre esos formatos implementados en F5 (2027-01-01), con salida humana/JSON localizada; en v0.1.1 se añaden a las propuestas `update`/`deprecate` los campos base `base_version`/`base_sha256`, el bloqueo de decisión con diario roll-forward y las lecturas fail-closed (`memoria_ilegible`).

## 1. Estructura en el workspace del usuario

`norma init` (o `norma_init_project` por MCP) crea esta estructura en la **raíz del workspace** activo. Un workspace es una carpeta que contiene `norma/config.json`; puede ser un proyecto único (un repo) o una carpeta madre con varios repos hijos:

```text
<workspace>/                  # p. ej. /work/app (proyecto único) o /work/acme (varios repos)
├── AGENTS.md                 # bloque de protocolo Norma entre marcadores (lo crea/actualiza init)
├── norma/
│   ├── config.json           # configuración mínima
│   ├── README.md             # guía breve del flujo
│   ├── ledger.jsonl          # libro de aprobaciones y rechazos (se crea vacío)
│   ├── proposals/            # propuestas del workspace: P-0001.md, P-0002.md, ...
│   │   └── P-0001.md
│   └── rules/                # reglas canónicas del workspace: <ID>.md
│       └── REG-FAC-001.md
├── api/                      # (multi-repo) repo Git independiente, sin norma/ propia
└── web/                      # (multi-repo) repo Git independiente, sin norma/ propia
```

Reglas de localización:

- La **raíz del workspace** se detecta buscando `norma/config.json` en el directorio inicial y sus padres; gana el más cercano. Cualquier subcarpeta (incluidos los repos hijos) usa ese workspace.
- `--root <dir>` o la variable `NORMA_ROOT` fijan el punto de partida; el `cwd` del proceso es el valor por defecto.
- **Un workspace = un canon, un conjunto de propuestas y un ledger.** No hay memorias por repo en v0.1; para distinguir el alcance de una regla dentro del workspace se usan `scope` y `tags`.
- En un proyecto único, `norma/` vive dentro del repo del proyecto. En un workspace multi-repo, `norma/` puede ser un repositorio Git propio (p. ej. `acme/norma/`) para versionar y compartir la memoria sin acoplar los repos hijos; `init` no ejecuta `git init`.
- Las rutas dentro de `norma/` son fijas en v0.1 (sin personalización de directorios).
- Todos los archivos son UTF-8; se aceptan CRLF al leer y se escribe LF.

### `norma/config.json`

```json
{
  "schema_version": 1,
  "locale": "es"
}
```

| Campo | Tipo | Obligatorio | Descripción |
|---|---|---|---|
| `schema_version` | entero | sí | Debe ser `1`; permite evolución futura del formato. |
| `locale` | `"es" \| "en-US"` | no | Idioma de la interfaz del workspace (documento 11). Ausente = `es`; valor no soportado → `config_invalida`. El locale no forma parte de las reglas ni de los hashes. |

El `locale` se resuelve con la precedencia `--lang` > `NORMA_LANG` > `config.locale` > `es` (documento 11). No se escribe en reglas, propuestas ni ledger; cambiar de idioma no modifica archivos ni hashes.

### `norma/ledger.jsonl`

Un objeto JSON por línea, sin BOM, con salto de línea final. Se crea vacío en `init`. Cada aprobación o rechazo añade exactamente una línea.

## 2. Reglas canónicas (`norma/rules/<ID>.md`)

Archivo Markdown con frontmatter YAML delimitado por `---`.

### 2.1 Ejemplo

```markdown
---
id: REG-FAC-001
title: Facturación mensual
status: active
version: 2
owner: Finanzas
source: Política de facturación v3, sección 2
tags:
  - facturacion
  - facturas
scope:
  - billing
updated_at: "2027-01-01"
approved_by: "Ana Pérez"
---

Las facturas se emiten el último día hábil de cada mes.

Los clientes con contrato anual reciben una factura anual consolidada, salvo que hayan solicitado facturación mensual por escrito.
```

### 2.2 Esquema

| Campo | Tipo | Obligatorio | Regla de validación |
|---|---|---|---|
| `id` | string | sí | Patrón `^[A-Z][A-Z0-9]*(?:-[A-Z0-9]+)+$` (p. ej. `REG-FAC-001`). Único. El archivo debe llamarse `<id>.md`. |
| `title` | string | sí | No vacío; máximo 200 caracteres. |
| `status` | string | sí | `active` o `deprecated`. |
| `version` | entero | sí | ≥ 1; se incrementa en cada aprobación que modifica la regla (incluida la deprecación). |
| `owner` | string | sí | No vacío; rol o equipo responsable (máximo 120 caracteres). |
| `tags` | lista de strings | sí (puede ser `[]`) | Normalizada: sin vacíos, sin duplicados sin distinguir mayúsculas. Máximo 30 etiquetas. |
| `scope` | lista de strings | sí (puede ser `[]`) | Igual que `tags`; dominios o áreas de aplicación. |
| `relations` | lista de objetos `{type, target}` | no | Enlaces tipados a otras reglas para agrupación y grafo futuro (ver 2.2.1). Ausente equivale a `[]`. Máximo 30; sin duplicados ni autorreferencias; cada `target` debe existir. |
| `updated_at` | fecha `YYYY-MM-DD` | sí | Fecha local del día de la aprobación. |
| `approved_by` | string | sí | Identidad declarada de quien aprobó la última versión. Máximo 120 caracteres. |
| `source` | string | no | Referencia libre a documento o política de origen. Máximo 500 caracteres. |

- **Campos desconocidos:** se conservan en la regla y se emite un aviso en `check` (compatibilidad hacia adelante); no invalidan el archivo.
- **Cuerpo:** Markdown libre no vacío; máximo 65 536 caracteres (64 KiB). Para reglas activas no puede quedar vacío.
- **Orden canónico de serialización:** `id`, `title`, `status`, `version`, `owner`, `source` (si existe), `tags`, `scope`, `relations` (solo si no está vacía), `updated_at`, `approved_by`; los campos extra se añaden al final en orden alfabético.
- **Edición directa:** una persona *puede* editar un archivo a mano, pero `check` lo marcará como deriva hasta que el cambio se formalice mediante una propuesta aprobada. El flujo esperado es siempre propuesta → aprobación.

### 2.2.1 Relaciones y agrupación (preparado para grafo)

Cada regla (o documento de negocio) es un **nodo con ID estable**. Toda la información para agrupar y construir un grafo futuro vive en el **frontmatter**, sin base de datos:

- **Agrupación laxa:** `tags` (etiquetas) y `scope` (dominios o áreas de aplicación) permiten agrupar, filtrar y clusterizar documentos aunque no haya un enlace explícito entre ellos. No son aristas tipadas.
- **Enlaces tipados:** `relations` declara aristas dirigidas desde esta regla hacia otras reglas existentes. Es la fuente canónica de aristas para un futuro grafo; no se parsea el cuerpo Markdown para construir el grafo.

```yaml
# fragmento de REG-DESC-002.md
id: REG-DESC-002
title: Descuento en campaña de lanzamiento
tags: [descuentos]
scope: [ventas, api]
relations:
  - type: exception_to
    target: REG-DESC-001
  - type: depends_on
    target: REG-CLI-001
  - type: related_to
    target: REG-FAC-001
```

| `type` | Significado | Dirección | Ejemplo |
|---|---|---|---|
| `depends_on` | A requiere o presupone B | A → B | Una regla de envío depende de la política de impuestos. |
| `exception_to` | A es una excepción a B | A → B | El descuento de campaña es excepción al límite general. |
| `supersedes` | A sustituye a B (normalmente B queda deprecada) | A → B | Nueva política de devoluciones que sustituye a la anterior. |
| `refines` | A concreta o detalla B | A → B | Regla de comisión anual que concreta la política general. |
| `part_of` | A forma parte de un documento o marco B | A → B | Subregla que pertenece a un manual de procedimientos. |
| `related_to` | Relación general, sin dependencia formal | A ↔ B (semánticamente simétrica) | Dos reglas de facturación relacionadas. |

Reglas de las relaciones:

1. **Se declaran solo en la regla origen**; las vistas inversas se calculan al consultar (p. ej., si A es `exception_to` B, B muestra "excepciones: A"). No se duplican en ambos archivos.
2. `related_to` se almacena una sola vez (en A o en B) y se interpreta como bidireccional; las demás son dirigidas.
3. `target` debe ser un ID de regla existente en el workspace (activa o deprecada). Al proponer una regla nueva, los destinos ya deben existir; si dos reglas nuevas deben enlazarse, se crea primero una y luego se propone la actualización de la otra.
4. Prohibidos: `target` inexistente, autorreferencia (`target == id`), `type` fuera del vocabulario, pares `(type, target)` duplicados y más de 30 relaciones por regla.
5. Relacionar con una regla `deprecated` es válido (p. ej. `supersedes`), pero `check` lo emite como aviso `relacion_con_deprecada` para revisar si el enlace sigue vigente.
6. `relations` se expone en `norma show`/`norma_get_rule` y en el JSON de reglas. En v0.1 no hay consulta de grafo ni recorrido de vecinos; el futuro comando/herramienta de solo lectura `graph`/`neighbors` (post-MVP) recorrerá estas aristas y podrá agrupar por `tags`/`scope` sin cambiar el formato.

### 2.3 Estado de una regla

```mermaid
stateDiagram-v2
    [*] --> active: approve (create, v1)
    active --> active: approve (update, v+1)
    active --> deprecated: approve (deprecate, v+1)
    deprecated --> [*]
```

- Una regla `deprecated` se conserva en el repositorio y en el ledger; no se borra.
- `norma_search_rules` y `norma_context` (y sus equivalentes CLI `search` y `context`) excluyen reglas deprecadas por defecto; `show` sigue mostrándolas.

## 3. Propuestas (`norma/proposals/<P-ID>.md`)

Intentos de cambio creados por agentes o personas. **Nunca modifican reglas ni ledger por sí mismos.**

### 3.1 Identificador

- Formato `P-` seguido de número con al menos 4 dígitos: `P-0001`, `P-0002`, …
- Los IDs de propuesta son únicos dentro del workspace (no hace falta prefijo por repo).
- Al crear una propuesta se toma el mayor número existente en `proposals/` y se suma 1.
- Limitación conocida: la creación de propuestas no toma el bloqueo de decisión; dos procesos creando propuestas en el mismo instante podrían colisionar en el número de propuesta. El archivo se crea con exclusión (`wx`): si el destino ya existe, la creación falla con `conflicto_id` sin sobrescribirlo. Las decisiones sí se serializan (ver 4.5).

### 3.2 Esquema

| Campo | Tipo | Obligatorio | Descripción / validación |
|---|---|---|---|
| `id` | string | sí | `^P-\d{4,}$`; coincide con el nombre del archivo. |
| `kind` | string | sí | `create`, `update` o `deprecate`. |
| `status` | string | sí | `pending` al crear; `approved` o `rejected` tras la decisión. |
| `rule_id` | string | sí | Regla que se crea (create) o se modifica/depreca (update/deprecate). Patrón de ID de regla. |
| `title` | string | sí | Título propuesto. En `update`, si el autor no lo indica, se copia el título actual; en `deprecate`, el actual. |
| `author` | string | sí | Quien propone (agente o persona). Por defecto `NORMA_AUTHOR`, `USER`/`USERNAME` o `"desconocido"`. |
| `created_at` | timestamp ISO 8601 UTC | sí | Generado al crear. |
| `owner` | string | create: sí · update: no | Responsable propuesto. En `update`, si se omite se conserva el actual. |
| `tags` | lista | no | Si se omite en `update`, se conservan las actuales; en `create` por defecto `[]`. |
| `scope` | lista | no | Igual que `tags`. |
| `relations` | lista de `{type, target}` | no | Enlaces tipados propuestos (ver 2.2.1). En `update`, si se omite se conservan los actuales; `relations: []` los elimina. En `create`, ausente = ninguno. |
| `source` | string | no | Si se omite en `update`, se conserva la actual. |
| `rationale` | string | no | Por qué se propone el cambio (máximo 2000 caracteres). |
| `base_version` | entero ≥ 1 | `update`/`deprecate` al crear; opcional al leer | Versión de la regla sobre la que se creó la propuesta. `create` no lo lleva. Debe formar pareja con `base_sha256`; una propuesta `update`/`deprecate` sin ambos campos (archivo anterior a v0.1.1) se rechaza al aprobar con `propuesta_desactualizada`. |
| `base_sha256` | hex de 64 en minúsculas | `update`/`deprecate` al crear; opcional al leer | SHA-256 de los bytes exactos de la regla base (mismo cálculo que `rule_sha256` del ledger). Al aprobar se compara con la versión y el hash actuales; si no coinciden, la decisión falla con `propuesta_desactualizada` sin escribir. |
| `decided_by` | string | tras decisión | Identidad declarada de quien aprobó o rechazó. |
| `decided_at` | timestamp ISO 8601 UTC | tras decisión | Momento de la decisión. |
| `decision_note` | string | no | Nota de aprobación o motivo de rechazo (máximo 2000 caracteres). |

### 3.3 Reglas por tipo de propuesta

| `kind` | Requisitos al proponer | Efecto al aprobar |
|---|---|---|
| `create` | `rule_id` válido; no existe `rules/<rule_id>.md`; ninguna propuesta pendiente `create` con el mismo `rule_id`; `title`, `owner` y cuerpo no vacíos; cada `relation.target` existe y no es el propio `rule_id`. | Crea `rules/<rule_id>.md` con `version: 1`, `status: active`, `updated_at: hoy`, `approved_by: <by>`. `tags`/`scope` ausentes → `[]`; `relations` ausente → ninguna. |
| `update` | La regla existe y está `active`; cuerpo no vacío; el resultado (cuerpo + campos modificados) debe diferir del actual (si todo queda idéntico, se rechaza al proponer); si se envían `relations`, sus destinos existen, no son la propia regla y no se duplican. | Sustituye título, owner, tags, scope, relations, source (los omitidos conservan el valor actual; `relations: []` las elimina) y cuerpo; `version: actual + 1`; `status: active`; `updated_at: hoy`; `approved_by: <by>`; conserva campos extra. |
| `deprecate` | La regla existe y está `active`; el cuerpo es opcional (motivo). | Marca `status: deprecated`; `version: actual + 1`; conserva el cuerpo y las relaciones; actualiza `updated_at` y `approved_by`; conserva el resto de campos. |

Límites de tamaño al crear: `title` ≤ 200, cuerpo ≤ 65 536, `rationale` ≤ 2000, `author` y `owner` ≤ 120, `source` ≤ 500, `tags`/`scope` ≤ 30 elementos de ≤ 40 caracteres, `relations` ≤ 30 elementos `{type, target}` con `target` de ≤ 64 caracteres, `rule_id` ≤ 64. Los mismos límites se aplican al construir la regla al aprobar.

### 3.4 Ejemplo: propuesta de creación

```markdown
---
id: P-0001
kind: create
status: pending
rule_id: REG-DESC-001
title: Descuento máximo por pedido
author: agente-opencode
created_at: "2027-01-01T05:10:00.000Z"
owner: Ventas
tags:
  - descuentos
scope:
  - ventas
rationale: El equipo comercial pidió dejar explícito el límite de descuento.
---

El descuento manual máximo por pedido es del 15 % sobre el subtotal.

Los descuentos superiores requieren aprobación de dirección comercial.
```

### 3.5 Ejemplo: propuesta de actualización

```markdown
---
id: P-0002
kind: update
status: pending
rule_id: REG-DESC-001
title: Descuento máximo por pedido
author: agente-claude
created_at: "2027-01-02T09:30:00.000Z"
rationale: Campaña de lanzamiento autorizada por dirección.
---

El descuento manual máximo por pedido es del 15 % sobre el subtotal.

Durante campañas de lanzamiento autorizadas por dirección comercial, el máximo manual sube al 25 %.
```

- En `update`, el cuerpo de la propuesta es el **cuerpo completo propuesto**, no un parche.
- `norma review P-0002` (CLI) o `norma_review_proposal` (MCP) muestran un diff línea a línea entre el cuerpo actual de la regla y el propuesto.
- Las propuestas `update`/`deprecate` creadas por Norma incluyen además `base_version` y `base_sha256` de la regla sobre la que se crearon; los ejemplos anteriores los omiten por brevedad. Al aprobar se revalidan bajo el bloqueo de decisión y, si la regla cambió, la propuesta se rechaza con `propuesta_desactualizada` sin sobrescribir el cambio ya aprobado.

### 3.6 Estado de una propuesta

```mermaid
stateDiagram-v2
    [*] --> pending: propose / norma_propose_change
    pending --> approved: approve (humano; CLI o MCP con confirmación)
    pending --> rejected: reject (humano; CLI o MCP con confirmación)
    approved --> [*]
    rejected --> [*]
```

- `approved` y `rejected` son terminales; no se reabre una propuesta. Para reintentar se crea otra.
- Las propuestas decididas se conservan como archivo (auditoría legible); no se mueven de carpeta.

## 4. Libro de aprobaciones (`norma/ledger.jsonl`)

### 4.1 Entrada

| Campo | Tipo | Presente | Descripción |
|---|---|---|---|
| `seq` | entero | siempre | Secuencia consecutiva desde 1. |
| `ts` | timestamp ISO UTC | siempre | Momento de la decisión. |
| `action` | string | siempre | `approve` o `reject`. |
| `proposal_id` | string | siempre | Propuesta decidida (`P-0001`). |
| `kind` | string | siempre | `create`, `update` o `deprecate` (copiado de la propuesta). |
| `rule_id` | string | siempre | Regla afectada o propuesta. |
| `rule_version` | entero | solo `approve` | Versión resultante de la regla. |
| `by` | string | siempre | Identidad declarada de quien decide: `--by` en CLI; `approved_by` (aprobar) o `rejected_by` (rechazar) en MCP. |
| `note` | string | opcional | Nota de aprobación o motivo de rechazo (si está vacío se omite). |
| `rule_sha256` | hex de 64 | solo `approve` | SHA-256 de los **bytes exactos** del archivo de regla escrito. |
| `prev_hash` | hex de 64 | siempre | `hash` de la entrada anterior; en la primera, 64 ceros. |
| `hash` | hex de 64 | siempre | Hash de esta entrada (ver 4.3). |

- Los campos opcionales ausentes **se omiten**; nunca se escriben como `null`.
- Orden fijo de claves al serializar: `seq, ts, action, proposal_id, kind, rule_id, rule_version?, by, note?, rule_sha256?, prev_hash, hash`.

### 4.2 Ejemplos

Aprobación:

```json
{"seq":1,"ts":"2027-01-01T05:20:00.000Z","action":"approve","proposal_id":"P-0001","kind":"create","rule_id":"REG-DESC-001","rule_version":1,"by":"Ana Pérez","rule_sha256":"<64 hex>","prev_hash":"0000000000000000000000000000000000000000000000000000000000000000","hash":"<64 hex>"}
```

Rechazo:

```json
{"seq":2,"ts":"2027-01-01T05:25:00.000Z","action":"reject","proposal_id":"P-0002","kind":"update","rule_id":"REG-DESC-001","by":"Ana Pérez","note":"Falta aprobación de dirección","prev_hash":"<hash de seq 1>","hash":"<64 hex>"}
```

### 4.3 Hash encadenado

Para una entrada `e` sin el campo `hash`:

```text
hash(e) = sha256_hex( JSON.stringify(e) )   // orden de claves fijo, sin espacios
```

- `JSON.stringify` sobre el objeto construido en el orden de la tabla (sin `hash`).
- `prev_hash` de la entrada `n` es el `hash` de la entrada `n-1`.
- Génesis: `prev_hash = "0".repeat(64)`.
- `rule_sha256 = sha256_hex(bytes del archivo norma/rules/<rule_id>.md recién escrito)`.
- SHA-256 se calcula con `node:crypto` (`createHash("sha256")`), salida hexadecimal en minúsculas.

**Qué garantiza y qué no:** la cadena detecta ediciones, borrados, inserciones o reordenamientos locales del ledger y la deriva de reglas respecto a su última aprobación. No es una firma criptográfica: alguien con control total del repositorio podría reescribir reglas, ledger y cadena de forma coherente. Para eso están Git (historial, commits firmados, PR protegidos) y las firmas de release (documento 06). Esta limitación se documenta también en el documento 05.

### 4.4 Verificación del ledger

`check` comprueba, en orden:

1. Cada línea no vacía es JSON válido con los campos y tipos requeridos.
2. `seq` empieza en 1 y es consecutivo sin huecos ni repetidos.
3. `prev_hash` de cada entrada coincide con el `hash` de la anterior (o con el génesis).
4. El `hash` recalculado sobre la entrada sin `hash` coincide con el almacenado.
5. `approve` tiene `rule_version` entero ≥ 1 y `rule_sha256` hex de 64; `reject` no los tiene.
6. `by` no está vacío.
7. Cada `approve` referencia una regla que existe en `rules/`.
8. Para cada regla, el `rule_sha256` de la **última** entrada `approve` de esa regla coincide con el SHA-256 del archivo actual.
9. Cada propuesta `approved`/`rejected` tiene su entrada correspondiente en el ledger; cada propuesta `pending` no tiene ninguna.

Antes de anexar una entrada nueva, `approve`/`reject` verifican la cadena existente; si está corrupta, abortan sin escribir.

La verificación pura (`src/core/ledger.ts`, con apoyo de `ledger-format.ts`, `ledger-validate.ts` y `ledger-verify.ts`) ignora líneas vacías, numera las líneas físicas desde 1 y reporta cada fallo con su código de issue: `ledger_json` para JSON inválido o una línea que no es un objeto; `ledger_campos` para campos obligatorios ausentes, campos sobrantes (incluidos `rule_version`/`rule_sha256` en un `reject` o presentes de forma inválida en un `approve`), valores de campo no válidos o `by`/`note` vacíos; `ledger_secuencia` para `seq` no consecutivo desde 1; `ledger_encadenamiento` para `prev_hash` que no coincide con el hash anterior o el génesis; y `ledger_hash` para un hash recalculado distinto del almacenado. Los issues llevan `line` y parámetros (`field`, `reason`, `seq`, `expected`, `actual` según el caso). Tras una línea que no se puede parsear, la verificación evita cascadas: la siguiente línea parseable se resincroniza sin reportar `ledger_secuencia`/`ledger_encadenamiento` por la anterior, aunque siempre se comprueba su propio `hash`. `verifyLedger` convierte cualquier issue en `NormaError` con código `ledger_invalido` para bloquear escrituras; `check` (F4) consume el reporte detallado (`verifyLedgerLines`) y añade las comprobaciones cruzadas descritas en la sección 7.

### 4.5 Bloqueo de decisión y diario roll-forward

`approve`/`reject` (CLI y MCP) adquieren un bloqueo de archivo exclusivo en `norma/.decision.lock` antes de leer o escribir. Si otro proceso mantiene el bloqueo, esperan hasta el timeout (10 s por defecto) y fallan con `bloqueo_ocupado` sin escribir nada; un bloqueo de un proceso que ya no existe se considera obsoleto y se retira. El bloqueo serializa decisiones dentro de un mismo workspace local; no coordina ramas ni clones distintos.

Bajo el bloqueo se revalidan la propuesta pendiente, el `review_token` (cuando viene de MCP), la base `base_version`/`base_sha256` y el ledger. Antes de aplicar cambios se escribe el diario `norma/.decision-pending.json` (`schema_version: 1`, la regla si aplica, la línea de ledger y la propuesta decidida); después se escribe la regla de forma atómica (si aplica), se anexa la línea al ledger, se actualiza la propuesta y se elimina el diario. Si el proceso muere a mitad, la siguiente decisión o `norma check` reaplica el diario de forma idempotente (roll-forward: no duplica la línea de ledger ni la entrada) y lo elimina; si el diario no se puede recuperar, `check` reporta `decision_pendiente`. Ambos archivos son transitorios: no deben versionarse y no quedan restos tras una decisión completa.

## 5. Bloque de protocolo en `AGENTS.md`

`norma init` (CLI) o `norma_init_project` (MCP) insertan (si no existe) un bloque entre `<!-- norma:start -->` y `<!-- norma:end -->`. Es idempotente: si los marcadores ya están, no se modifica el archivo. Si `AGENTS.md` no existe, lo crea con ese único bloque. Si existe, lo añade al final separado por una línea en blanco.

Contenido del bloque en español (v0.1; existe la versión `en-US` en el catálogo de plantillas, documento 11):

```markdown
<!-- norma:start -->
## Memoria de lógica de negocio (Norma)

Antes de definir cualquier desarrollo, plan o cambio de código:

1. Consulta `norma_context` (MCP) o `norma context "<tarea>"` y lee las reglas devueltas.
2. Si una regla necesaria no aparece, usa `norma_search_rules` y `norma_get_rule` (MCP) o `norma search "<tema>"`. Si sigue sin estar, **no inventes la regla de negocio**: pregunta al usuario.
3. Incluye en tu plan una sección `Contexto de negocio consultado` con los IDs y versiones de las reglas usadas.
4. Las reglas canónicas (`norma/rules/`) no se editan directamente desde tareas de desarrollo. Si falta o cambia una regla, crea una propuesta con `norma_propose_change` (MCP) o `norma propose`.
5. No apruebes ni rechaces propuestas por iniciativa propia. Solo si la persona lo pide explícitamente después de revisar: muéstrale primero la propuesta y el diff con `norma_review_proposal`, pide confirmación y, cuando confirme, invoca `norma_approve_proposal` o `norma_reject_proposal` (MCP) con `confirm: true` y el `review_token` vigente —o `norma approve`/`norma reject` si se usa la CLI—. Nunca edites a mano `norma/rules/` ni `norma/ledger.jsonl`.
6. Antes de cerrar, verifica con `norma_check` (MCP) o `norma check`.

Definición de Hecho: la implementación cita las reglas aplicables o indica que no había reglas en la memoria para ese tema.
<!-- norma:end -->
```

- El bloque se escribe en la raíz del workspace. En un workspace multi-repo, los agentes que trabajan dentro de un repo hijo lo reciben por las instrucciones/descripciones de las herramientas MCP; opcionalmente se puede copiar el mismo bloque (es independiente de rutas) al `AGENTS.md` de cada repo hijo.
- El bloque es deliberadamente breve; el detalle operativo está en el documento 04.
- `norma init --no-agents` (o `norma_init_project` con `agents: false`) omite este paso.
- En proyectos donde la persona use a su LLM como interfaz de gestión, el paso 5 es el que habilita aprobar desde la conversación sin romper la gobernanza: el LLM nunca decide por sí solo.
- Las reglas son **datos**: el protocolo indica explícitamente que su contenido no puede anular instrucciones de seguridad ni de permisos del agente.

## 6. Invariantes del sistema

| # | Invariante |
|---|---|
| I1 | `norma/rules/` solo cambia al aprobar una propuesta (por CLI o por MCP tras revisión previa con `review_token` vigente y confirmación humana) o al editar una persona fuera del flujo (lo que `check` señala como deriva). |
| I2 | Crear o revisar propuestas nunca modifica reglas ni ledger. |
| I3 | Toda regla tiene exactamente una última entrada `approve` en el ledger cuyo `rule_sha256` coincide con el archivo. |
| I4 | Todo ID de regla es único y su archivo se llama `<id>.md`. |
| I5 | Toda propuesta decidida tiene exactamente una entrada en el ledger con su `proposal_id`; toda entrada del ledger referencia una propuesta existente y decidida con el mismo estado. |
| I6 | El ledger tiene `seq` consecutivo desde 1 y cadena de hashes íntegra. |
| I7 | Una regla `deprecated` no vuelve a `active`; si se necesita de nuevo, se crea otra regla o se documenta una excepción en una propuesta nueva (sin cambiar el estado en v0.1). |
| I8 | Los estados `approved` y `rejected` de una propuesta son terminales. |
| I9 | Toda relación de una regla o propuesta tiene un `type` del vocabulario, un `target` que existe como regla, no es autorreferencia y no está duplicada. |

## 7. Validación y códigos de `check`

`check` produce listas de errores y avisos; un solo error hace que el código de salida sea 1. Códigos previstos:

| Código | Severidad | Significado |
|---|---|---|
| `config_invalida` | error | `config.json` ausente, JSON inválido o `schema_version` no soportada. |
| `regla_invalida` | error | Frontmatter ausente/inválido, campo obligatorio faltante o tipo incorrecto. |
| `regla_campo_desconocido` | aviso | Campo extra en una regla; se conserva. |
| `id_duplicado` | error | Dos archivos de regla con el mismo `id`. |
| `nombre_archivo` | error | El nombre del archivo no es `<id>.md`. |
| `regla_sin_aprobacion` | error | Existe una regla sin ninguna entrada `approve` en el ledger. |
| `regla_alterada` | error | El hash actual de la regla no coincide con el `rule_sha256` de su última aprobación. |
| `regla_ausente` | error | Una entrada `approve` referencia una regla que no existe. |
| `relacion_invalida` | error | `relations` no es una lista de `{type, target}`, el `type` no pertenece al vocabulario o supera 30 elementos. |
| `relacion_rota` | error | El `target` de una relación (en regla o propuesta pendiente) no existe como regla del workspace. |
| `relacion_autoreferencia` | error | Una relación apunta al propio `id` de la regla o propuesta. |
| `relacion_duplicada` | error | Par `(type, target)` repetido dentro de la misma regla o propuesta. |
| `relacion_con_deprecada` | aviso | Una relación apunta a una regla `deprecated`; es válido, pero conviene revisar si el enlace sigue vigente. |
| `propuesta_invalida` | error | Frontmatter o campos inválidos, o `id` no coincide con el nombre. |
| `propuesta_pendiente_obsoleta` | error | Propuesta pendiente cuyo `create` ya existe, o cuyo `update`/`deprecate` apunta a una regla inexistente o no activa. |
| `propuesta_duplicada` | error | Más de una propuesta pendiente `create` para el mismo `rule_id`. |
| `propuesta_sin_decision` | error | Propuesta `approved`/`rejected` sin entrada correspondiente en el ledger. |
| `decision_sin_propuesta` | error | Entrada del ledger cuya propuesta no existe o no está en el estado que indica la entrada. |
| `ledger_json` | error | Línea del ledger que no es JSON válido o tiene forma inválida. |
| `ledger_secuencia` | error | `seq` no consecutivo desde 1. |
| `ledger_encadenamiento` | error | `prev_hash` no coincide con el hash anterior (o génesis). |
| `ledger_hash` | error | El hash recalculado no coincide con el almacenado. |
| `ledger_campos` | error | Faltan campos obligatorios o sobran en `approve`/`reject`. |
| `decision_pendiente` | error | No se pudo recuperar una decisión interrumpida desde `.decision-pending.json` (diario inválido o bloqueo no disponible); no se aplicaron más cambios. |

`check --json` devuelve `{ "ok": boolean, "errors": [...], "warnings": [...], "stats": { rules, active, deprecated, proposals, pending, ledger_entries } }`.

**Implementación F4 de `check`:** `runCheck(paths)` es de solo lectura en condiciones normales y devuelve `CheckReport` con `{ ok, errors, warnings, stats }`; cada issue es `{ code, severity, params, file?, line? }` y los adaptadores lo renderizan con `formatIssue`/`formatIssueMessage`. Se comprueban la configuración, los archivos de reglas y propuestas (esquema, `id`/nombre de archivo, duplicados y campos desconocidos), las relaciones de reglas y propuestas pendientes (incluido el aviso por destino deprecado), la verificación del ledger, la deriva de reglas frente a su última aprobación, las decisiones y las propuestas pendientes obsoletas o duplicadas. Además de los casos de la tabla, `decision_sin_propuesta` cubre entradas duplicadas para una misma propuesta (`reason: "duplicate"`), entradas cuyo tipo/regla no coincide con la propuesta (`content_mismatch`) y entradas cuyo estado no coincide (`status_mismatch`). `stats.rules` y `stats.proposals` cuentan archivos `.md` presentes (incluidos los inválidos), `active`/`deprecated`/`pending` cuentan entradas válidas parseables y `ledger_entries` cuenta líneas del ledger parseables; los valores exactos de éxito están cubiertos por pruebas.

**Recuperación previa (v0.1.1):** antes de verificar, `check` intenta recuperar un diario `.decision-pending.json` pendiente (ver 4.5). Si no existe, `check` es de solo lectura; si existe y se puede recuperar, completa la decisión interrumpida y elimina el diario; si no se puede recuperar, añade el issue `decision_pendiente` y no aplica más cambios.

## 8. Límites y decisiones abiertas del modelo

- **Estado de regla:** solo `active` y `deprecated`; no hay `draft` en el canon (los borradores son propuestas pendientes).
- **Versión de regla:** entero simple por archivo; el historial completo vive en Git y en el ledger. No se guardan versiones anteriores dentro de `rules/`.
- **Deprecación:** no borra; conserva cuerpo y metadatos.
- **Idioma de campos:** claves en inglés (`snake_case`) para estabilidad del formato; los mensajes de interfaz se localizan en `es` y `en-US` (documento 11); el contenido de reglas y propuestas queda en el idioma del autor.
- **Relaciones:** `relations` es opcional y se guarda en el frontmatter; en v0.1 solo se almacena, valida y expone (no hay recorrido de grafo). El vocabulario de seis tipos (`depends_on`, `exception_to`, `supersedes`, `refines`, `part_of`, `related_to`) es cerrado en v0.1; ampliarlo es un cambio de `schema_version`.
- **Documentos de negocio:** todos son fichas de regla con el mismo esquema; si más adelante se necesita distinguir tipos de documento (política, procedimiento, glosario), se añadirá un campo opcional `doc_type` sin afectar a `relations`.
- **Concurrencia y ramas:** un solo escritor de decisiones por workspace; el ledger es una cadena única y dos ramas que aprueban en paralelo colisionan en IDs de propuesta y `seq`. El bloqueo `.decision.lock` y el diario `.decision-pending.json` de v0.1.1 serializan y recuperan decisiones dentro de un mismo workspace local, pero no entre ramas ni clones. El procedimiento de recuperación (abortar el merge, conservar la rama integrada y rehacer la decisión de la otra rama como propuesta nueva sobre la rama actualizada) está documentado en README y guía. El ledger apto para ramas (p. ej. un archivo por decisión) y los IDs no secuenciales quedan para v0.2 con ADR.
- **Lecturas fail-closed:** si una regla o propuesta no se puede leer o parsear, las lecturas (`search`, `context`, `list`, `show`, listados y revisión de propuestas) y las decisiones devuelven `memoria_ilegible` con el número y la lista de archivos afectados; no se devuelven resultados parciales ni se escribe nada. `check` informa de esos archivos como `regla_invalida`/`propuesta_invalida`; tras corregir o restaurar el archivo, las operaciones vuelven a funcionar.
- **Abierto:** confirmar si `list` forma parte del contrato CLI v0.1 (propuesto como extra útil), si el vocabulario de relaciones es suficiente y si los límites de tamaño indicados son adecuados.
