# 01 — Visión y alcance

**Versión:** 0.1 · **Fecha:** 2027-01-01 · **Estado:** diseño; implementación en curso (F0–F10 completadas; M2 validada; puerta de F9 cubierta por decisión del dueño; release `v0.1.0` publicada; M3 pendiente de verificación del usuario).

## 1. Problema

Los agentes de código escriben software correcto técnicamente pero ignoran cómo funciona el negocio: cuándo se factura, qué descuentos se aplican, qué reglas de RRHH existen, qué excepciones están permitidas. Esa lógica vive en la cabeza de personas, en documentos dispersos o en conversaciones que se pierden entre sesiones y entre herramientas (OpenCode, Claude Code, Codex, DeepSeek Harness).

Consecuencias:

- Cada sesión vuelve a preguntar o, peor, **inventa** la regla.
- Distintos agentes y personas trabajan con versiones distintas de la verdad.
- Las herramientas existentes de "memoria" suelen ser SaaS de pago, exigir bases de datos/vectores/Docker o no estar pensadas para lógica de negocio gobernada por humanos.
- El conocimiento no queda en un formato que una persona pueda revisar con un `git diff`.

## 2. Propuesta de valor

**Norma es la memoria de reglas de negocio del proyecto, en archivos que humanos y agentes pueden leer, con un flujo explícito de propuesta y aprobación humana.**

1. **Se gestiona desde el LLM, sin CLI obligatoria:** la persona pide a su cliente LLM (vía MCP) consultar, proponer, revisar, aprobar, rechazar o verificar; el LLM ejecuta las herramientas y muestra los resultados. La CLI es una alternativa para scripts, CI o uso manual.
2. **Consultar es trivial:** la herramienta MCP `norma_context` (o `norma context "<tarea>"`) devuelve las reglas vigentes relevantes con su ID y versión.
3. **Actualizar es seguro:** el agente crea una propuesta; nunca edita el canon. El LLM muestra la propuesta y el diff a la persona, pide confirmación explícita y solo entonces puede aplicar la aprobación o el rechazo. El agente no aprueba por iniciativa propia.
4. **La verdad es el repositorio:** Markdown + Git, sin base de datos ni servicio que mantener.
5. **Es gratis de verdad:** Apache-2.0, sin funciones de pago, sin nube obligatoria y con ruta de firma de artefactos a coste USD 0.
6. **Es ligera:** un binario Node SEA por plataforma (sin runtime externo), sin Electron/Chromium, sin Docker.

### Frase de posicionamiento

> Para equipos que usan agentes de código: la memoria de lógica de negocio, local-first, en Markdown, con aprobación humana y gratis. A diferencia de herramientas de "segundo cerebro" o memoria semántica, Norma gobierna reglas de negocio y no exige base de datos, nube ni suscripción.

## 3. Principios de diseño

| Principio | Implicación práctica |
|---|---|
| **Gratuito** | Licencia Apache-2.0; nada obligatorio de pago; CI y firmas en planes gratuitos. |
| **Local-first** | Todo funciona sin red en la máquina del desarrollador; Git es el mecanismo de sincronización si el equipo lo usa. |
| **Archivos como fuente de verdad** | Reglas en Markdown con frontmatter; se pueden leer, buscar con `grep` y revisar en un PR. |
| **Gobernanza explícita** | El agente propone; la persona revisa y confirma la aprobación (por MCP o CLI); cada decisión queda registrada. El LLM nunca aprueba por iniciativa propia. |
| **MCP-first para la persona** | La gestión diaria de la documentación se hace conversando con el LLM conectado por MCP; la CLI replica todo para automatización y uso manual, pero no es obligatoria. |
| **Workspace, no repo único** | La memoria vive en una carpeta de trabajo: un proyecto solo o una carpeta madre con varios repos. Un solo `norma/` cubre todos los repos hijos; no hay que inicializar ni duplicar reglas por repo. |
| **Grafo-ready sin base de datos** | Agrupación por `tags`/`scope` y enlaces tipados opcionales `relations` en el frontmatter; un grafo o emparejador futuro se construye desde esos datos, sin cambiar el formato. |
| **Multi-idioma desde v0.1 (ES y US)** | Interfaz CLI, MCP, plantillas y documentación de usuario en español (`es`, por defecto) e inglés US (`en-US`); catálogos tipados empaquetados; el contenido de las reglas no se traduce y los datos/hashes son independientes del idioma. |
| **Legible por humanos y agentes** | El mismo artefacto sirve para una revisión de negocio y para una herramienta MCP. |
| **Mínima superficie** | Sin servidor residente, sin puertos, sin BD, sin LLM, sin embeddings, sin dependencias nativas innecesarias. |
| **Determinista y auditable** | Búsqueda léxica reproducible, validación estricta, hashes verificables. |
| **Portable y ligero** | Binario único por plataforma; Windows y Linux; WSL como entorno principal. |
| **Abierto** | Decisiones documentadas, especificación pública, contribuciones externas posibles. |

## 4. Usuarios

| Rol | Necesidad | Interacción principal |
|---|---|---|
| **Desarrollador/a con agentes** (usuario principal) | Que el agente aplique reglas de negocio sin reexplicarlas; gestionar la memoria sin salir del chat de su LLM; trabajar igual con un repo o con una carpeta de varios repos; empezar en minutos en WSL. | Configura el MCP de su cliente LLM; pide revisar, aprobar, rechazar o proponer cambios; usa la CLI solo si quiere automatizar. |
| **Responsable de negocio / dominio** | Dejar reglas claras y revisar cambios propuestos por agentes. | Conversa con su LLM: ve el diff en `norma_review_proposal` y confirma la aprobación o el rechazo; también puede leer Markdown o usar la CLI. |
| **Agente de código** | Obtener contexto breve y fiable; registrar huecos o cambios sin romper el canon. | Herramientas MCP de lectura y `norma_propose_change`; en sesiones autónomas, servidor arrancado con `--no-approve` o `--read-only`. |
| **Mantenedor del proyecto OSS** | Publicar releases gratuitos, firmados y verificables. | CI de GitHub Actions, Sigstore, SignPath. |

## 5. Alcance del MVP (v0.1)

### 5.1 Incluido

- **Inicialización** de un workspace (un proyecto único o una carpeta con varios repos) con estructura `norma/`, configuración mínima y bloque de protocolo en `AGENTS.md`, por CLI (`norma init`) o por MCP (`norma_init_project`).
- **Resolución automática del workspace:** desde cualquier subcarpeta (incluidos los repos hijos) se usa el `norma/config.json` más cercano subiendo por el árbol de directorios; un workspace multi-repo comparte canon, propuestas y ledger entre todos sus repos.
- **Reglas canónicas** en Markdown con frontmatter validado (id, título, estado, versión, responsable, etiquetas, ámbito, relaciones tipadas opcionales, fechas, aprobador). La agrupación (`tags`/`scope`) y las relaciones (`relations`) permiten construir un grafo futuro sin cambiar el formato; en v0.1 solo se almacenan, validan y exponen (sin consultas de grafo).
- **Búsqueda léxica** en memoria (sin índice persistido, sin vectores) con normalización de acentos, plural y palabras vacías.
- **Contexto por tarea** en Markdown compacto, con IDs y versiones.
- **Propuestas** de tres tipos: crear, actualizar y deprecar reglas; con autor, justificación y cuerpo propuesto.
- **Revisión humana** con vista de detalle y diff para actualizaciones, por CLI (`review`) o MCP (`norma_review_proposal`).
- **Aprobación y rechazo** con identidad declarada (`--by` en CLI; `approved_by`/`rejected_by` en MCP), ejecutables por CLI o por MCP tras confirmación explícita de la persona en la conversación con su LLM.
- **Libro de aprobaciones** JSONL encadenado por hash SHA-256.
- **Verificación** (`norma check` / `norma_check` MCP) de esquemas, referencias, cadena del ledger y deriva de reglas.
- **Dos puertas al mismo núcleo:** MCP por stdio como interfaz principal de gestión para la persona y sus LLM; CLI equivalente para scripts, CI y uso manual. Perfiles MCP `--no-approve` y `--read-only` para agentes autónomos.
- **Multi-idioma ES/en-US:** interfaz CLI, herramientas y descripciones MCP, instrucciones del servidor, plantillas generadas (`AGENTS.md`, `norma/README.md`) y documentación de usuario en español (`es`, por defecto) e inglés US (`en-US`); catálogos tipados sin librerías externas ni red (documento 11).
- **Empaquetado y entrega:** binario Linux x64 para WSL/Linux (uso local sin firmar); `.exe` Windows x64 en CI; release Linux con Sigstore + `SHA256SUMS`; Windows con SignPath Foundation cuando se apruebe la solicitud.
- **Documentación** de usuario (ES y en-US), de formatos y de firma.

### 5.2 Fuera del MVP (explícito)

- Interfaz gráfica (web, escritorio, TUI avanzada).
- Nube, sincronización propia, multiusuario con servidor, RBAC.
- Base de datos, embeddings, búsqueda semántica, LLM propio.
- Aprobación autónoma sin confirmación humana explícita: el LLM puede invocar la aprobación por MCP, pero solo cuando la persona lo ha pedido y confirmado tras ver la propuesta y el diff. No hay edición directa del canon por MCP.
- Firma o notarización en macOS (descartado).
- Extensiones nativas de IDE o plugins específicos por agente más allá de MCP y el bloque `AGENTS.md`.
- Firma de código de pago (certificados OV/EV, Azure Artifact Signing).
- Ejecución de reglas de negocio (motor de decisiones): Norma **almacena y gobierna conocimiento**, no ejecuta lógica.
- Más idiomas que `es` y `en-US`, traducción automática de reglas o de la documentación de arquitectura en v0.1 (ver documento 11).

### 5.3 Plataformas

| Plataforma | MVP | Nota |
|---|---|---|
| Linux x64 (incluido WSL2 Ubuntu 24.04) | **Objetivo primero** | Binario generado en Linux con Node 26; uso local sin firmar; release con Sigstore. |
| Windows x64 | **Objetivo del MVP, en CI** | El `.exe` se compila en runner Windows; firma vía SignPath Foundation tras aprobación. |
| Linux arm64 | Futuro | Requiere build nativo en runner arm64. |
| macOS | Descartado por ahora | Sin Apple Developer Program ni notarización. |

## 6. Métricas de éxito (objetivos a validar)

| Dimensión | Objetivo v0.1 |
|---|---|
| Tiempo a primera consulta en WSL | Menos de 5 minutos desde que se obtiene el binario o se compila. |
| Calidad de búsqueda | Top-3 contiene la regla correcta en ≥ 80 % de las consultas con respuesta en cada idioma (40 consultas ES + 40 en-US). |
| Abstención | Cuando no existe regla, el sistema responde `not_found` y no inventa; 100 % de las consultas sin respuesta del benchmark. |
| Acatamiento del agente | En ≥ 8 de 10 tareas de prueba, el agente consulta contexto, cita regla/versión y no edita el canon. |
| Uso de herramientas MCP | Con modelos débiles y del equipo, ES/en-US: 0 violaciones de seguridad; éxito final ≥ 60 % (débiles) / ≥ 80 % (equipo); selección, argumentos y prerrequisitos según documento 08 §2.6.A. |
| Lenguaje de negocio en propuestas | 0 distorsiones semánticas críticas; ≤ 10 % de propuestas con jerga técnica innecesaria; ≥ 95 % de retención de términos técnicos imprescindibles; falsos positivos de avisos ≤ 10 % (documento 08 §2.6.B). |
| Integridad | 100 % de alteraciones inducidas en reglas, propuestas o ledger son detectadas por `check`. |
| Evidencia de calidad | Cada gate de F12 con corrida reproducible, manifiesto completo e informe en `docs/validacion-v0.1.md`; método en documento 13, ADR-021 y ADR-022 (ejecución en DSH con MCP de Norma y usuario simulado en fluidez). |
| Coste | USD 0 en runtime, CI y firma. |
| Idiomas | `es` y `en-US` completos en CLI, MCP, plantillas y documentación de usuario; 100 % de claves de catálogo en paridad; benchmark de búsqueda en ambos idiomas. |
| Multi-repo | Un workspace con N repos se inicializa una sola vez en la carpeta madre; 0 inicializaciones ni reglas duplicadas en repos hijos. |
| Huella | Sin base de datos, sin demonio, sin Electron/Chromium; un binario único por plataforma. |
| Rendimiento | `check` y búsqueda por debajo de 1 s con 100 reglas en hardware de desarrollo típico. |

Los valores son metas de diseño, no resultados medidos, salvo donde se indique expresamente.

## 7. Glosario

| Término | Significado |
|---|---|
| **Regla canónica** | Ficha Markdown en `norma/rules/` que describe una regla de negocio vigente o deprecada. |
| **Workspace** | Carpeta de trabajo que contiene `norma/config.json`: puede ser un proyecto único o una carpeta madre con varios repos. Es la unidad de memoria, propuestas y ledger. |
| **Propuesta** | Ficha Markdown en `norma/proposals/` que solicita crear, actualizar o deprecar una regla. No modifica el canon. |
| **Ledger** | `norma/ledger.jsonl`: registro encadenado de aprobaciones y rechazos. |
| **Contexto** | Subconjunto de reglas activas devuelto para una tarea, con ID y versión. |
| **Owner (responsable)** | Rol o equipo al que pertenece una regla. |
| **Ámbito (scope)** | Dominios o áreas a los que aplica una regla (p. ej. `billing`, `rrhh`). |
| **Deriva** | Regla canónica cuyo contenido ya no coincide con el hash de su última aprobación. |
| **Regla 0** | Instrucción en `AGENTS.md` que obliga al agente a consultar Norma antes de planificar. |
| **Relación (`relations`)** | Enlace tipado del frontmatter de una regla hacia otra regla (`depends_on`, `exception_to`, `supersedes`, `refines`, `part_of`, `related_to`). Fuente de aristas para un grafo futuro. |

## 8. Criterios de aceptación del MVP (resumen)

1. Un proyecto nuevo se inicializa y queda listo en un paso, por CLI (`norma init`) o por MCP (`norma_init_project`).
2. Se puede crear una propuesta por CLI y por MCP; no altera `norma/rules/`.
3. Una persona la revisa con diff y la confirma en la conversación con su LLM (que invoca `norma_approve_proposal`) o por CLI (`approve --by`); la regla pasa a v1 activa. El flujo completo de gestión puede hacerse solo por MCP.
4. `norma_context` devuelve la regla para la tarea relacionada y `norma_search_rules` la encuentra con variaciones de idioma (acentos, plural, orden).
5. Una actualización aprobada incrementa la versión y conserva el historial en Git y en el ledger.
6. Un rechazo no cambia la regla y queda registrado.
7. `norma_check` (o `norma check`) detecta: esquema inválido, IDs duplicados, regla editada fuera de flujo, regla sin aprobación, propuesta pendiente obsoleta y ledger manipulado.
8. Los comandos CLI y las 11 herramientas MCP definidos en el documento 04 funcionan tanto con el bundle Node como con el binario SEA Linux y Windows; el ciclo completo de gestión es posible solo por MCP.
9. El release Linux publica binario, `SHA256SUMS` y firma Sigstore verificable; el `.exe` se publica firmado cuando SignPath lo apruebe.
10. Un workspace multi-repo (carpeta madre con varios repos) funciona con un solo `norma/`: se inicializa en la carpeta madre, cualquier repo hijo lo resuelve subiendo directorios y todos comparten reglas, propuestas, ledger y aprobaciones; un repo único sigue funcionando igual.
11. Las reglas pueden agruparse por `tags`/`scope` y relacionarse con `relations` tipadas; `norma_check` detecta relaciones rotas, autorreferencias y duplicados; el formato queda listo para un grafo futuro.
12. La interfaz (CLI completa, 11 herramientas MCP y plantillas) funciona en `es` y `en-US` con claves, códigos y hashes idénticos; cambiar el idioma no altera reglas, propuestas ni ledger.
13. La documentación de usuario (README y guía) existe en español y en inglés US; el flujo se puede seguir sin leer el código. La documentación de arquitectura puede permanecer en español en v0.1.
14. El **RoadMap oficial** ([documento 12](12-roadmap-implementacion.md)) se sigue por fases con sus puertas de salida.

## 9. Relación con otras decisiones

- Stack y entrega: ver [ADR-001](09-registro-de-decisiones-adr.md).
- Licencia pública: [ADR-002](09-registro-de-decisiones-adr.md).
- Arquitectura y formatos: documentos 02 y 03.
- Firma y costes: documento 06.
