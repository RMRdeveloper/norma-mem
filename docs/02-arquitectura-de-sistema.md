# 02 — Arquitectura de sistema

**Versión:** 0.1 · **Fecha:** 2027-01-01 · **Estado:** diseño; F1 (andamiaje, i18n y CLI mínima), F2 (dominio, formatos y workspace), F3 (búsqueda bilingüe, contexto y ledger puro), F4 (gobernanza: casos de uso y `check`), F5 (adaptador CLI completo), F6 (adaptador MCP-first), F7 (pruebas de contrato, integridad y multi-repo) y F8 (empaquetado SEA Linux/Windows, build y smoke) implementadas.

## 1. Resumen

Norma es una **aplicación de línea de comandos y servidor MCP por stdio, sin estado residente, cuyo único almacén es un directorio de archivos dentro de la carpeta del workspace** (un proyecto único o una carpeta madre con varios repos). CLI y MCP son dos puertas al mismo núcleo; no hay servidor de red, base de datos ni servicios externos en tiempo de ejecución.

- **Lenguaje:** TypeScript (modo estricto).
- **Distribución:** un bundle CJS generado con esbuild y convertido en binario único con Node 26 LTS `--build-sea`.
- **Almacén:** `norma/rules/*.md`, `norma/proposals/*.md`, `norma/ledger.jsonl`, `norma/config.json`, más el bloque de protocolo en `AGENTS.md`.
- **Concurrencia:** decisiones serializadas por workspace con bloqueo de archivo (`.decision.lock`) y diario roll-forward (`.decision-pending.json`); no coordina ramas ni clones distintos (un solo escritor de decisiones por workspace entre ramas).

## 2. Vista de contexto

```mermaid
flowchart LR
    H[Persona: dev / negocio] -->|"MCP vía su cliente LLM (chat de gestión): norma_init_project, norma_review_proposal, norma_approve_proposal, norma_reject_proposal..."| MCP[norma mcp]
    H -.->|"CLI opcional: init, review, approve, reject, check"| CLI[norma CLI]
    A[Agentes de código: OpenCode, Claude Code, Codex, DeepSeek Harness] -->|"MCP stdio: context, search, get, norma_propose_change, norma_list_proposals"| MCP
    CLI --> CORE[Núcleo Norma]
    MCP --> CORE
    CORE --> FS[(Archivos del workspace: norma/ + AGENTS.md)]
    FS <--> GIT[Git: historial, revisión y distribución]
    GIT --> CI[GitHub Actions: build + firma + release]
    CI --> REL[Releases: binarios Linux/Windows]
    REL -.->|instalación del binario| CLI
```

- En ejecución, la persona y los agentes solo hablan con el binario local.
- **No hay red en runtime:** ni telemetría, ni cuentas, ni API remota.
- Git y CI están fuera del camino crítico de consulta: si no hay red, Norma sigue funcionando.
- **MCP es la interfaz principal de gestión:** el servidor expone la gestión completa (consulta, propuestas, revisión, aprobación, rechazo, verificación e inicialización) para que la persona opere desde el LLM de su cliente. La aprobación por MCP exige instrucción y confirmación explícita de la persona tras ver la propuesta.
- **Perfiles de permisos:** `norma mcp` (por defecto, perfil completo: 10 herramientas de workspace; `norma_init_project` solo se muestra sin workspace), `--no-approve` (8, oculta aprobar, rechazar e inicializar) y `--read-only` (7, solo lectura). Los agentes de código autónomos DEBEN configurarse con `--no-approve` o `--read-only`; el perfil completo se reserva al chat de gestión de la persona porque la aprobación es débil (`confirm: true` no prueba identidad y la persona confirma en su chat).

## 3. Vista de componentes

```mermaid
flowchart TB
    subgraph Entradas
        C0[src/main.ts: composición]
        C1[src/cli/process.ts y src/cli/]
        C2[src/mcp.ts]
    end
    subgraph Núcleo
        K1[config / workspace]
        K2[frontmatter + validación]
        K3[store: carga de reglas y propuestas]
        K4[search: índice léxico en memoria]
        K5[context: contexto para tarea]
        K6[proposals: crear / aprobar / rechazar / revisar]
        K7[ledger: hash chain + verificación]
        K8[check: integridad global]
    end
    D[(norma/config.json)]
    R[(norma/rules/*.md)]
    P[(norma/proposals/*.md)]
    L[(norma/ledger.jsonl)]
    AG[(AGENTS.md)]

    C0 --> C1
    C0 --> C2
    C1 --> K1
    C1 --> K4
    C1 --> K5
    C1 --> K6
    C1 --> K8
    C2 --> K4
    C2 --> K5
    C2 --> K6
    K1 --> D
    K1 --> AG
    K3 --> R
    K3 --> P
    K4 --> K3
    K5 --> K4
    K6 --> K2
    K6 --> K7
    K7 --> L
    K8 --> K3
    K8 --> K7
```

| Componente | Responsabilidad | Notas |
|---|---|---|
| `main.ts` | Único punto de composición que cablea el proceso CLI con el servidor MCP | Solo importa `src/cli/process.ts` y `src/mcp.ts`; sin lógica ni textos. |
| `cli/process.ts` y `src/cli/` | Parseo de argumentos, ayuda, salida humana/JSON, códigos de salida, resolución de locale, lectura de `--body-file`/stdin | Sin lógica de negocio; delega en el núcleo; textos desde `src/i18n/` (`es`/`en-US`); sin `node:fs` directo; `mcp` delega en `launchMcp` inyectado. |
| `mcp.ts` | Servidor MCP por stdio con 11 herramientas (10 visibles con workspace; `norma_init_project` solo sin workspace), perfiles de permisos, esquemas estrictos, anotaciones y descripciones localizadas | Registra herramientas según perfil y orden determinista, exige `review_token` y `confirm: true` en decisiones, traduce errores a `isError` accionable, nunca escribe logs en stdout y usa catálogos `es`/`en-US`. |
| `i18n/` | Catálogos tipados y resolución de locale | `types.ts`, `es.ts`, `en-US.ts`, `index.ts` y módulos `*-errors.ts`/`*-cli*.ts` de apoyo; empaquetados en el bundle, sin E/S en runtime. |
| `config/workspace` | Detectar la raíz del workspace (`norma/config.json` subiendo directorios), resolver rutas, `init` | `--root`, `NORMA_ROOT` o `cwd`; el workspace puede ser un repo o una carpeta madre con varios repos; si no hay proyecto, el servidor MCP arranca en modo sin inicializar y solo muestra `norma_init_project` en el perfil completo. |
| `frontmatter` | Parsear y serializar Markdown con frontmatter YAML | Tolerante a CRLF/BOM; salida normalizada con LF. |
| `store` | Cargar y validar reglas y propuestas; escrituras atómicas | Lectura completa del directorio en cada operación. |
| `search` | Indexación y puntuación léxica | Normaliza acentos, plural simple y palabras vacías; sin estado persistido. |
| `context` | Seleccionar reglas activas relevantes y renderizar Markdown | Usado por CLI y MCP. |
| `queries` | Casos de uso de catálogo compartidos por CLI y MCP | `searchWorkspace`, `listRules` y `getRule`; `listAllProposals` pagina en `proposal-review.ts`; el adaptador solo mapea entrada/salida. |
| `proposals` | Crear propuestas y aplicarlas al aprobar/rechazar | Único componente que escribe en `rules/` y `ledger.jsonl`. |
| `ledger` | SHA-256 encadenado, lectura, anexado y verificación | Génesis: 64 ceros. |
| `check` | Validación integral y estadísticas | Devuelve errores y avisos con códigos estables. |

**Principio de acoplamiento:** toda la lógica compartida vive en el núcleo; las dos entradas solo formatean y traducen. Esto garantiza que CLI y MCP se comporten igual.

## 4. Stack técnico

| Pieza | Elección | Motivo |
|---|---|---|
| Lenguaje | TypeScript 7.x, `strict`, `erasableSyntaxOnly` | Decisión del usuario; ejecutable con type stripping nativo de Node en pruebas. |
| Runtime de desarrollo | Node 24+ (WSL tiene 24.18; Windows 24.11) | Ya instalado en el entorno del usuario. |
| Runtime de build SEA | Node **26.15.1 LTS "Lithium"** (2026-12-17) | `--build-sea` oficial en un solo paso; medido en 0,32 s. |
| Bundler | esbuild 0.28.x, salida CJS minificada | Bundle de 0,8 MiB medido; arranque rápido del flujo de desarrollo. |
| MCP | `@modelcontextprotocol/sdk` 1.32.x (transporte stdio) | SDK oficial; compatible con clientes MCP estándar. |
| Validación de herramientas | `zod` 4.x | Integrado con el SDK MCP. |
| YAML | `yaml` 2.9.x | Parseo/emisión estándar; se usa esquema core para no convertir fechas implícitamente. |
| Pruebas | `node:test` + aserciones nativas; pruebas e2e contra el bundle y cliente MCP oficial | Sin framework pesado; mismas piezas que producción. |
| Empaquetado | `node --build-sea=sea-config.json` | Un comando; sin `postject` (evita ~10,6 s y la corrupción de firma). |
| CI/CD | GitHub Actions | Gratuito para repos públicos; OIDC para Sigstore; integración con SignPath. |
| Firma Linux | Sigstore `cosign sign-blob` keyless | Gratis, sin claves de larga duración. |
| Firma Windows | SignPath Foundation | Gratis para OSS elegible; claves en HSM. |

**Dependencias de runtime empaquetadas:** `@modelcontextprotocol/sdk`, `yaml`, `zod` y transitivas del SDK (se resuelven en el bundle). El binario final no necesita `node_modules` ni Node instalado.

## 5. Flujos principales

### 5.1 Inicialización

```mermaid
sequenceDiagram
    actor U as Persona
    participant LLM as Cliente LLM (MCP)
    participant MCP as norma mcp
    participant FS as Repositorio
    U->>LLM: "Inicializa Norma en este proyecto"
    LLM->>MCP: norma_init_project
    MCP->>FS: crea norma/{config.json, rules/, proposals/, ledger.jsonl, README.md}
    MCP->>FS: crea o añade bloque Norma en AGENTS.md (idempotente)
    MCP-->>LLM: rutas creadas + siguientes pasos
    Note over U,FS: Alternativa equivalente por CLI: norma init [--no-agents]
```

- No crea reglas de ejemplo: `check` queda en verde desde el inicio.
- Reejecutar `init`/`norma_init_project` no duplica el bloque de `AGENTS.md` (marcadores `<!-- norma:start -->` / `<!-- norma:end -->`) y no sobrescribe archivos existentes.
- Opción `--no-agents` (CLI) o `agents: false` (`norma_init_project`) para no tocar `AGENTS.md`.

### 5.2 Consulta (lectura)

```mermaid
sequenceDiagram
    participant A as Agente
    participant MCP as norma mcp
    participant Core as Núcleo
    participant FS as norma/
    A->>MCP: tools/call norma_context {task}
    MCP->>Core: cargar reglas + buscar
    Core->>FS: lee norma/rules/*.md
    Core-->>MCP: reglas activas relevantes
    MCP-->>A: Markdown con id, versión, cuerpo
```

- Cada llamada recarga los archivos: el agente ve inmediatamente una aprobación hecha por la persona.
- Si no hay coincidencias, la respuesta indica explícitamente que no hay regla y que **no se debe inventar**.
- `norma_search_rules` y `norma_get_rule` devuelven datos estructurados en texto JSON dentro del resultado MCP.

### 5.3 Propuesta (escritura limitada)

```mermaid
sequenceDiagram
    participant A as Agente
    participant MCP as norma mcp / CLI
    participant Core as proposals
    participant FS as norma/proposals
    A->>MCP: norma_propose_change {kind, rule_id, title, body, ...}
    MCP->>Core: validar y crear propuesta
    Core->>FS: escribe P-0001.md (status: pending)
    Core-->>A: proposal_id + "requiere aprobación humana"
    Note over FS: norma/rules/ y ledger.jsonl NO se tocan
```

Validaciones al proponer:

- `create`: `rule_id` con formato válido, inexistente en reglas y sin otra propuesta pendiente de creación con el mismo id; título, owner y cuerpo obligatorios.
- `update`: la regla existe y está activa; cuerpo obligatorio; campos omitidos conservan el valor actual; título por defecto el actual; la propuesta guarda `base_version` y `base_sha256` de la regla base.
- `deprecate`: la regla existe y está activa; cuerpo opcional (motivo); la propuesta guarda `base_version` y `base_sha256` de la regla base.

### 5.4 Revisión, aprobación y rechazo

```mermaid
sequenceDiagram
    actor U as Persona
    participant LLM as LLM de la persona (cliente MCP)
    participant MCP as norma mcp
    participant Core as proposals + ledger
    participant FS as Repositorio
    U->>LLM: "Revisa las propuestas pendientes"
    LLM->>MCP: norma_review_proposal P-0001
    MCP-->>LLM: ficha + diff (update) o cuerpo propuesto + review_token
    LLM-->>U: muestra resumen y diff; pide confirmación
    alt aprueba
        U->>LLM: "Aprueba P-0001 como <Nombre>"
        LLM->>MCP: norma_approve_proposal {proposal_id, approved_by, review_token, confirm:true}
        MCP->>Core: verificar propuesta pendiente + token + ledger (bajo bloqueo)
        Core->>FS: escribe norma/rules/<ID>.md (atómico)
        Core->>FS: anexa entrada approve a ledger.jsonl
        Core->>FS: actualiza P-0001.md a approved
        MCP-->>LLM: regla vN + seq del ledger
    else rechaza
        U->>LLM: "Rechaza P-0001: <motivo>"
        LLM->>MCP: norma_reject_proposal {proposal_id, rejected_by, review_token, reason, confirm:true}
        MCP->>Core: verificar propuesta pendiente + token + ledger (bajo bloqueo)
        Core->>FS: anexa entrada reject a ledger.jsonl
        Core->>FS: actualiza P-0001.md a rejected
        MCP-->>LLM: propuesta rechazada
    end
```

- **Camino principal:** todo ocurre en la conversación con el LLM; la persona no escribe comandos. El LLM debe revisar con `norma_review_proposal`, mostrar la propuesta y el diff, obtener confirmación explícita y solo entonces llamar a `norma_approve_proposal` o `norma_reject_proposal` con `confirm: true`, el `review_token` vigente y el nombre indicado. Si falta la revisión o cambia la propuesta o la regla, el servidor responde `revision_requerida` sin escribir.
- **Camino alternativo equivalente por CLI:** `norma review P-0001`, `norma approve P-0001 --by "Nombre"`, `norma reject P-0001 --by "Nombre" --reason "..."`. Comparte el mismo núcleo.
- **Confirmación reforzada:** el gate del servidor es `review_token` (revisión previa ligada a propuesta y versión) más `confirm: true`; `confirm: true` no es prueba criptográfica de identidad. La elicitación MCP se evaluó sobre el SDK 1.32.3, que expone `elicitInput`, pero los clientes de prueba no anuncian esa capacidad y no se implementó en esta versión; queda como endurecimiento futuro. Los perfiles `--no-approve`/`--read-only` eliminan las herramientas de decisión en sesiones autónomas.
- **Serialización y recuperación (v0.1.1):** `approve`/`reject` adquieren el bloqueo de decisión; si otro proceso lo mantiene, responden `bloqueo_ocupado` sin escribir. Bajo el bloqueo cargan la instantánea, revalidan `review_token`, base (`base_version`/`base_sha256`) y ledger, escriben el diario `.decision-pending.json` y aplican regla → ledger → propuesta → borrado del diario. Si el proceso muere a mitad, la siguiente decisión o `norma check` recupera el diario por roll-forward de forma idempotente; si no puede recuperarlo, `check` emite `decision_pendiente`. El bloqueo solo serializa procesos dentro del mismo workspace; entre ramas rige la política single-writer.
- **Base de la propuesta:** las propuestas `update`/`deprecate` guardan `base_version` y `base_sha256`; si la regla cambió antes de aprobar (o una propuesta antigua no trae base), la decisión falla con `propuesta_desactualizada` sin sobrescribir el cambio aprobado.
- **Lecturas fail-closed:** si una regla o propuesta no se puede leer o parsear, `search`/`context`/`list`/`show` y las decisiones fallan con `memoria_ilegible` listando los archivos afectados; no se devuelven resultados parciales.
- Orden de escritura al aprobar: **(1)** diario `.decision-pending.json` (regla, línea de ledger y propuesta decidida), **(2)** regla, **(3)** ledger, **(4)** estado de la propuesta y borrado del diario. Si el proceso muere a mitad, la siguiente decisión o `check` reaplica el diario (roll-forward; ver documento 03, sección 4.5, y documento 05, respuesta ante incidentes).

### 5.5 Verificación

`norma check` (o la herramienta MCP `norma_check`) es de solo lectura en condiciones normales; si existe un diario `.decision-pending.json` de una decisión interrumpida, intenta recuperarlo (roll-forward) antes de verificar. Recorre configuración, reglas, propuestas y ledger, y devuelve errores/avisos con código estable. Es la herramienta para CI, para el LLM y para la Definición de Hecho. Códigos en los documentos 03 y 04.

### 5.6 Modelo de workspace: proyecto único y multi-repo

**La unidad de memoria es el workspace, no el repositorio.** Un workspace es cualquier carpeta que contiene `norma/config.json`. Puede ser:

- **Proyecto único:** la raíz de un repositorio (o una subcarpeta de trabajo) con su `norma/` dentro. Es el caso clásico y sigue funcionando igual.
- **Carpeta madre con varios repos:** una carpeta que agrupa repos relacionados (p. ej. `acme/` con `api/`, `web/`, `workers/`) y tiene un solo `acme/norma/`. Los repos hijos permanecen como repositorios Git independientes y **no necesitan inicialización ni copia de reglas**.

```text
/workspace/acme/                    ← workspace (raíz de memoria)
├── norma/                          ← ÚNICO canon, propuestas y ledger del workspace
│   ├── config.json
│   ├── rules/
│   ├── proposals/
│   └── ledger.jsonl
├── AGENTS.md                       ← bloque de protocolo del workspace
├── api/                            ← repo Git independiente (sin norma/)
│   └── src/...
├── web/                            ← repo Git independiente (sin norma/)
│   └── src/...
└── workers/                        ← repo Git independiente (sin norma/)
    └── src/...
```

**Resolución de la raíz:**

1. Se parte de `--root`, `NORMA_ROOT` o del directorio de trabajo del proceso (`cwd` del servidor MCP o de la CLI).
2. Se sube por el árbol de directorios hasta encontrar el primer `norma/config.json`; esa carpeta es la raíz del workspace activo.
3. Cualquier subcarpeta —incluidos los repos hijos— hereda el mismo workspace. Si se abre el LLM en `acme/api`, el servidor lanzado allí encuentra `acme/norma/config.json` subiendo un nivel y usa la memoria compartida.
4. Si un repo hijo tuviera su propio `norma/config.json`, se considera otro workspace anidado y **gana el más cercano**; la documentación recomienda no anidar memorias salvo intención explícita.

| Escenario | Dónde se inicializa | Memoria activa | Versionado de la memoria |
|---|---|---|---|
| Proyecto único `/work/app` | En `/work/app` (CLI `init` o chat/MCP `norma_init_project`) | La de `/work/app` para todo el repo | Dentro del repo del proyecto |
| Multi-repo `/work/acme` con `api/`, `web/`, `workers/` | En `/work/acme` (carpeta madre) | La de `/work/acme` para todos los repos hijos | Opcional: hacer de `acme/norma/` su propio repositorio Git (los repos hijos siguen independientes) |
| Muchos repos no relacionados en una carpeta común | No inicializar en una carpeta global que mezcla productos (mezclaría dominios); agrupar por producto/cliente o inicializar por repo | Un workspace por grupo | Según el caso anterior |

**Implicaciones:**

- **Un canon, un ledger, un flujo de aprobación por workspace.** Una regla de facturación aprobada en `acme/` aplica a `api`, `web` y `workers` sin duplicarla.
- **Reglas específicas de un repo** se distinguen dentro del mismo canon con `scope` (p. ej. `scope: [api]`) o `tags`; en v0.1 no hace falta una memoria por repo.
- **MCP:** el servidor trabaja sobre el workspace activo. Los agentes de código se configuran con `["norma", "mcp", "--no-approve"]` o `--read-only`; el perfil completo `["norma", "mcp"]` solo se usa en el chat de gestión de la persona abierto en la carpeta madre. Añadir `--root /ruta/al/workspace` si el cliente lanza el servidor desde otra carpeta. `norma_init_project` inicializa en la raíz de la sesión (cwd/`--root`), así que para multi-repo se pide desde la carpeta madre o con `--root` apuntando a ella.
- **Memorias no relacionadas:** cada workspace es independiente. Para gestionar dos productos distintos desde un mismo cliente pueden configurarse dos entradas MCP con `--root` distinto (p. ej. `norma-acme` y `norma-beta`); un mismo servidor no mezcla workspaces.
- **`AGENTS.md`:** `init` lo escribe en la raíz del workspace. En multi-repo, los agentes que corren dentro de un repo hijo reciben el protocolo por las instrucciones y descripciones de las herramientas MCP; opcionalmente puede añadirse a cada repo hijo un bloque breve en su `AGENTS.md` que apunte al MCP/CLI de Norma. Copiar el bloque completo es seguro porque no depende de rutas relativas.
- **Git:** `norma init`/`norma_init_project` nunca ejecutan `git init`. En multi-repo, versionar `acme/norma/` como repo propio da historial y respaldo sin acoplar los repos de código.
- **Fuera de v0.1 (evolución futura):** capas de memoria (workspace base + overlay por repo con `scope` de escritura y resolución de IDs entre capas) si aparece la necesidad real de dueños o ciclos de aprobación separados por repo. No se incluye ahora para no añadir ambigüedad ni fricción al modelo simple.

## 6. Despliegue y empaquetado

```mermaid
flowchart LR
    TS[Fuente TypeScript] -->|esbuild bundle CJS minificado| B[dist/norma.cjs ~0,9 MiB]
    B -->|Node 26 --build-sea en Linux| L[dist/norma-linux-x64 ~148 MiB]
    B -->|Node 26 --build-sea en Windows| W[dist/norma-win-x64.exe ~97 MiB]
    L -->|CI: sha256 + cosign sign-blob keyless| LR[Release Linux firmado]
    W -->|CI: SignPath Foundation + aprobación manual| WR[Release Windows firmado]
```

- **Node SEA no hace cross-compile:** el ELF Linux se produce con Node Linux (WSL o runner Ubuntu); el `.exe` con Node Windows (runner `windows-latest` o Node de Windows). Un mismo `.cjs` alimenta ambos.
- **WSL es el entorno de desarrollo y uso principal:** el binario Linux se ejecuta directamente en Ubuntu 24.04; no requiere Node instalado ni firma para uso local.
- **Windows** no requiere firma para ejecutarse, pero sin firma SmartScreen mostrará advertencia. La firma se obtiene en CI con SignPath Foundation tras aprobación de la solicitud y de cada release.
- El build y el smoke están automatizados en `scripts/build-sea.mjs`, `scripts/build.sh` (WSL/Linux) y `scripts/smoke-sea.mjs` (CLI y MCP en `es`/`en-US` sin Node en el `PATH`); el detalle y las mediciones de F8 están en el documento 06.
- El detalle de build, firma, costes y CI está en el documento 06.

## 7. Estructura prevista del repositorio

```text
norma-mem/
├── README.md
├── LICENSE                      # Apache-2.0
├── AGENTS.md                    # protocolo para agentes que desarrollan Norma (opcional)
├── package.json
├── package-lock.json
├── tsconfig.json
├── .gitignore
├── docs/                        # esta documentación (arquitectura, formatos, patrones, firma)
├── referencia/                  # informe competitivo
├── src/
│   ├── main.ts                  # punto de composición: cablea CLI y MCP
│   ├── cli/                     # adaptador CLI: process (proceso, stdio, error interno), args, opciones, sesión, vistas y comandos
│   ├── mcp.ts                   # adaptador de entrada MCP (stdio, perfiles, zod)
│   ├── i18n/
│   │   ├── types.ts             # Locale, interfaz Messages
│   │   ├── es.ts                # catálogo español (por defecto)
│   │   ├── en-US.ts             # catálogo inglés US
│   │   └── index.ts             # SUPPORTED_LOCALES, resolveLocale, getMessages, formato
│   └── core/
│       ├── types.ts             # tipos, IDs branded, vocabularios, constantes
│       ├── result.ts            # Result, ok/err, NormaError
│       ├── frontmatter.ts       # codec Markdown + YAML
│       ├── rules.ts             # esquema/validación/serialización de reglas, propuestas y relations
│       ├── text.ts              # normalización, tokens, snippets (puro)
│       ├── stopwords.ts         # palabras vacías ES y EN (puro)
│       ├── diff.ts              # diff de líneas determinista (puro)
│       ├── config.ts            # resolución de workspace, init (fs)
│       ├── store.ts             # repositorio de archivos: carga/escritura atómica (fs)
│       ├── deps.ts              # Deps: reloj e IDs inyectables
│       ├── search.ts            # búsqueda léxica (puro)
│       ├── context.ts           # selección y render de contexto (aplicación)
│       ├── queries.ts           # casos de uso de catálogo: searchWorkspace, listRules, getRule
│       ├── proposal-language.ts # avisos deterministas de lenguaje técnico en propuestas (puro)
│       ├── ledger.ts            # hash chain y verificación (puro)
│       ├── proposals.ts         # casos de uso: propose/review/approve/reject
│       └── check.ts             # caso de uso de validación integral
├── scripts/
│   ├── build-sea.mjs            # bundle + --build-sea (config en .cache/sea-config.json)
│   ├── build.sh                 # WSL/Linux: descarga Node 26.15.1 verificado y construye
│   ├── smoke-sea.mjs            # smoke CLI + MCP de un binario SEA en es/en-US
│   └── smoke/
│       ├── support.mjs          # entorno sin Node, ejecución y aserciones compartidas
│       ├── cli-flow.mjs         # flujo CLI mínimo por idioma
│       └── mcp-flow.mjs         # flujo MCP por stdio por idioma
├── test/
│   ├── helpers.ts               # builders de fixtures y deps fijos
│   ├── cli.test.ts              # e2e CLI sobre bundle
│   └── mcp.test.ts              # e2e MCP con cliente oficial
└── .github/workflows/
    ├── ci.yml                   # calidad (Ubuntu/Windows) + SEA Linux + SEA Windows con smoke
    └── release.yml              # build + Sigstore + release (Windows unsigned en v0.1.0; SignPath en F11)
```

**Estado de implementación (F7, 2027-01-01):** ya existen `package.json`, `package-lock.json`, `tsconfig.json`, `.gitignore`, `LICENSE`, `src/main.ts` (punto de composición), `src/cli/process.ts` y `src/cli/` (`args`, `options`, `limits`, `usage`, `usage-validation`, `option-values`, `session`, `views`, `commands/{init,check,query,propose,review,decide,mcp,help}`), `src/mcp.ts` y `src/mcp/` (`types`, `workspace`, `errors`, `views`, `schemas`, `definition`, `registry` y `tools/{init,query,proposals,decisions,index}`), `src/core/{types,result,cli-contract,mcp-contract,validation,ids,layout,messages,frontmatter,relations,rule-document,proposal-document,proposal-format,proposal-language,rules,diff,diff-format,config,store,deps}.ts`, `src/core/{text,stopwords,search,context,queries}.ts`, `src/core/{ledger,ledger-format,ledger-validate,ledger-verify}.ts`, `src/core/{locale,reasons,author,rule-build}.ts`, `src/core/{proposals,proposals-types,proposal-create,proposal-review,proposal-approve,proposal-reject,proposal-shared}.ts`, `src/core/{check,check-report,check-rules,check-proposals,check-ledger,check-relations,check-approvals,check-decisions,check-pending}.ts` e `src/core/init.ts` (búsqueda léxica bilingüe, render de contexto con el puerto `ContextMessages`, ledger hash-chain puro, gobernanza completa de propuestas, consultas de catálogo compartidas y `check` con issues estructurados), `src/i18n/{types,es-errors,en-US-errors,es,en-US,index,mcp-types,es-mcp,en-US-mcp}.ts` y `src/i18n/{es,en-US}-cli{,-format,-help,-render,-review}.ts` (catálogos ES/en-US, plantillas, mensajes `context`/`search`/`mcp`, errores, issues y ayuda/salida CLI), `test/helpers.ts`, `test/f4-helpers.ts`, `test/cli-helpers.ts`, `test/mcp-helpers.ts`, `test/mcp-workflow*.ts`, `test/architecture*.ts`, `test/e2e-cli-mcp*.ts`, `test/protocol-smoke.test.ts`, `test/multi-repo*.ts`, `test/integrity-e2e.test.ts`, `test/i18n-f7*.ts`, `test/queries.test.ts` y las pruebas de i18n/Result/CLI/MCP/dominio/workspace/almacén/arquitectura/texto/búsqueda/contexto/ledger/benchmark preliminar/gobernanza/check/invariantes/init/contrato CLI, `scripts/build-sea.mjs` (bundle + --build-sea desde F8), `.github/workflows/ci.yml`, `.oxlintrc.json`, `.oxfmtrc.json`, `commitlint.config.mjs` y `.husky/commit-msg`. `rules.ts` es la fachada pública y delega en los módulos de apoyo de dominio; `proposals.ts` y `check.ts` son fachadas de aplicación sobre sus módulos de apoyo; `locale.ts` concentra la resolución pura de locale (reexportada por `i18n/index.ts`), `init.ts` es el caso de uso compartido de inicialización, `rule-build.ts` construye la regla resultante de una propuesta aprobada y `queries.ts` concentra las consultas de catálogo que consumen CLI y MCP; `context.ts` y `init.ts` reciben puertos de mensajes/plantillas desde el núcleo sin importar `i18n/`. El adaptador CLI está completo para `init`, `check`, `search`, `show`, `list`, `context`, `propose`, `review`, `approve`, `reject`, `help`, `--help` y `--version`, en `es` y `en-US`; `norma mcp` arranca el servidor MCP stdio completo con las 11 herramientas, perfiles `full`/`--no-approve`/`--read-only`, arranque sin proyecto y cambio de locale en caliente (F6). F7 consolida la suite e2e CLI/MCP, el smoke del protocolo, los escenarios multi-repo y anidados, la integridad inducida, i18n y la matriz de dependencias sin excepciones (370 pruebas en WSL tras los arreglos de revisión; 365 verificadas en Windows durante F7).

**Estado de implementación (F8, 2027-01-01):** sin cambios en `src/`; se añadieron `scripts/build-sea.mjs` (bundle + `node --build-sea=.cache/sea-config.json` con `useCodeCache: true` y `useSnapshot: false`), `scripts/build.sh` (descarga Node 26.15.1 Linux verificado por SHA-256 en `.cache/`, `npm ci` si falta `node_modules` y build), `scripts/smoke-sea.mjs` con `scripts/smoke/{support,cli-flow,mcp-flow}.mjs` (flujo CLI y MCP en `es`/`en-US` sin Node en el `PATH`) y los jobs `sea-linux`/`sea-windows` en `.github/workflows/ci.yml`. Se construyeron y probaron `dist/norma-linux-x64` (147,9 MiB) y `dist/norma-win-x64.exe` (97,4 MiB); `norma` quedó instalado en `~/.local/bin/norma`; las mediciones están en `docs/06`, sección 2.4. Suite: 370 pruebas en verde. Estado posterior (2027-01-01): M2 validada; F9 completada con la puerta cubierta por decisión explícita del dueño (la revisión humana de `en-US` y el recorrido independiente de la guía no se ejecutaron); F10 completada con la release `v0.1.0` publicada el 2027-01-01 (Linux/WSL firmado con Sigstore keyless; `.exe` Windows `unsigned`; M3 pendiente de verificación del usuario).

**Alias de imports:** `#core/*` → `src/core/*`, `#i18n/*` → `src/i18n/*`, `#cli/*` → `src/cli/*`, `#mcp` → `src/mcp.ts` y `#mcp/*` → `src/mcp/*`, declarados en el campo `imports` de `package.json`; los resuelven Node 24 (type stripping), TypeScript y esbuild. Los imports internos usan el alias con extensión `.ts` explícita. La entrada del bundle (`npm run bundle`) es `src/main.ts`.

## 8. Requisitos no funcionales

| Requisito | Diseño |
|---|---|
| **Sin red en runtime** | No hay cliente HTTP ni comprobación de actualizaciones. |
| **Sin estado oculto** | Todo el estado son archivos legibles; no hay caché persistida ni base de datos. |
| **Arranque** | Node SEA con code cache (`useCodeCache: true`) para reducir tiempo de arranque; el bundle CJS es el modo más rápido en desarrollo. |
| **Determinismo** | Orden de resultados por puntuación y luego por ID; serialización YAML con orden de claves fijo; fechas UTC ISO en ledger. |
| **Portabilidad** | Rutas con `node:path`; LF normalizado; UTF-8; sin dependencias nativas. |
| **Robustez de escritura** | Escritura atómica archivo temporal + rename; fallo explícito si el ledger no verifica antes de anexar. |
| **Privacidad** | Cero telemetría; los datos solo salen si el equipo hace `git push`. |
| **Accesibilidad de uso** | Gestión completa desde el MCP del LLM sin tocar la CLI; mensajes en `es` y `en-US`, salida `--json` para scripts, ayuda por comando, ejemplos en README bilingüe. |
| **Multi-idioma** | Catálogos tipados `es`/`en-US` empaquetados (sin librería externa ni red); textos visibles localizados; claves, códigos, hashes y datos persistidos independientes del idioma (documento 11). |
| **Tamaño** | ~0,9 MiB bundle (917 784 bytes); ~97 MiB binario único Windows y ~148 MiB Linux (precio de Node SEA, aceptado; ver documento 06, sección 2.4). Sin Electron/Chromium. |
| **Mantenibilidad** | Núcleo sin dependencias de CLI/MCP; patrones y reglas de dependencia en el documento 10; pruebas deterministas y e2e contra el bundle y el binario SEA. |

## 9. Límites conocidos y escalabilidad

| Límite | v0.1 | Mitigación futura (no MVP) |
|---|---|---|
| Volumen de reglas | Pensado para decenas–cientos; cada invocación lee todos los `.md` y construye índice en memoria. | Índice persistido opcional, partición por ámbito. |
| Concurrencia | Decisiones serializadas dentro de un workspace con bloqueo de archivo `.decision.lock` y diario `.decision-pending.json` (roll-forward en la siguiente decisión o en `check`; `bloqueo_ocupado` si el lock sigue tomado). Entre ramas o clones no hay coordinación: un solo escritor de decisiones por workspace, con procedimiento de merge/recuperación documentado en README y guía. | Ledger apto para ramas (p. ej. un archivo por decisión) e IDs no secuenciales, con ADR, en v0.2. |
| Propuestas sobre versión antigua | `update`/`deprecate` guardan `base_version`/`base_sha256`; la aprobación falla con `propuesta_desactualizada` si la regla cambió o si una propuesta antigua no trae base, sin perder un cambio aprobado en silencio. | Sin cambios: la base liga la propuesta a la versión revisada. |
| Archivos ilegibles | Si una regla o propuesta no se puede leer o parsear, las lecturas y decisiones fallan cerradas con `memoria_ilegible` (lista de archivos) en lugar de omitirla; `check` informa del archivo inválido. | Reparar o restaurar el archivo desde Git y verificar con `check`. |
| Búsqueda | Léxica; no entiende sinónimos ni semántica; `tags` actúa como puente de sinónimos declarado por el autor. | Sinónimos por regla, sinónimos configurables; embeddings solo como extensión opcional futura. |
| Relaciones y grafo | `relations` (frontmatter) y `tags`/`scope` se almacenan, validan y exponen; no hay consultas de grafo ni recorrido de vecinos. | Comando/herramienta de solo lectura `graph`/`neighbors` sobre las mismas aristas; agrupación por `tags`/`scope`; sin cambio de formato. |
| Identidad del aprobador | `--by` / `approved_by` es declarativo, no autenticado. | Verificación con firmas Git/PR protegido, o autenticación local. |
| Confirmación humana vía LLM | El servidor MCP no puede demostrar por sí solo que la persona confirmó; depende de que el LLM siga la instrucción de mostrar el diff y pedir confirmación. | *Elicitation* de MCP cuando el cliente lo soporte; perfiles `--no-approve`/`--read-only` para agentes autónomos; aprobación por CLI o PR protegido cuando se exija separación estricta. |
| Integridad | Hash chain sin clave secreta: detecta ediciones accidentales o locales, no a un atacante que reescriba todo el repo y el ledger. | Firma de commits/etiquetas, atestaciones de release. |
| Windows sin firmar | Aviso de SmartScreen hasta contar con SignPath. | Publicar primero solo Linux/WSL o prerelease Windows marcado como no firmado. |
| Plataformas | Linux x64 y Windows x64; sin macOS ni arm64 en MVP. | Matriz de builds nativos por plataforma. |
| Multi-repo / multi-workspace | Un workspace activo por proceso MCP; un workspace puede abarcar N repos hijos. Memorias no relacionadas requieren entradas MCP/CLI separadas con `--root`. Sin capas por repo en v0.1. | Capas workspace + repo (overlay) o registro de workspaces, solo si el uso real lo exige. |

## 10. Riesgos arquitectónicos y decisiones asociadas

| Riesgo | Impacto | Respuesta |
|---|---|---|
| Agentes ignoran el protocolo | Vuelven a inventar reglas | Bloque `AGENTS.md` breve + herramientas MCP con descripciones explícitas + benchmark de acatamiento (documento 08). |
| Búsqueda léxica insuficiente | Contexto irrelevante o vacío | Benchmark de 40 consultas; ajuste de pesos; fallback siempre disponible (`norma_search_rules`, `norma_get_rule`, preguntar al usuario). |
| Deriva entre regla y ledger | Falsa confianza | `check` obligatorio en CI y antes de cerrar tareas; errores con remedio claro. |
| Firma Windows depende de terceros | Retraso del `.exe` firmado | Linux/WSL primero; `.exe` en CI; prerelease Windows sin firmar claramente etiquetado. |
| Complejidad del flujo | Fricción para el usuario | La persona pide en lenguaje natural a su LLM; las herramientas devuelven diff claro, pasos siguientes y valores por defecto razonables; CLI equivalente si se prefiere. |
| El LLM aprueba sin confirmación real | Cambio no deseado en el canon | Instrucciones explícitas en `norma_review_proposal`/`norma_approve_proposal`/`norma_reject_proposal`; `review_token` ligado a propuesta y versión; `confirm: true` obligatorio; perfiles restringidos para agentes; ledger y Git para detectar y revertir; elicitación no implementada en esta versión. |
| Reescritura del ledger | Pérdida de trazabilidad | Git conserva historial; commits firmados/PR protegido recomendados; límite documentado. |

## 11. Enlaces

- Formatos y reglas de integridad: [03 — Modelo de datos y formatos](03-modelo-de-datos-y-formatos.md).
- Contratos de CLI/MCP: [04 — Contratos de CLI y MCP](04-contratos-cli-y-mcp.md).
- Firma y releases: [06 — Empaquetado, firma y releases](06-empaquetado-firma-y-releases.md).
