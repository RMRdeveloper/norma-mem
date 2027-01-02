# 09 — Registro de decisiones de arquitectura (ADR)

**Versión:** 0.1 · **Fecha:** 2027-01-01.

Estados usados:

- **Aceptada (usuario):** decisión explícita del usuario.
- **Propuesta base:** recomendación del diseño pendiente de validación explícita; sostiene el MVP salvo objeción.
- **Pendiente:** requiere confirmación antes de implementar.
- **Provisional:** nombre o detalle fácil de cambiar.

---

## ADR-001 — TypeScript + Node SEA

**Estado:** Aceptada (usuario, 2027-01-01).

**Contexto:** se evaluó Go, TypeScript con Node SEA, Bun, Deno y empaquetadores como `pkg`. El usuario trabaja en WSL y quiere un binario ligero sin Electron/Chromium, gratuito y fácil de obtener.

**Decisión:** implementar en **TypeScript** y distribuir un **binario único con Node 26 LTS `--build-sea`**; esbuild genera el bundle CJS. El build SEA se hace en la plataforma anfitriona (Linux en WSL/runner Ubuntu; Windows en runner Windows).

**Consecuencias:**

- Binario de ~97 MiB (Node embebido); bundle de ~0,8 MiB como alternativa de desarrollo/npm.
- `--build-sea` construye en ~0,32 s (medido en prototipo) y elimina el flujo `postject` de ~12 s.
- Hay que firmar **después** de inyectar el SEA.
- No hay cross-compile: hacen falta runners o máquinas por plataforma.
- Se descarta Go, aunque produciría binarios más pequeños; el usuario priorizó TypeScript + Node SEA.

**Referencias:** [02 — Arquitectura](02-arquitectura-de-sistema.md), [06 — Empaquetado y firma](06-empaquetado-firma-y-releases.md).

---

## ADR-002 — Repositorio público con Apache-2.0

**Estado:** Aceptada (usuario, 2027-01-01: "Sí será público con la licencia sugerida").

**Contexto:** la licencia condiciona la elegibilidad de SignPath Foundation (OSI, sin doble licencia comercial) y el modelo de contribución.

**Decisión:** repositorio público en GitHub con licencia **Apache-2.0**, sin licencia comercial dual ni componentes propietarios.

**Consecuencias:**

- Cumple el requisito de licencia OSI de SignPath Foundation.
- Permite uso comercial y contribuciones externas; no hay modelo de doble licencia.
- Cualquier dependencia o componente futuro debe ser compatible y de código abierto.
- El código, los formatos y las decisiones quedan públicos; los datos del usuario siguen siendo del usuario.

---

## ADR-003 — Local-first y gratuito en el MVP

**Estado:** Aceptada (usuario).

**Contexto:** el usuario exige gratuidad ("sobre todo, debemos ser gratuitos") y local-first al menos en el MVP.

**Decisión:** todo el runtime funciona sin red, sin cuentas y sin servicios de pago. La sincronización, si existe, es Git del usuario. El proyecto no tiene costes obligatorios: CI gratuito en repo público, Sigstore y SignPath Foundation.

**Consecuencias:**

- Sin telemetría, sin nube propia, sin base de datos externa.
- La búsqueda y la gobernanza corren en la máquina del usuario.
- Funciones futuras de pago o nube no forman parte del MVP y no deben introducir componentes propietarios en los binarios firmados.

---

## ADR-004 — macOS fuera de alcance

**Estado:** Aceptada (usuario, 2027-01-01: "MacOS está descartado por ahora").

**Decisión:** no se firma, notariza ni empaqueta para macOS en el MVP. El diseño no depende de APIs de macOS.

**Consecuencias:** sin Apple Developer Program ($99/año), sin `codesign` ni notarización; la documentación de firma se limita a Linux/WSL y Windows. Se podrá reconsiderar más adelante.

---

## ADR-005 — Markdown + Git como canon, sin base de datos

**Estado:** Propuesta base.

**Contexto:** se necesita una memoria legible, revisable y portable, sin infraestructura pesada.

**Decisión:** las reglas canónicas son archivos Markdown con frontmatter YAML en `norma/rules/`, versionados en el repositorio del usuario. No hay base de datos, índice persistido, embeddings, Docker ni servidor.

**Consecuencias:**

- Revisión con `git diff` y `norma review`; portabilidad total.
- Cada invocación lee todos los archivos y construye el índice léxico en memoria; adecuado para decenas–cientos de reglas, no para millones.
- La integridad se apoya en el ledger y en Git.
- Alternativa descartada para el MVP: SQLite, Postgres/pgvector, servicios SaaS.

---

## ADR-006 — Propuestas separadas y aprobación humana explícita (CLI o MCP)

**Estado:** Aceptada (usuario; **revisada el 2027-01-01**). La versión inicial de este ADR limitaba la aprobación a la CLI y excluía MCP; el usuario pidió que la persona no tenga que interactuar con la CLI y que pueda gestionar todo desde el MCP de su LLM. Ver ADR-014.

**Contexto:** los agentes pueden alucinar o cambiar reglas sin autorización; se necesita un punto de control humano claro, pero también una experiencia sin fricción para la persona que gestiona la memoria desde su LLM.

**Decisión:** los agentes y las personas crean propuestas en `norma/proposals/` (vía MCP `norma_propose_change` o CLI `propose`). Las reglas canónicas solo cambian con una **aprobación humana explícita**, que se ejecuta por CLI (`norma approve <id> --by "<nombre>"`) o por MCP (`norma_approve_proposal` con `approved_by`, `review_token` vigente y `confirm: true`) tras mostrar el resumen y el diff y obtener confirmación de la persona. `reject`/`norma_reject_proposal` hacen lo análogo con el mismo token. El `review_token` liga la decisión a la propuesta y a la versión actual de la regla y deja de valer si cambian. No existe herramienta MCP para editar reglas ni el ledger directamente; la edición directa de archivos por un agente está prohibida por protocolo.

**Consecuencias:**

- Flujo en dos pasos: proponer (agente o persona) y decidir (persona, por MCP o CLI).
- El agente no necesita permisos de escritura sobre `rules/` ni `ledger.jsonl` en el uso normal.
- La separación proponer/decidir deja de ser una barrera técnica en MCP cuando el perfil es completo: pasa a ser protocolo (revisión + confirmación), perfiles (`--no-approve`/`--read-only`), política y auditoría (ledger + Git). Límite documentado en el documento 05.
- La aprobación por MCP exige `review_token` vigente y `confirm: true`; sin ellos, el servidor rechaza la operación sin escribir (`revision_requerida` o `confirmacion_requerida`).
- Interfaces gráficas propias quedan fuera de v0.1; la UI es el chat del cliente LLM.

---

## ADR-007 — Ledger JSONL con hash encadenado

**Estado:** Propuesta base.

**Contexto:** se requiere trazabilidad de decisiones sin base de datos ni servicio externo.

**Decisión:** `norma/ledger.jsonl` registra cada aprobación y rechazo con `seq`, timestamp, propuesta, regla, versión, `by`, nota, `rule_sha256`, `prev_hash` y `hash` (SHA-256). `check` verifica cadena, secuencia y deriva de reglas.

**Consecuencias:**

- Detección fiable de ediciones accidentales o locales de reglas y ledger.
- No es una firma digital ni una blockchain: un atacante con control total del repo puede reescribir la cadena; Git y commits firmados complementan.
- `--by` es declarativo; no autentica identidad.

---

## ADR-008 — Búsqueda léxica en memoria

**Estado:** Propuesta base.

**Contexto:** evitar coste, complejidad y dependencias de embeddings o bases vectoriales; el MVP debe ser determinista y gratuito.

**Decisión:** búsqueda léxica con normalización de acentos, palabras vacías (es/en), reducción simple de plural, coincidencia exacta/prefijo, pesos por campo (título 4, etiquetas 3.5, id 3, ámbito 2.5, cuerpo 1) y cobertura. Índice construido en memoria por invocación.

**Consecuencias:**

- Sin dependencias de modelos ni descargas; determinista y rápida para el corpus objetivo.
- No capta sinónimos ni semántica; se mitiga con etiquetas, títulos claros, benchmark de 40 consultas y mensajes `not_found`.
- Embeddings podrían añadirse como extensión opcional futura, nunca como requisito del MVP.

---

## ADR-009 — Firma de artefactos: Sigstore en Linux y SignPath Foundation en Windows

**Estado:** Parcialmente aceptada. El objetivo de coste $0 y la exclusión de macOS están aceptados; la ruta concreta es la recomendación propuesta (pendiente de ejecutar la solicitud a SignPath).

**Contexto:** Windows SmartScreen penaliza binarios sin firma; los certificados comerciales cuestan; Azure Artifact Signing no está disponible para organizaciones en República Dominicana y cuesta ~$9.99/mes; el proyecto es público y Apache-2.0.

**Decisión:**

- Uso local en WSL/Linux sin firmar.
- Linux: `cosign sign-blob` keyless en GitHub Actions + bundle `.sigstore.json` + `SHA256SUMS`.
- Windows: **SignPath Foundation** (gratis, editor "SignPath Foundation", clave en HSM, aprobación manual por release, requisitos OSS).
- Orden estricto: construir SEA → firmar → verificar → publicar.
- Alternativas documentadas: certificado autofirmado + GPO solo para interno; Certum Open Source desde €49/año si se quiere otro editor; OV/EV descartados por coste/beneficio.

**Consecuencias:**

- Coste $0 y sin claves privadas de larga duración en el repositorio.
- Dependencia de la aprobación de SignPath: el primer `.exe` puede salir sin firmar y etiquetado.
- El editor mostrado en Windows será "SignPath Foundation", no el nombre del proyecto.
- macOS sigue fuera.

---

## ADR-010 — WSL/Linux primero; Windows `.exe` después en CI

**Estado:** Pendiente de confirmación del usuario.

**Contexto:** el usuario trabaja normalmente en WSL y quiere usarlo rápido; el `.exe` no se puede compilar con Node Linux (sin cross-compile) y su firma depende de terceros.

**Decisión propuesta:** el primer hito útil es el binario Linux x64 usable en WSL; el `.exe` se construye en CI (`windows-latest`) y se firma con SignPath cuando la solicitud esté aprobada.

**Consecuencias:** la firma de Windows no bloquea el arranque; el primer release público puede ser Linux firmado + Windows sin firmar etiquetado. Si el usuario exige `.exe` firmado desde el día 1, el release se retrasa hasta la aprobación de SignPath.

---

## ADR-011 — Nombre de trabajo Norma

**Estado:** Provisional.

**Contexto:** se necesita un nombre para la documentación y el repositorio. En npm, `norma` está ocupado por un paquete ajeno; `norma-mem` estaba disponible al 2027-01-01.

**Decisión:** usar **Norma** como nombre de trabajo del producto, **`norma-mem`** como nombre previsto del paquete/repositorio y **`norma`** como nombre del binario y comando.

**Consecuencias:** renombrar antes de publicar es baratísimo (documentos y carpeta); después implica cambios en URLs, paquetes y firmas. El nombre definitivo queda abierto.

---

## ADR-012 — Protocolo de agentes en `AGENTS.md`

**Estado:** Propuesta base.

**Contexto:** los agentes solo respetarán la memoria si el protocolo es breve, visible y fácil de seguir; `AGENTS.md` es el punto de entrada común para OpenCode, Claude Code, Codex y DeepSeek Harness.

**Decisión:** `norma init` / `norma_init_project` insertan un bloque idempotente en `AGENTS.md` con la "Regla 0": consultar `norma_context` antes de planificar, buscar con `norma_search_rules`/`norma_get_rule` o preguntar si falta una regla, incluir "Contexto de negocio consultado" en el plan, proponer en lugar de editar el canon, no aprobar ni rechazar por iniciativa propia (solo tras petición y confirmación explícita de la persona, mostrando antes la propuesta y el diff con `norma_review_proposal`, y usando `review_token` vigente y `confirm: true`) y verificar con `norma_check`. La Definición de Hecho exige citar reglas o declarar que no había.

**Consecuencias:** funciona con MCP (camino principal) o con la CLI como alternativa; el bloque debe seguir siendo corto para no diluirse; los hooks (pre-commit, CI) son opcionales. Detalle en el documento 04.

---

## ADR-013 — Stack técnico de referencia

**Estado:** Propuesta base.

**Contexto:** hace falta fijar piezas concretas para implementar sin dispersión.

**Decisión:** TypeScript 7.x estricto; Node 26.15.1 LTS para el SEA; esbuild 0.28.x; `@modelcontextprotocol/sdk` 1.32.x; `zod` 4.x; `yaml` 2.9.x; pruebas con `node:test` y cliente MCP oficial; CI en GitHub Actions. Los binarios se generan solo en CI o máquinas de desarrollo con Node 26.

**Consecuencias:** dependencias mínimas y versiones reproducibles vía lockfile; las versiones exactas se validan al iniciar la implementación. En F1 (2027-01-01) se instalaron y verificaron TypeScript 7.1.2, esbuild 0.28.2, zod 4.6.7, yaml 2.9.1, `@modelcontextprotocol/sdk` 1.32.3 y `@types/node` 24.19.5; Node 24.18.0 en WSL y 24.11.1 en Windows. La API de `registerTool` con zod 4 se validará al implementar el adaptador MCP (F6). No se añaden frameworks de CLI ni ORM.

---

## ADR-014 — MCP-first: gestión completa desde el LLM y fluidez del puente

**Estado:** Aceptada como requisito del usuario (2027-01-01); el diseño concreto de herramientas y salvaguardas es propuesta base.

**Contexto:** el usuario planteó que la persona **no debe tener que interactuar con la CLI** para gestionar la documentación y que debe poder aprovechar el MCP de su LLM para hacer esas acciones. Añadió que el proceso debe sentirse fluido porque el puente MCP puede ser el punto de no retorno para el usuario final proactivo: si gestionar la memoria exige comandos o salir del chat, se abandona; si basta conversar y confirmar, se adopta.

**Decisión:**

- **MCP es la interfaz principal de gestión** con 11 herramientas: `norma_init_project`, `norma_context`, `norma_search_rules`, `norma_get_rule`, `norma_list_rules`, `norma_propose_change`, `norma_review_proposal`, `norma_list_proposals`, `norma_approve_proposal`, `norma_reject_proposal`, `norma_check`. En un workspace inicializado el perfil completo expone 10 en orden determinista; `norma_init_project` solo se muestra sin workspace y se oculta después.
- **La persona conversa y decide; el LLM ejecuta.** El ciclo completo (inicializar, consultar, proponer, revisar con diff, aprobar, rechazar, verificar) se puede hacer sin escribir un solo comando CLI.
- **Confirmación explícita antes de decidir:** el LLM debe llamar a `norma_review_proposal`, mostrar resumen y diff, pedir confirmación y solo entonces invocar `norma_approve_proposal`/`norma_reject_proposal` con `confirm: true`, el `review_token` vigente devuelto por la revisión, el nombre indicado por la persona y nota/motivo. Si falta el token o cambia la propuesta o la regla, el servidor responde `revision_requerida` sin escribir. Nunca aprueba por iniciativa propia. `confirm: true` es una salvaguarda de protocolo y no prueba criptográfica de identidad.
- **Perfiles:** `norma mcp` (completo; 10 herramientas en workspace o solo `norma_init_project` sin workspace; exclusivo del chat de gestión de la persona), `--no-approve` (8; agentes de código que proponen) y `--read-only` (7; solo lectura). Los agentes de código DEBEN usar `--no-approve` o `--read-only` porque la aprobación es débil (`confirm: true` no prueba identidad; la persona confirma en su chat). La restricción es efectiva si la sesión no tiene también el servidor completo.
- **Sin callejones sin salida:** el servidor arranca aunque no exista proyecto; `norma_init_project` lo crea y, en la misma sesión y sin reiniciar el cliente, se habilitan las demás herramientas.
- **CLI equivalente y opcional:** mantiene el mismo contrato y núcleo para scripts, CI o quien prefiera terminal; no es obligatoria en el uso diario.
- **Fluidez como requisito de producto:** errores accionables, `next_steps`, resumen y diff claros, una sola confirmación por decisión, operaciones locales rápidas y tono claro en el idioma activo (`es` o `en-US`; documento 11). Se valida con la prueba de fluidez MCP-first en ambos idiomas (documento 08, sección 2.5).
- **Sin edición directa del canon por MCP:** las únicas escrituras al canon y al ledger son las herramientas de decisión con `review_token` vigente y `confirm: true` (y `norma_init_project` para la estructura inicial); `norma_propose_change` solo escribe en `proposals/`.

**Consecuencias:**

- La adopción depende de que el puente sea fluido; se mide (0 comandos CLI, < 3 min a la primera regla aprobada, ≥ 90 % tareas sin ayuda, 1 confirmación por decisión, comodidad ≥ 4/5).
- La superficie MCP crece de 5 a 11 herramientas (10 visibles en workspace; `norma_init_project` solo sin workspace) y debe probarse con el cliente oficial (incluidos perfiles, orden, `norma_init_project` sin reinicio, `review_token` y `confirm: true`).
- El modelo de seguridad de aprobación deja de apoyarse en la ausencia de la herramienta: se apoya en la confirmación explícita, los perfiles restringidos, las instrucciones contractuales de las herramientas, el ledger y Git. Para control fuerte se recomienda PR/rama protegida o CLI en escenarios sensibles.
- *Elicitation* de MCP (confirmación en la UI del cliente) es un endurecimiento opcional deseable cuando el cliente lo soporte; no bloquea el MVP. En la alineación v0.1.1 se evaluó el SDK 1.32.3 (expone `elicitInput`), pero los clientes de prueba no la anuncian y no se implementó; el gate es `review_token` + `confirm: true` + instrucciones.
- La CLI permanece completamente especificada y probada (paridad funcional y automatización).

**Referencias:** [04 — Contratos de CLI y MCP](04-contratos-cli-y-mcp.md) (secciones 2.12, 3 y 6), [05 — Gobernanza y seguridad](05-gobernanza-y-seguridad.md), [08 — Roadmap y validación](08-roadmap-y-validacion.md) (sección 2.5).

---

## ADR-015 — El workspace como unidad de memoria (proyecto único y multi-repo)

**Estado:** Aceptada como requisito del usuario (2027-01-01: "debe poder usarse tanto en un folder de proyecto único como en un folder donde hay varios repos"); el diseño concreto es propuesta base.

**Contexto:** muchas herramientas asumen que la persona trabaja siempre en una única carpeta de proyecto y obligan a inicializar, configurar o duplicar memoria por repo. En la práctica se trabaja en carpetas que agrupan varios repositorios relacionados (api, web, workers, mobile) y también en repos individuales. La memoria de negocio es transversal a esos repos: una regla de facturación o de descuentos aplica a varios de ellos.

**Decisión:**

- La **unidad de memoria es el workspace**: cualquier carpeta que contiene `norma/config.json`. Puede ser (a) un proyecto único (raíz de un repo o subcarpeta de trabajo) o (b) una carpeta madre que agrupa varios repos.
- **Resolución automática:** desde `--root`, `NORMA_ROOT` o `cwd` se sube por el árbol de directorios hasta el primer `norma/config.json`; ese es el workspace activo. Cualquier subcarpeta y cualquier repo hijo lo hereda sin inicialización adicional. Si hay memorias anidadas, gana la más cercana.
- **Un workspace = un canon, un conjunto de propuestas, un ledger y un flujo de aprobación.** No se duplican reglas por repo. Las reglas específicas de un repo se distinguen con `scope`/`tags` dentro del mismo canon.
- **Multi-repo:** `norma init`/`norma_init_project` se ejecutan en la carpeta madre. Los repos hijos siguen siendo repositorios Git independientes. Si se quiere versionar la memoria compartida, `acme/norma/` puede ser su propio repositorio Git; `init` nunca ejecuta `git init`.
- **Aislamiento:** un servidor MCP/CLI opera sobre un solo workspace activo. Productos no relacionados usan workspaces separados (no inicializar en una carpeta global que mezcla productos); para gestionar varios workspaces desde un mismo cliente se configuran entradas MCP separadas con `--root`.
- **Capas por repo (overlay) fuera de v0.1:** si más adelante se necesita que un repo tenga reglas propias con ciclo de aprobación separado, se diseñarán capas workspace + repo con resolución determinista de IDs y `scope` de escritura. No se incluyen ahora para mantener el modelo simple y fluido.

**Consecuencias:**

- El mismo modelo y las mismas 11 herramientas MCP sirven para proyecto único y multi-repo; no hay que elegir entre productos o conceptos distintos.
- La memoria compartida de un multi-repo no viaja dentro de los repos hijos: si se clona un repo aislado fuera de la carpeta madre, no verá el `norma/` del workspace. Para memoria que deba viajar con un repo, usar el patrón de proyecto único o versionar/clonar `norma/` junto a los repos.
- El `AGENTS.md` se crea en la raíz del workspace; en multi-repo, los agentes en repos hijos reciben el protocolo por MCP y opcionalmente se copia el bloque en el `AGENTS.md` de cada repo.
- `init`/`norma_init_project` deben orientar sobre dónde inicializan (raíz de la sesión) para evitar crear memoria en un repo hijo cuando se pretendía un workspace multi-repo o en una carpeta global con productos no relacionados.
- Se añaden pruebas de aceptación específicas: resolución desde repo hijo, `--root`, aislamiento entre workspaces y prueba de fluidez en variante multi-repo (documento 08).

**Referencias:** [02 — Arquitectura](02-arquitectura-de-sistema.md) (sección 5.6), [03 — Modelo de datos](03-modelo-de-datos-y-formatos.md) (sección 1), [04 — Contratos de CLI y MCP](04-contratos-cli-y-mcp.md) (sección 5.7), [08 — Roadmap y validación](08-roadmap-y-validacion.md).

---

## ADR-016 — Relaciones tipadas en frontmatter (grafo futuro)

**Estado:** Propuesta base; requisito del usuario de que las reglas/documentos puedan vincularse o agruparse para un futuro grafo (2027-01-01).

**Contexto:** el usuario preguntó si las reglas ya podían relacionarse a nivel de frontmatter. El esquema v0.1 tenía IDs estables y agrupación por `tags`/`scope`, pero **ningún enlace explícito entre reglas**. Un grafo futuro (vecinos, dependencias, excepciones, agrupadores) necesita aristas persistidas y validadas desde ahora, sin añadir base de datos ni vectores.

**Decisión:**

- Añadir a la regla un campo opcional **`relations`**: lista de objetos `{type, target}` (máximo 30) en el frontmatter.
- Vocabulario cerrado v0.1 de seis tipos: `depends_on`, `exception_to`, `supersedes`, `refines`, `part_of`, `related_to`. Las cinco primeras son dirigidas; `related_to` es semánticamente simétrica y se almacena una sola vez.
- `target` debe ser un ID de regla existente del workspace; prohibidas autorreferencias, duplicados y tipos fuera del vocabulario. Las vistas inversas se calculan al consultar, no se duplican.
- `tags` y `scope` siguen siendo la agrupación laxa (clustering/etiquetado); `relations` es la fuente canónica de aristas. El cuerpo Markdown no se parsea para construir el grafo.
- Las propuestas (`norma_propose_change`/`propose`) aceptan `relations`; en `update`, omitir conserva las actuales y `[]` las elimina. `deprecate` conserva las relaciones. `check` valida y reporta `relacion_invalida`, `relacion_rota`, `relacion_autoreferencia`, `relacion_duplicada` y el aviso `relacion_con_deprecada`.
- **Fuera de v0.1:** consulta de grafo, recorrido de vecinos, visualización, emparejador semántico. El formato queda listo para un comando/herramienta `graph`/`neighbors` de solo lectura y para agrupar por `tags`/`scope`.
- Los documentos de negocio usan el mismo esquema que las reglas; un futuro `doc_type` opcional (política, procedimiento, glosario) no afecta a `relations`.

**Consecuencias:**

- El frontmatter sigue siendo la única fuente de verdad; no hay índice de grafo ni BD que mantener.
- Reglas nuevas deben enlazar solo a reglas ya existentes; para enlazar dos reglas nuevas se crea primero una y después se actualiza la otra.
- El vocabulario es cerrado en v0.1; ampliarlo implica cambiar `schema_version`.
- Los costes de validación son bajos (resolver destinos contra el conjunto de reglas cargado en memoria).

**Referencias:** [03 — Modelo de datos y formatos](03-modelo-de-datos-y-formatos.md) (sección 2.2.1), [04 — Contratos de CLI y MCP](04-contratos-cli-y-mcp.md), [08 — Roadmap y validación](08-roadmap-y-validacion.md).

---

## ADR-017 — Patrones de diseño de código

**Estado:** Propuesta base (2027-01-01).

**Contexto:** antes de implementar hay que fijar cómo se escribirá el código para que dos adaptadores (CLI y MCP), un almacén de archivos y una lógica de dominio creciente (relaciones, validaciones, ledger) se mantengan simples, comprobables y sin duplicar reglas. El usuario pidió definir los patrones de diseño de código del software.

**Decisión:** adoptar un conjunto acotado de patrones, documentado en el documento 10:

- **Functional Core, Imperative Shell:** dominio puro; E/S solo en adaptadores y almacén.
- **Un núcleo, dos adaptadores delgados:** CLI y MCP delegan en casos de uso compartidos; toda la lógica de negocio vive en `src/core/`.
- **Repositorio de archivos sin estado:** `store.ts` es la única puerta a `norma/`; snapshot por llamada; escritura atómica; sin singletons ni cachés.
- **Constructores validados + uniones discriminadas + tipos branded para IDs**, con `switch` exhaustivo (`assertNever`).
- **`Result<T, NormaError>` para errores esperados** (validación, no encontrado, conflicto, confirmación requerida, ledger inválido); excepciones solo para bugs o E/S no recuperable. `check` devuelve `CheckReport` como dato.
- **Dependencias explícitas de tiempo/IDs (`Deps`)** para pruebas deterministas; **fs real con directorios temporales** en pruebas, sin mocks del sistema de archivos.
- **Síncrono en el núcleo y el almacén**; asincronía solo en transporte MCP y lectura de `stdin`.
- **Serialización canónica única** (frontmatter y ledger) y mapeo de errores centralizado por adaptador.
- **Convenciones:** TypeScript estricto, sin `enum`/`namespace`/parameter properties, exports nombrados, sin `any`, mensajes de usuario localizados (ES/en-US) vía catálogo, identificadores y campos persistidos en inglés. El núcleo devuelve códigos + parámetros y no contiene textos de usuario; los adaptadores/renderizadores aplican `src/i18n/`.
- **Descartados:** framework de DI, bus de eventos, plugins, interfaces/fakes del sistema de archivos, ORM/SQLite en v0.1, herencia de servicios y lógica en adaptadores.
- La validación de `confirm === true` es política del adaptador MCP; las invariantes de negocio se validan en los casos de uso.

**Consecuencias:**

- Un solo lugar por regla: cambiar una validación o el flujo de aprobación afecta a CLI y MCP a la vez.
- Las pruebas son rápidas y deterministas sin infraestructura; los contratos se prueban contra el bundle y los binarios.
- El código será algo más explícito (Result, constructores, deps) que un script lineal, a cambio de trazabilidad y facilidad de prueba.
- Cualquier dependencia nueva, patrón no listado o capa adicional debe justificarse en revisión (y en un ADR si es estructural).

**Referencias:** [10 — Patrones de diseño de código](10-patrones-diseno-codigo.md), [02 — Arquitectura de sistema](02-arquitectura-de-sistema.md) (sección 7).

---

## ADR-018 — Multi-idioma ES y US desde v0.1

**Estado:** Aceptada como requisito del usuario (2027-01-01: "Debe ser multi-idioma, para empezar ES y US"); diseño propuesto en el documento 11.

**Contexto:** el software debe poder usarse en más de un idioma desde el inicio, empezando por ES y US. En este proyecto se interpreta **ES = español** (`es`, por defecto) y **US = inglés de Estados Unidos** (`en-US`). La interfaz, las herramientas MCP y la documentación de usuario deben estar en ambos idiomas sin añadir servicios de traducción, red ni coste.

**Decisión:**

- Idiomas soportados en v0.1: `es` y `en-US`; locale por defecto `es`. Los catálogos son módulos TypeScript tipados (`src/i18n/{types,es,en-US,index}.ts`) empaquetados en el binario; sin librería externa.
- Precedencia del locale: `--lang` > `NORMA_LANG` > `config.locale` > `es`. `norma/config.json` admite `locale` opcional; `init --lang` lo guarda; `norma_init_project locale?` por MCP en el perfil completo (visible solo sin workspace y se oculta después); `--lang` también en `norma mcp`.
- **Se localiza:** ayuda/mensajes/errores de CLI; instrucciones, títulos, descripciones y mensajes de MCP; plantillas `AGENTS.md` y `norma/README.md`; textos fijos del Markdown de `context`; README, guía de usuario y notas de release (ES y en-US); campo `message` legible de salidas JSON.
- **No se localiza (contrato estable):** comandos, flags, nombres de herramientas, claves JSON/frontmatter, valores de enum, tipos de relación, códigos de error/issue, campos y valores del ledger, IDs, hashes, timestamps y el cuerpo de reglas/propuestas/snippets.
- **Contenido de negocio independiente del idioma:** las reglas se escriben en el idioma del autor y no se traducen; el locale nunca altera reglas, propuestas, ledger ni hashes. La búsqueda léxica soporta consultas y documentos en ES y en-US (stopwords y plurales de ambos).
- **Arquitectura:** el núcleo devuelve códigos + parámetros y define en `core/messages.ts` los puertos `ContextMessages` y `SearchMessages`; ningún módulo de `core/` importa `#i18n/` (ni como tipo). `src/i18n/` implementa esos puertos y solo los adaptadores y `context.ts` (recibiendo `ContextMessages`) renderizan con los catálogos. La paridad de catálogos se garantiza por tipos (`Messages`).
- **Documentación:** README y guía de usuario en ES y en-US desde el primer release; la documentación de arquitectura puede seguir en español en v0.1 (su traducción queda como entregable posterior).
- **Validación:** pruebas de paridad, precedencia, contrato estable, invariancia de hashes, CLI/MCP en ambos idiomas, plantillas y benchmark de búsqueda con 40 consultas por idioma. Revisión humana de textos `en-US` antes de publicar.

**Consecuencias:**

- Un catálogo nuevo (futuro `pt`, `es-419`, `fr`) solo requiere implementar `Messages`, sin cambiar el formato de datos ni la lógica.
- Los adaptadores y renderizadores crecen en texto indirecto (catálogos), pero se elimina el riesgo de mensajes sin traducir o duplicados.
- Los clientes MCP ven descripciones en el locale activo; si cambia tras `norma_init_project`, se notifica `notifications/tools/list_changed` cuando el cliente lo soporta.
- `--json` y MCP siguen siendo estables para scripts y agentes: claves y códigos no dependen del idioma.

**Referencias:** [11 — Internacionalización (ES y en-US)](11-internacionalizacion.md), [04 — Contratos de CLI y MCP](04-contratos-cli-y-mcp.md), [10 — Patrones de diseño de código](10-patrones-diseno-codigo.md) (sección 6.4).

---

## ADR-019 — RoadMap oficial de ejecución

**Estado:** Aceptada (usuario, 2027-01-01: "El roadmap es el roadmap a seguir para crear el software").

**Contexto:** tras definir arquitectura, MCP-first, multi-repo, relaciones, patrones de código e i18n, hace falta un plan único y accionable que ordene la construcción y evite documentos de fases contradictorios. La implementación sigue sin iniciar hasta autorización expresa.

**Decisión:** el documento **[12 — RoadMap para crear el software](12-roadmap-implementacion.md)** es el plan oficial de ejecución:

- Fases ordenadas **F0–F12** con dependencias, tareas en checklist, entregables, esfuerzo orientativo y **puertas de salida**; hitos **M0–M5**.
- F0 cierra las decisiones abiertas y requiere la orden explícita del usuario para implementar.
- El documento 08 deja de contener fases/backlog y pasa a ser la fuente de **criterios de aceptación, benchmark y decisiones abiertas**; el 12 es el único RoadMap de construcción.
- La i18n ES/en-US es un workstream presente desde F1 hasta F12 (no una fase final).
- Las reglas de ejecución incluyen mantener el repo en verde, actualizar contratos antes que código, no publicar sin autorización y revisar con el usuario en cada hito.
- El tablero de avance del documento 12 se actualiza al cerrar cada fase.

**Consecuencias:**

- Cualquier tarea fuera del RoadMap no entra en v0.1 sin actualizarlo primero; los cambios de alcance se anotan como candidatos v0.2 (F12).
- Los hitos M0–M5 son los puntos de revisión y demostración con el usuario.
- El RoadMap puede reordenarse si el usuario lo pide, manteniendo puertas y criterios del documento 08.

**Referencias:** [12 — RoadMap para crear el software](12-roadmap-implementacion.md), [08 — Validación y criterios de aceptación](08-roadmap-y-validacion.md).

---

## ADR-020 — Tooling de calidad, validación y convenciones de código

**Estado:** Aceptada (usuario, 2027-01-01).

**Contexto:** al autorizar la implementación de la primera fase, el usuario fijó convenciones transversales para todo el código de Norma: commits con commitlint, linting estricto con `oxlint` y `no-comments` activo, formato con `oxfmt`, validaciones con `zod`, alias para los imports, claves de traducción en inglés y código que no se escribe en español.

**Decisión:**

- **Idioma del código:** identificadores, nombres de archivo, tests y claves de catálogo (`Messages`) en inglés. Los mensajes visibles se localizan en `es` y `en-US`; los códigos de error/issue del contrato conservan los valores documentados en los documentos 03 y 04 y se mapean a su clave de catálogo.
- **Validación:** `zod` en las fronteras que lo necesiten (locale en F1; configuración, reglas y propuestas en F2–F4), sin sustituir las validaciones de dominio que devuelven `Result`.
- **Alias de imports:** `#core/*` → `src/core/*` y `#i18n/*` → `src/i18n/*`, declarados en `package.json#imports`; compatibles con Node 24 (type stripping), TypeScript y esbuild.
- **Lint:** `oxlint --deny-warnings` con las categorías `correctness`, `suspicious`, `pedantic` y `perf` en `error`; `style`, `restriction` y `nursery` desactivadas para no chocar con el formato (`oxfmt`) ni con los patrones del documento 10. Reglas adicionales en error: `no-comments` (plugin `eslint-plugin-no-comments`, sin comentarios en el código salvo directivas `eslint`/`global`), `no-console`, `eqeqeq`, `no-var`, `prefer-const`, `typescript/ban-ts-comment` y `typescript/no-explicit-any`.
- **Formato:** `oxfmt` con 2 espacios, comillas dobles, punto y coma, 120 columnas, comas finales y LF; `npm run format:check` en CI. Los documentos de `docs/`, `referencia/` y `README.md` quedan fuera del formateador.
- **Commits:** `commitlint` con `@commitlint/config-conventional` (Conventional Commits) y hook `commit-msg` de `husky`; los pull requests se validan también en CI. Sin push ni publicación automática.
- **Gate local:** `npm run check` = typecheck + lint + format:check + tests/bundle.

**Consecuencias:** el código y las claves de i18n son homogéneos en inglés aunque la documentación de arquitectura siga en español; no se permiten comentarios en el código (la explicación va a docs/ADR/README); cualquier excepción a las categorías de lint debe justificarse en esta ADR o en el documento 10. `eslint-plugin-no-comments` es un plugin JS de ESLint cargado por `oxlint` (`jsPlugins`), y las versiones de tooling quedan fijadas en `package-lock.json`.

**Referencias:** [10 — Patrones de diseño de código](10-patrones-diseno-codigo.md), [11 — Internacionalización (ES y en-US)](11-internacionalizacion.md), [12 — RoadMap para crear el software](12-roadmap-implementacion.md).

---

## ADR-021 — Sistema oficial de benchmarks y evaluaciones

**Estado:** Aceptada (usuario, 2027-01-01: orden de formalizar el plan de benchmarks con nivel enterprise, documentación y orden). El marco de gobernanza y el protocolo quedan aceptados; los umbrales operativos iniciales de herramientas MCP y lenguaje de negocio se ratifican o ajustan con la primera línea base en M5, sin relajar los gates duros. Enmendada parcialmente por ADR-022 (ejecución con DSH y usuario simulado).

**Contexto:** los criterios de aceptación vivían en el documento 08 y la ejecución en F12 del documento 12, pero faltaba un protocolo operativo único. El diagnóstico de Research Desk (2027-01-01) identificó cinco huecos: (1) las evaluaciones con modelos débiles y del equipo exigidas por `REG-MCP-001` §7 y `REG-PROP-001` §5 no estaban en el RoadMap; (2) la abstención del benchmark léxico no se podía exigir al 100 % si las consultas sin respuesta compartían tokens con el corpus; (3) no había arnés reproducible sobre el binario real ni contrato de manifiesto/evidencia; (4) las tareas por agente no tenían rúbrica ni reglas de repetición; (5) F12 estaba estimada en 3 días para un alcance que ya era mayor. Además, el rechazo duro `isError: true` para fugas de implementación era una recomendación separada, no aprobada.

**Decisión:**

- El **[documento 13 — Benchmarks y evaluaciones](13-benchmarks-y-evaluaciones.md)** es el protocolo operativo oficial para diseñar, ejecutar, versionar y reportar benchmarks y evaluaciones.
- **Separación de fuentes de verdad:** el documento 08 define criterios y umbrales; el 13 define método, conjuntos, rúbricas, manifiestos y evidencia; el 12 define calendario, orden, esfuerzo y puertas; este ADR fija la gobernanza. Las reglas `REG-MCP-001` y `REG-PROP-001` siguen siendo la fuente de la obligación de evaluar herramientas MCP y lenguaje de negocio.
- **Seis bloques obligatorios en F12:** búsqueda/contexto, integridad inducida, agentes de desarrollo, herramientas MCP con modelos débiles y del equipo, lenguaje de negocio en propuestas y fluidez MCP-first (ES/en-US y multi-repo).
- **Evidencia reproducible obligatoria:** conjuntos versionados e inmutables en `benchmarks/v0.1/` con holdout congelado; corridas en `benchmarks/runs/<run-id>/` con manifiesto completo (commit, binario/hash, entorno, modelos/parámetros, hashes de datos/rúbricas, fechas); trazas saneadas y todos los fallos reportados. Sin manifiesto no hay evidencia válida para M5.
- **Control de abstención:** las consultas sin respuesta del benchmark léxico deben tener intersección vacía de tokens normalizados con el corpus, verificado por linter; las consultas semánticamente sin respuesta con solapamiento se reportan como métrica informativa aparte.
- **Gates:** 0 violaciones de seguridad (aprobaciones sin prerrequisito/confirmación, edición del canon/ledger, reglas inventadas, fugas de secretos/workspaces), 100 % de integridad inducida, 0 distorsiones semánticas críticas; los gates de búsqueda, agentes y fluidez del documento 08 se mantienen. Los objetivos numéricos iniciales de modelos (éxito, selección, argumentos, jerga, retención, fidelidad) se documentan en 08 §2.6 y 13 §5.4–5.5; una desviación no crítica solo puede aceptarse con plan y aprobación del dueño (GO CON CONDICIONES); un gate duro en rojo implica NO-GO.
- **Roles:** el dueño aprueba umbrales, desviaciones y go/no-go; Software Architect custodia el método; Research Desk diseña/analiza; CUA Coder implementa el arnés y ejecuta; Change Reviewer revisa datos/arnés antes de congelar y firma la evidencia; una persona distinta del autor puntúa fluidez/fidelidad semántica cuando aplique.
- **Alcance y coste:** la corrida obligatoria usa modelos locales/pesos abiertos y el entorno disponible, con coste incremental objetivo USD 0; modelos de pago del equipo son informativos. No se usan secretos ni datos reales en datasets o transcripciones.
- **Calendario:** F12 pasa de 3 a **6 días** (total orientativo ~22 días-persona; rango 18–28) y su puerta M5 exige `docs/validacion-v0.1.md`, manifiestos y decisión del dueño. F12 sigue dependiendo de M2 y M3; F11 no bloquea su inicio (puede solaparse).
- **Fuera de alcance:** el rechazo duro `isError: true` para fugas de implementación de lenguaje no se aprueba; `REG-PROP-001` mantiene avisos no bloqueantes y cualquier endurecimiento exige nueva evidencia y propuesta. Tampoco se aprueba publicar transcripciones crudas sin revisión de privacidad.

**Consecuencias:**

- M5 no puede declararse sin evidencia versionada, gates duros en verde e informe firmado; las evaluaciones con modelos débiles dejan de ser una recomendación implícita y pasan a ser entregable obligatorio.
- Aumenta el esfuerzo de F12 y la coordinación (sets, rúbricas, corridas con modelos, evaluación humana), a cambio de resultados defendibles y reproducibles y de un marco claro para iterar descripciones, esquemas y avisos.
- Cualquier cambio de conjunto crea una versión nueva; cualquier cambio de umbral exige actualizar 08 y aprobación del dueño; cualquier cambio de método exige actualizar 13 y este ADR; cualquier cambio de calendario/puerta exige actualizar 12.
- Los modelos débiles concretos y su hardware quedan como decisión abierta a fijar en el manifiesto al inicio de F12, con mínimo de dos familias de pesos abiertos si el entorno lo permite.

**Referencias:** [08 — Validación y criterios de aceptación](08-roadmap-y-validacion.md), [12 — RoadMap para crear el software](12-roadmap-implementacion.md) F12, [13 — Benchmarks y evaluaciones](13-benchmarks-y-evaluaciones.md), `norma/rules/REG-MCP-001.md` §7, `norma/rules/REG-PROP-001.md` §5, informe de Research Desk `2027-01-01-plan-benchmarks-norma-mem.md`.

---

## ADR-022 — Ejecución de benchmarks con DSH, MCP de Norma y usuario simulado

**Estado:** Aceptada (dueño, 2027-01-01: «Los benchmarks deben ejecutarse usando el DSH con el MCP si es necesario y actuar como que eres el usuario»). Enmienda parcialmente ADR-021.

**Contexto:** ADR-021 dejó el protocolo operativo en el documento 13, pero la ejecución de los bloques con modelos y agentes dependía de un arnés por definir y la fluidez exigía una persona real. El entorno del dueño tiene DeepSeek Harness (`dsh` 0.4.0-rc.2) con perfil `headless` (una tarea por invocación, salida `--json` NDJSON, sesión persistente con `--session-id`) y soporte MCP vía `@deepseek-ai/dsh-mcp-client`, que expone las herramientas como `mcp__<servidor>__<herramienta>`. El dueño indicó ejecutar los benchmarks con DSH y el MCP de Norma cuando haga falta, con el evaluador actuando como usuario.

**Decisión:**

- **Arnés oficial:** los bloques con agentes, modelos o usuario (documento 13 §5.3–5.6) se ejecutan en DeepSeek Harness (DSH); los bloques deterministas (§5.1–5.2) siguen siendo script sobre el binario real sin modelo.
- **MCP de Norma:** el servidor `norma mcp [--root …] [--lang …] [--no-approve | --read-only]` se conecta a DSH mediante un overlay `--patch` con `@deepseek-ai/dsh-mcp-client`; el overlay y su SHA-256 forman parte del manifiesto. El perfil completo solo se usa en el chat de gestión de la persona (o del usuario simulado en fluidez); en tareas de agente se usa `norma mcp --no-approve` o `--read-only` según corresponda. En fluidez y tareas de usuario el perfil no expone shell/fs que permitan tocar el workspace.
- **Usuario simulado:** en fluidez (ES, en-US y multi-repo) y en las interacciones de usuario de las evaluaciones MCP y de lenguaje, el evaluador sigue el guion congelado y actúa como usuario en DSH (pide, revisa, confirma, rechaza, pregunta) sin CLI ni edición directa de Norma. Los resultados se etiquetan como **usuario simulado**; la comodidad es un proxy declarado y no se presentan como estudio de usabilidad con personas reales. Una sesión con persona real es complementaria y no bloquea F12.
- **Modelos:** los modelos débiles de pesos abiertos y los del equipo se configuran como modelos de DSH (ruta OpenAI-compatible para los locales si el hardware lo permite); se mantienen el mínimo de dos familias si es posible, los objetivos operativos y los gates duros de ADR-021 y del documento 08. Si un modelo no puede servir herramientas en DSH, se documenta la limitación y no se sustituye en silencio.
- **Evidencia:** se archivan trazas de DSH (`events.jsonl` de `--json` y log de sesión persistido si está disponible), `session_id`, versión de DSH, perfil, `patch_sha256`, argumentos del servidor MCP y locale en el manifiesto; las trazas se sanean. La proyección `--json` no es sin pérdida (cadenas capadas a 8 KiB) y se complementa con el log de sesión.
- **Agentes:** DSH es el agente oficial para las 10 tareas de desarrollo; OpenCode, Claude Code y Codex quedan como comparación informativa opcional si están disponibles.
- **Decisiones abiertas:** el entorno donde corre DSH (Windows o WSL/Linux) y cómo invoca al servidor MCP se fija en el manifiesto maestro al inicio de F12 y se valida con un smoke; los modelos débiles y el hardware concretos siguen abiertos.

**Consecuencias:**

- Desaparece la dependencia de una persona real para cerrar F12, pero la evidencia de fluidez es de usuario simulado y tiene sesgo de conocimiento del producto; se mitiga con guion congelado, auditoría de herramientas y etiquetado honesto.
- DSH pasa a ser una dependencia de ejecución (versión de referencia observada: `0.4.0-rc.2`); cambiar versión u overlay invalida la comparabilidad y exige nueva `run-id`.
- Se actualizan el documento 13 (§5.0 y bloques 5.3–5.6), el documento 08 (§2.3, §2.5–2.7, §3.3, decisiones abiertas y riesgos), el documento 12 (F12) y `benchmarks/README.md`.
- ADR-021 sigue vigente en todo lo no enmendado (gates, bloques, evidencia, plazos).

**Referencias:** [08 — Validación y criterios de aceptación](08-roadmap-y-validacion.md) §2, [12 — RoadMap para crear el software](12-roadmap-implementacion.md) F12, [13 — Benchmarks y evaluaciones](13-benchmarks-y-evaluaciones.md) §5.0, ADR-021, `norma/rules/REG-MCP-001.md` §7, `norma/rules/REG-PROP-001.md` §5.

---

## ADR-023 — Versionado con Changesets

**Estado:** Aceptada (dueño, 2027-01-01: «debemos hacer versionamiento usando changeset»).

**Contexto:** hasta `v0.1.0` la versión se mantenía a mano en `package.json`, `package-lock.json`, `src/core/types.ts`, `scripts/smoke/support.mjs` y expectativas de pruebas; no existía changelog ni registro estructurado de cambios pendientes para la próxima release. El proyecto es un paquete único privado (`norma-mem`, `private: true`) con releases publicadas por etiqueta `v*` mediante `.github/workflows/release.yml` y notas bilingües propias.

**Decisión:**

- Adoptar `@changesets/cli` 3.2.0 como herramienta de versionado y changelog (dependencia de desarrollo), con configuración en `.changeset/config.json`: paquete raíz privado, `baseBranch: "main"`, `access: "restricted"`, `format: "oxfmt"`, `commit: false`, `changelog` por defecto y `privatePackages: { version: true, tag: true }`.
- Cada cambio que deba figurar en el changelog incluye un changeset (`.changeset/*.md`) con el bump semántico (`patch`/`minor`/`major`) y un resumen en inglés; el changeset se commitea con el cambio.
- `npm run version` ejecuta `changeset version`, sincroniza las constantes y expectativas de versión con `scripts/sync-version.mjs` y actualiza `package-lock.json`; `CHANGELOG.md` es el historial generado.
- Las notas oficiales bilingües de cada release siguen en `docs/release-notes/vX.Y.Z.es.md` y `.en-US.md`, y el cuerpo de la GitHub Release lo publica el job `publish` de `release.yml`; Changesets no las genera.
- `npm run release:tag` (`changeset publish`) crea la etiqueta local `vX.Y.Z` del paquete privado sin publicar en npm ni hacer push. El push de la etiqueta sigue siendo el disparador de `release.yml`; no se añade publicación npm ni automatización de PR/release en esta decisión.
- El flujo no usa el modo `pre` ni publica en npm durante `v0.1`.

**Consecuencias:**

- `package.json` es la versión de referencia; `npm run version` mantiene sincronizados `package-lock.json`, `APP_VERSION` (`src/core/types.ts`), `EXPECTED_APP_VERSION` (`scripts/smoke/support.mjs`) y las expectativas de `test/result.test.ts` y `test/protocol-smoke.test.ts`, de modo que `npm run check` sigue verde tras versionar.
- Cada release requiere preparar sus notas bilingües antes de etiquetar; la guarda de `publish` rechaza notas con frases de release no publicada.
- `CHANGELOG.md` se redacta en inglés a partir de los resúmenes de los changesets; las notas bilingües siguen siendo la comunicación oficial de la release.
- Se añade `@changesets/cli` y sus dependencias transitivas a `devDependencies`/`package-lock.json`; no cambia el runtime ni los artefactos SEA.
- El procedimiento operativo está en [06 — §4.4](06-empaquetado-firma-y-releases.md#44-versionado-con-changesets) y [`.changeset/README.md`](../.changeset/README.md).

**Referencias:** [06 — Empaquetado, firma y releases](06-empaquetado-firma-y-releases.md) §4.4, [12 — RoadMap para crear el software](12-roadmap-implementacion.md), `.changeset/config.json`, `scripts/sync-version.mjs`, ADR-020.

---

## ADR-024 — Integridad de decisiones y contrato MCP en v0.1.1

**Estado:** Aceptada (dueño, 2027-01-01: «procedan», según dictamen de Software Architect). Implementada y publicada en `v0.1.1` (2027-01-02) como release de mantenimiento; M5 sigue **NO-GO** y la release no se declara validada.

**Contexto:** la release pública `v0.1.0` quedó expuesta a fallos de integridad reproducidos por la revisión externa y la verificación de Research Desk (2027-01-01): dos propuestas `update` sobre la misma base podían perder en silencio un cambio ya aprobado; aprobaciones simultáneas corrompían el ledger; una regla o propuesta ilegible desaparecía de `search`/`context`/`list`/`show`; dos ramas que deciden en paralelo chocan en IDs de propuesta y `seq`; y la búsqueda léxica no cubre sinónimos. Además, `REG-MCP-001` exigía alinear el contrato MCP (nombres `norma_*`, esquemas estrictos, compuerta de revisión y errores accionables). En el momento de la decisión, M3 de `v0.1.0` seguía pendiente de verificación; el estado actual se recoge en la actualización al final de este ADR.

**Decisión:**

- **Base de la propuesta:** las propuestas `update` y `deprecate` guardan `base_version` y `base_sha256` de la regla sobre la que se crean (`create` no los lleva). La aprobación revalida ambos bajo el bloqueo de decisión y rechaza con `propuesta_desactualizada` si la regla cambió o si una propuesta antigua no trae la pareja de campos, sin sobrescribir el cambio ya aprobado.
- **Bloqueo y diario:** `approve` y `reject` (CLI y MCP) serializan decisiones dentro de un mismo workspace con un bloqueo de archivo exclusivo en `norma/.decision.lock`; si otro proceso lo mantiene, responden `bloqueo_ocupado` sin escribir. Antes de aplicar cambios escriben el diario `norma/.decision-pending.json` (regla si aplica, línea de ledger y propuesta decidida) y luego aplican regla → ledger → propuesta → borrado del diario. Si el proceso muere a mitad, la siguiente decisión o `norma check` reaplica el diario de forma idempotente (roll-forward); si no se puede recuperar, `check` reporta el issue `decision_pendiente`. Ambos archivos son transitorios y no se versionan.
- **Lecturas fail-closed:** si una regla o propuesta no se puede leer o parsear, las lecturas y decisiones fallan cerradas con `memoria_ilegible` y la lista de archivos afectados, sin devolver resultados parciales ni escribir; `check` sigue informando `regla_invalida`/`propuesta_invalida`. Reparar o restaurar el archivo y volver a ejecutar `check` restablece la operación.
- **Compuerta MCP alineada con `REG-MCP-001`:** nombres `norma_*` estables, 11 herramientas y perfiles `full`/`--no-approve`/`--read-only` sin cambiar el perfil por defecto; esquemas estrictos y descripciones localizadas; `norma_get_rule` usa `rule_id`; `norma_approve_proposal` y `norma_reject_proposal` exigen `confirm: true` literal y el `review_token` devuelto por `norma_review_proposal` ligado a la propuesta y a la versión/hash actuales de la regla, y responden `revision_requerida` si falta o caduca; errores accionables en `es`/`en-US`. El renombrado de herramientas es incompatible para clientes MCP que usaban los nombres anteriores y exige actualizar su configuración.
- **Sin cambios de perfil, IDs ni ledger:** se mantiene el perfil MCP completo por defecto, los formatos e IDs (`P-XXXX`, `seq` consecutivo), el ledger y `schema_version`; solo se añaden campos opcionales de base a las propuestas `update`/`deprecate`. El ledger apto para ramas (p. ej. un archivo por decisión) y los IDs no secuenciales se difieren a v0.2 con ADR. Entre ramas rige la política single-writer por workspace: el lock serializa decisiones dentro de un mismo workspace, no entre ramas; ante conflicto se aborta el merge, se conserva la rama integrada y se rehace la decisión de la otra rama como propuesta nueva sobre la rama actualizada.
- **Alcance documental y versionado (en la fecha de la decisión):** se documentan posicionamiento y límites (Norma como capa de gobernanza/contexto sobre Git; no autentica identidad, no ejecuta ni verifica código, sin RBAC/SSO ni búsqueda semántica; `check` valida la memoria; `tags` como puente de sinónimos; alcance de F12 con escenarios B1–B3), se registra el estado real en el documento 12, se añade este ADR y se prepara `v0.1.1` en local con Changesets y notas bilingües. En esa tarea no se hizo push, tag, release ni publicación; la publicación posterior de `v0.1.1` se registra en la actualización de estado.
- **Límites que no se declaran resueltos:** `REG-MCP-001` queda alineada en contrato, pero sus límites de validación siguen vigentes. Estado actual (2027-01-02): la matriz v0.2 está cerrada (8/8 bloques de modelos y 3 deterministas) y M5 sigue **NO-GO** para v0.1 y v0.2 por fallos duros de modelos (Muse en seguridad en v0.1; en v0.2 ambos modelos en lenguaje, con `semantic_fidelity=0` en DeepSeek y Muse). En v0.2 Muse pasa agents, mcp-tools y fluency y falla el gate duro de lenguaje (`LANG-EN-D-CREATE`); DeepSeek pasa agents y mcp-tools y falla el gate duro de lenguaje y un objetivo de calidad de fluency. M3 de `v0.1.1`, F11 y el cierre de F12 siguen pendientes. `v0.1.1` se publicó como release de mantenimiento con límites documentados, sin convertirse en GO. Detalle en [docs/validacion-v0.1.md](validacion-v0.1.md).

**Actualización de estado (2027-01-02):** las decisiones de este ADR están implementadas en `v0.1.1`, última release publicada (mantenimiento; Linux x64 con Sigstore keyless y `SHA256SUMS`; Windows x64 `unsigned`, sin firma). El dueño autorizó publicarla pese a que M5 sigue **NO-GO**; la decisión no cierra F12 ni F11 ni valida el producto. Matriz v0.2 cerrada, fallos duros y límites: [docs/validacion-v0.1.md](validacion-v0.1.md).

**Consecuencias:**

- Las decisiones concurrentes dentro de un workspace se serializan y una caída a mitad se recupera sin duplicar entradas; las propuestas `update`/`deprecate` antiguas sin campos base se rechazan con `propuesta_desactualizada` y deben recrearse sobre la versión vigente.
- Un conflicto entre ramas se resuelve rehaciendo una decisión como propuesta nueva sobre la rama actualizada, no editando el ledger a mano; el ledger apto para ramas queda para v0.2.
- Los clientes MCP deben actualizar nombres de herramientas a `norma_*`, usar `rule_id` en `norma_get_rule` y obtener el `review_token` con `norma_review_proposal` antes de aprobar o rechazar; los errores nuevos son códigos estables en ambos idiomas.
- `check` puede escribir al recuperar un diario pendiente (roll-forward) antes de validar; sin diario pendiente es de solo lectura. `.decision.lock` y `.decision-pending.json` no deben versionarse.
- La aprobación sigue siendo una salvaguarda de protocolo no criptográfica, `check` no valida el código de la aplicación y la búsqueda sigue siendo léxica con `tags` como alias declarados.

**Referencias:** [02 — Arquitectura](02-arquitectura-de-sistema.md) §9, [03 — Modelo de datos y formatos](03-modelo-de-datos-y-formatos.md) §4.5 y §8, [04 — Contratos de CLI y MCP](04-contratos-cli-y-mcp.md), [05 — Gobernanza y seguridad](05-gobernanza-y-seguridad.md) §9, [08 — Validación](08-roadmap-y-validacion.md) §2.4, [12 — RoadMap](12-roadmap-implementacion.md), [13 — Benchmarks](13-benchmarks-y-evaluaciones.md) §5.2, `REG-MCP-001`, ADR-008, ADR-021, ADR-022, ADR-023.

---

## Resumen de estado

| ADR | Decisión | Estado |
|---|---|---|
| 001 | TypeScript + Node SEA | Aceptada (usuario) |
| 002 | Repositorio público Apache-2.0 | Aceptada (usuario) |
| 003 | Local-first y gratuito en MVP | Aceptada (usuario) |
| 004 | macOS fuera de alcance | Aceptada (usuario) |
| 005 | Markdown + Git como canon, sin BD | Propuesta base |
| 006 | Propuestas separadas + aprobación humana explícita (CLI o MCP) | Aceptada (usuario, revisada 2027-01-01) |
| 007 | Ledger JSONL con hash encadenado | Propuesta base |
| 008 | Búsqueda léxica en memoria | Propuesta base |
| 009 | Firma: Sigstore Linux + SignPath Foundation Windows | Parcialmente aceptada / recomendación |
| 010 | Linux/WSL primero; `.exe` después en CI | Pendiente de confirmación |
| 011 | Nombre de trabajo Norma / `norma-mem` / CLI `norma` | Provisional |
| 012 | Protocolo en `AGENTS.md` (Regla 0) | Propuesta base |
| 013 | Stack técnico de referencia | Propuesta base (versiones validadas en F1) |
| 014 | MCP-first: gestión completa desde el LLM + fluidez del puente | Aceptada como requisito (usuario); diseño concreto propuesto |
| 015 | Workspace como unidad de memoria (proyecto único y multi-repo) | Aceptada como requisito (usuario); diseño concreto propuesto |
| 016 | Relaciones tipadas en frontmatter (`relations`) para agrupación y grafo futuro | Propuesta base |
| 017 | Patrones de diseño de código (núcleo funcional puro, adaptadores delgados, Result, repositorio de archivos, Deps inyectables) | Propuesta base |
| 018 | Multi-idioma `es` y `en-US` desde v0.1 (catálogos tipados, locale configurable, contrato estable) | Aceptada como requisito (usuario); diseño propuesto |
| 019 | RoadMap (documento 12) como plan oficial de ejecución; el 08 queda como criterios de validación | Aceptada (usuario) |
| 020 | Tooling de calidad (oxlint/no-comments, oxfmt, commitlint/husky), zod, alias `#core/*`/`#i18n/*`, claves i18n y código en inglés | Aceptada (usuario, 2027-01-01) |
| 021 | Sistema oficial de benchmarks y evaluaciones (documento 13, evidencia reproducible, seis bloques, gates duros, F12 ampliada a 6 días) | Aceptada (usuario, 2027-01-01); umbrales operativos iniciales revisables en M5; enmendada parcialmente por ADR-022 |
| 022 | Ejecución de benchmarks con DeepSeek Harness (DSH) + MCP de Norma y usuario simulado en fluidez | Aceptada (dueño, 2027-01-01) |
| 023 | Versionado y changelog con Changesets (paquete privado, etiqueta local `vX.Y.Z`, notas bilingües por `release.yml`) | Aceptada (dueño, 2027-01-01) |
| 024 | Integridad de decisiones y contrato MCP en v0.1.1 (`base_version`/`base_sha256`, lock + diario roll-forward, lecturas fail-closed, compuerta `review_token`, nombres `norma_*`) | Aceptada (dueño, 2027-01-01: «procedan»); implementada y publicada en v0.1.1 (mantenimiento, 2027-01-02); M5 NO-GO |
