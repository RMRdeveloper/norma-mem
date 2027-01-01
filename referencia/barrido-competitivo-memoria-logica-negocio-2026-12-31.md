# Barrido competitivo: memoria MCP de lógica de negocio para agentes de código

**Pregunta:** ¿Existe ya un proyecto o producto igual a la idea del usuario (enciclopedia de lógica de negocio curada por humanos, en Markdown, con protocolo de consulta antes de planificar y de actualización, vía MCP/archivos, universal, gratis y ligera)? Respondida el **2026-12-31** (hora local).

**Respuesta corta:** No encontramos un proyecto que reúna *todas* las condiciones a la vez, pero la categoría ya existe y está poblada en 2026. El equivalente conceptual más completo es **TwinMind** (TwinForge/Webjump): reglas de negocio, decisiones, pantallas, flujos y glosario en Markdown versionado en git, leído y modificado por propuestas vía MCP, con aprobación humana por dominio; pero es un producto nuevo de empresa, pesado (Laravel, Postgres, Redis, Kubernetes), sin precio ni licencia abierta publicados. El equivalente gratuito más cercano en mecanismo es **lat.md** (Vercel Labs, MIT): grafo de conocimiento del codebase en Markdown, MCP y CLI, con instrucciones generadas para consultar antes de trabajar y actualizar antes de commit; pero es documentación de todo el código mantenida por agentes, no una enciclopedia solo de negocio curada por humanos. **Confianza: media** (la ausencia de una coincidencia exacta es Inferencia sobre el corpus revisado; algunos datos de precio/licencia no son públicos y no probamos los productos en ejecución).

## 1. Los cinco competidores más cercanos y el hueco

1. **TwinMind (TwinForge, parte de AI/R · Webjump)** — Base de conocimiento de producto para agentes: reglas de negocio, decisiones, pantallas, flujos y glosario; un Markdown por ítem en git; todo se lee y se propone por MCP; nada entra a `main` sin validadores deterministas y aprobación humana por dominio. "Lo que no está en TwinMind es una pregunta, no una suposición" [S5][S6][S8]. **Qué deja abierto:** es gratis, abierto y ligero. Es un producto empresarial nuevo (docs al 2026-12-01, "arquitectura aún en movimiento"), con Postgres, Redis y Kubernetes; la documentación abierta no publica precio ni licencia open source [S5][S7].
2. **lat.md (Vercel Labs)** — Grafo de conocimiento del codebase (arquitectura, decisiones, lógica de negocio, tests) en Markdown enlazado dentro de `lat.md/`, con CLI y MCP; `lat init` instala hooks, MCP y un `AGENTS.md` que ordena consultar antes de trabajar y actualizar antes de commit; `lat check` valida enlaces y referencias [S1][S2][S4]. **Qué deja abierto:** foco exclusivo en negocio, curaduría/aprobación humana y soberanía del formato. Es un grafo de *todo* el código que mantienen los agentes, sin flujo de aprobación; runtime Node + índice de embeddings local [S1].
3. **MarkdownLM** — Gobernanza de reglas de ingeniería (incluida la categoría `business_logic`: invariantes, precios, permisos) en Markdown; MCP para consultar antes de escribir código, validar código y registrar huecos; CLI Lun las aplica en git, CI y PR [S9][S11]. **Qué deja abierto:** gratis, local y abierto. Es SaaS propietario con API key; el repo MCP es "solo el puente", con copyright "All Rights Reserved"; 17 estrellas y sin actividad desde el 2026-02-23; sin precio público en la home [S9][S10][S11].
4. **GitMir Vibe (GitMir)** — MCP comercial que da al agente la lógica del producto (reglas, rutas de cliente, features, dependencias, commit de referencia) para que pregunte al producto antes de editar código; el modelo se extrae del repositorio [S12]. **Qué deja abierto:** canon curado por humanos en archivos locales, gratis y offline. Vive en la nube de GitMir; plan gratuito de 10.000 créditos y luego US$29 por desarrollador activo/mes (Vibe suelto, US$9/persona/mes) [S13].
5. **Lore (lore-oss)** — Catálogo vivo de reglas de negocio: agentes extraen y proponen reglas, humanos aprueban o rechazan (con comentario obligatorio) en una UI, y el rechazo vuelve al agente; todo por MCP [S14]. **Qué deja abierto:** simplicidad, Markdown y tracción. Usa PostgreSQL + pgvector, Docker y React/Vite; 0 estrellas, v0.1.0 del 2026-06-23 y sin actividad posterior [S14].

**El hueco (Inferencia a partir de los hechos verificados):** el espacio está validado, pero nadie ofrece *a la vez* (a) foco exclusivo en lógica de negocio, (b) Markdown plano en el repo como fuente de verdad, (c) curaduría humana con propiedad y aprobación, (d) protocolo explícito de consulta antes de planificar con cita de regla/versión y "si no está, pregunta", (e) actualización gobernada (propuesta → aprobación → versión) y (f) gratis, open source, multi-cliente y sin infraestructura (sin base de datos, vectores ni LLM obligatorios). TwinMind cubre a–c y e, pero no f; lat.md cubre b, d y f, pero no a ni c; MarkdownLM y GitMir cubren a y d, pero no b (local) ni f; Lore cubre a, c, e y f, pero no b ni ligereza. El posicionamiento defendible no es "otra memoria MCP" sino **gobernanza local-first de reglas de negocio para agentes de código**: el archivo Markdown es el contrato, el MCP/CLI es la puerta, y el protocolo de consulta y aprobación es el producto.

### Matriz de encaje (evaluación propia, Inferencia; 0 = no, 1 = parcial, 2 = sí)

Criterios: **Foco negocio** (lógica de negocio como núcleo, no memoria general); **Markdown** (texto plano como fuente de verdad); **Curaduría** (aprobación humana explícita; 1 = editable o revisable sin aprobación obligatoria); **Consulta previa** (protocolo/instrucción de consultar antes de trabajar; 2 = instrucción generada + hook o validación); **Update gobernado** (propuesta → aprobación humana → versión; 2 = flujo completo); **Gratis/OSS** (2 = OSS gratis autoalojable); **Ligero/local** (2 = archivos + proceso simple; 0 = infraestructura pesada o nube).

| Herramienta | Foco negocio | Markdown | Curaduría | Consulta previa | Update gobernado | Gratis/OSS | Ligero/local | Total |
| --- | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: |
| **lat.md** | 1 | 2 | 1 | 2 | 1 | 2 | 1 | **10** |
| **TwinMind** | 2 | 2 | 2 | 1 | 2 | 0 | 0 | **9** |
| **Lore** | 2 | 0 | 2 | 1 | 2 | 2 | 0 | **9** |
| Basic Memory | 1 | 2 | 1 | 0 | 1 | 2 | 1 | 8 |
| Piia Engram | 0 | 1 | 1 | 1 | 1 | 2 | 2 | 8 |
| Serena | 0 | 2 | 1 | 1 | 1 | 2 | 0 | 7 |
| Memorix | 1 | 0 | 1 | 1 | 1 | 2 | 1 | 7 |
| MarkdownLM | 1 | 1 | 1 | 2 | 1 | 0 | 0 | 6 |
| Engram | 0 | 0 | 1 | 1 | 0 | 2 | 2 | 6 |
| GitMir Vibe | 2 | 0 | 0 | 2 | 0 | 1 | 0 | 5 |
| MCP Reference Memory | 0 | 0 | 0 | 0 | 0 | 2 | 2 | 4 |
| mcp-memory-service | 0 | 0 | 1 | 0 | 0 | 2 | 1 | 4 |

*La suma solo ordena la conversación; no es una nota de calidad. Cambiar un criterio (p. ej. exigir "solo negocio" o "sin nube") cambia el orden.*

## 2. Memoria MCP y conocimiento para agentes: 12 proyectos priorizados

*Todas las celdas de las tablas 2.1 y 2.2 son afirmaciones **Verificadas** contra las fuentes citadas (páginas abiertas el 2026-12-31), salvo la columna "Diferencia", que es análisis propio (**Inferencia**). Precios: los publicados en la página oficial en esa fecha; "sin precio público" significa que no aparece en las páginas abiertas, no que el producto sea gratuito.*

### 2.1 Qué es, almacenamiento y clientes

| # | Herramienta | Qué es (1 línea) | Almacenamiento | Agentes / clientes |
| :-: | --- | --- | --- | --- |
| 1 | **TwinMind** (TwinForge) | Base de conocimiento de producto (reglas de negocio, decisiones, pantallas, flujos, glosario) que agentes leen y para la que proponen cambios por MCP; solo aprueban humanos [S5][S6][S8] | Markdown versionado en git, un archivo por ítem, repo por proyecto; tareas, preguntas, propuestas e índice en Postgres + Redis; servidor Laravel [S5][S7] | MCP en `POST /mcp`; Claude web/desktop con OAuth 2.1; Claude Code (CLI o plugin); agentes con token Bearer; 67 herramientas MCP de contenido + 26 de administración [S5][S6] |
| 2 | **lat.md** (Vercel Labs) | Grafo de conocimiento del codebase en Markdown enlazado, con CLI y MCP [S1] | `lat.md/` con wiki links, enlaces a símbolos de código y comentarios `// @lat:`; índice de embeddings local (MiniLM WASM) para búsqueda [S1] | Claude Code, Codex, Cursor, OpenCode (hooks, MCP, reglas); cualquier agente que lea `AGENTS.md`; CLI y `lat mcp` [S1][S2][S4] |
| 3 | **MarkdownLM** | Gobernanza de reglas de ingeniería (incluida `business_logic`) en Markdown; MCP para consultar antes de codificar y validar; CLI Lun las aplica en git/CI/PR [S9][S11] | Nube de MarkdownLM; el repo público es solo el cliente MCP ("not the brain"); API key [S9] | Claude Code, Claude Desktop, Cursor, Windsurf, Cline, VS Code; MCP stdio vía npm [S9] |
| 4 | **GitMir Vibe** | MCP comercial con la lógica del producto (reglas, rutas de cliente, features, dependencias, commit) para preguntar antes de editar código [S12] | Nube propietaria de GitMir (modelo del producto extraído del código); sin archivos locales [S12][S13] | Claude Code, Codex, Cursor, VS Code y cualquier cliente MCP en `https://vibe.gitmir.com/mcp` [S12] |
| 5 | **Lore** (lore-oss) | Catálogo de reglas de negocio extraídas por agentes y aprobadas o rechazadas por humanos [S14] | PostgreSQL + pgvector (embeddings multilingües locales + full-text); UI React/Vite [S14] | Cualquier cliente MCP por HTTP (`/mcp`), p. ej. Claude Code o Cursor [S14] |
| 6 | **Basic Memory** | Memoria local-first y base de conocimiento: grafo en Markdown que humanos y AI leen y escriben; MCP [S15][S17] | Archivos Markdown (frontmatter, observaciones, relaciones/wikilinks); búsqueda semántica; nube sobre Neon Postgres + Tigris S3 [S15][S17] | Claude Desktop/Code, Codex, Cursor, VS Code, Antigravity, ChatGPT, Obsidian y cualquier MCP (stdio/https) [S15] |
| 7 | **Serena** | Toolkit MCP de coding con recuperación/edición semántica (LSP) y sistema de memorias Markdown [S19] | Markdown en `.serena/memories/` (proyecto) y `~/.serena/memories/global/`; sin bases de datos ni vectores por diseño [S20] | Claude Code, Codex, OpenCode, Gemini CLI, VS Code, Cursor, JetBrains, Claude Desktop y más [S19] |
| 8 | **Engram** (Gentleman-Programming) | Memoria persistente para agentes de código: un binario Go con SQLite + FTS5, MCP, HTTP, CLI y TUI [S21] | SQLite + FTS5 en `~/.engram/engram.db`; Git Sync y nube opcional autoalojada [S21][S22] | 14 agentes con setup propio (Claude Code, OpenCode, Codex, Gemini CLI, Cursor, Windsurf, Copilot, Kiro, etc.) y cualquier MCP [S21] |
| 9 | **Memorix** (AVIDS2) | Memoria local-first para agentes: decisiones, contexto de código y lecciones compartidas por MCP [S23] | SQLite local por proyecto; historial de topics; export Markdown; modelos opcionales [S23][S71] | 21 herramientas de coding (Claude Code, Codex, OpenCode, DeepSeek Harness, Cursor, Copilot, Gemini, Windsurf, etc.) y MCP genérico [S23] |
| 10 | **Piia Engram** | Capa local-first de identidad laboral para agentes: preferencias, estándares, lecciones, decisiones y contexto de proyecto [S24] | JSON/Markdown bajo `~/.engram/`; sin nube ni cuenta [S24] | Claude Code, Codex, Cursor, Windsurf, Claude Desktop y otros MCP [S24] |
| 11 | **MCP Reference Memory** (`@modelcontextprotocol/server-memory`) | Servidor de referencia oficial de MCP: memoria como grafo de entidades, relaciones y observaciones [S25] | Un archivo JSONL (`memory.jsonl`) con escrituras atómicas y bloqueo entre procesos [S25] | Cualquier cliente MCP (el README ejemplifica Claude Desktop) [S25] |
| 12 | **mcp-memory-service** | Backend de memoria autoalojado para agentes: REST, MCP, OAuth, CLI y dashboard, con grafo causal y consolidación [S28] | SQLite-vec por defecto (memorias + embeddings ONNX locales); opciones Cloudflare, híbrido o Milvus [S28][S29] | Claude Code, Codex CLI, Gemini CLI, OpenCode, Claude Desktop, VS Code, Cursor, LangGraph, CrewAI, AutoGen y cualquier cliente HTTP [S28] |

### 2.2 Licencia, precio, madurez y diferencia con la idea

| # | Herramienta | OSS y licencia | Precio (2026-12-31) | Madurez (estrellas GitHub · último release) | Diferencia con la idea (Inferencia) |
| :-: | --- | --- | --- | --- | --- |
| 1 | **TwinMind** | No se declara open source en la documentación; repo mencionado `twinforge-secondbrain`; producto de Webjump (AI/R) [S5] | No publicado en la documentación leída; consultar al proveedor [S5][S8] | Producto nuevo: docs describen el estado al 2026-12-01 y "arquitectura aún en movimiento"; sin estrellas ni release público [S5] | Mismo concepto y gobernanza (Markdown+git, MCP, propuesta → validadores → aprobación humana por dominio), pero no es gratis, OSS ni ligero: Laravel, Postgres, Redis, Kubernetes [S5][S7][S8] |
| 2 | **lat.md** | MIT [S1][S3] | Gratis [S1] | 2.126 estrellas; v0.13.14 (2026-12-02); creado 2026-03-09 [S1][S3] | El más cercano en mecanismo: `AGENTS.md` generado ordena consultar antes de trabajar y actualizar antes de commit; hook pre-commit + `lat check`; MCP con 8 herramientas de lectura [S2][S4]. Pero es KB de todo el código mantenida por agentes, sin aprobación humana ni foco exclusivo en negocio |
| 3 | **MarkdownLM** | Servidor propietario; repo MCP "All Rights Reserved"; el repo `governance` de la org es MIT (reglas, no motor) [S9][S10] | Sin precio público en la home; requiere cuenta y API key [S11] | 17 estrellas (repo MCP), 20 (cli); release v3 del MCP (2026-02-23); sin pushes desde 2026-02-23 [S9][S10] | Mismo encuadre (consultar antes de codificar, `validate_code`, `resolve_gap` con `ask_user`), pero es SaaS cerrado, no local/gratis/OSS y con actividad casi nula [S9][S11] |
| 4 | **GitMir Vibe** | Propietario / SaaS [S12][S13] | Gratis US$0 (10.000 créditos); US$29 por desarrollador activo/mes con Vibe incluido; Vibe suelto US$9/persona/mes [S13] | SaaS privado; sin GitHub ni releases públicos [S12][S13] | Valida el pitch "pregúntale al producto antes de editar", pero el conocimiento es auto-extraído del código y vive en su nube; no es enciclopedia curada en Markdown ni local/gratis [S12][S13] |
| 5 | **Lore** | AGPL-3.0 [S14] | Gratis/autoalojado [S14] | 0 estrellas; v0.1.0 (2026-06-23); 5 commits; sin actividad posterior [S14] | Único OSS hallado con aprobación humana explícita de reglas de negocio por MCP; pero es Postgres + pgvector + Docker, orientado a rondas de extracción, no Markdown ni ligero; madurez nula [S14] |
| 6 | **Basic Memory** | AGPL-3.0 [S15] | Local gratis; Cloud US$19/mes, Pro US$99/mes, Business US$249/mes por workspace [S16] | 5.169 estrellas; v1.1.0 (2026-12-06) [S15] | Mejor incumbente libre de Markdown + MCP y sirve para docs de proyecto y decisiones; pero es KB general, sin protocolo de negocio ni aprobación; runtime Python/uv [S15][S18][S19] |
| 7 | **Serena** | App GPL-3.0-or-later; SolidLSP MIT [S19] | Gratis [S19] | 32.659 estrellas; v2.1.0 (2026-10-19) [S19] | Comparte filosofía (Markdown legible, versionable, lectura deliberada, `memory_maintenance`, `serena memories check`), pero la memoria es secundaria y de onboarding/código; actualizar depende de que el usuario lo indique; toolkit Python + LSP pesado [S20] |
| 8 | **Engram** | MIT [S21] | Gratis ("free forever", sin paywalls); Engram Cloud opcional autoalojado [S21][S22] | 8.781 estrellas; v3.10.0 (2026-12-31) [S21] | Referente de ligereza (un binario, sin dependencias) y cobertura de agentes; pero guarda memoria de sesión/decisiones en SQLite, no una enciclopedia de negocio curada en archivos [S21] |
| 9 | **Memorix** | Apache-2.0 [S23] | Local gratis; sync opcional con relay propio [S23] | 1.020 estrellas; v2.7.1 (2026-12-30) [S23] | Cubre la distribución multi-agente deseada (incluye DeepSeek Harness), pero es memoria operativa en SQLite, no canon de negocio en Markdown [S23] |
| 10 | **Piia Engram** | AGPL-3.0 [S24] | Gratis [S24] | 161 estrellas; v4.32.1 (2026-12-29) [S24] | Aporta el modelo de confianza (aprobación; `ENGRAM_APPROVAL=strict` bloquea toda escritura), archivos locales y MCP; pero es identidad personal, no enciclopedia organizacional de lógica de negocio [S24] |
| 11 | **MCP Reference Memory** | Proyecto MCP en transición MIT → Apache-2.0 [S26] | Gratis [S25] | Monorepo con 93.348 estrellas (no por servidor); npm 2.2.4 (2026-12-18) [S25][S27] | Minimalista y libre, pero es un almacén CRUD sin curaduría, sin reglas de negocio, sin protocolo de consulta/actualización ni búsqueda semántica [S25] |
| 12 | **mcp-memory-service** | Apache-2.0 [S28] | Gratis/autoalojado; sin plan de pago en la home [S29] | 2.254 estrellas; v14.2.0 (2026-12-29) [S28] | Potente para memoria operativa multi-agente; no es enciclopedia curada de negocio ni texto plano; requiere base vectorial y servicio [S28][S29] |

## 3. Adyacentes: capas de memoria que no son el competidor directo

Están en la lista original del usuario, pero su centro es la memoria automática de agentes/apps, no la enciclopedia de negocio curada por humanos. Se incluyen para cerrar el mapa y evitar recomendaciones equivocadas (p. ej. OpenMemory está retirado).

| Herramienta | Qué es | Almacenamiento | Clientes | Licencia | Precio (2026-12-31) | Madurez | Diferencia (Inferencia) |
| --- | --- | --- | --- | --- | --- | --- | --- |
| **Mem0 / OpenMemory** | Capa de memoria para agentes y apps; MCP alojado; OSS self-hosted como librería o servidor Docker [S30][S32][S33] | OSS configurable (ej. Qdrant local + SQLite de historial); MCP alojado en la cuenta Mem0 [S32][S33] | Claude Code, Cursor, Windsurf, VS Code, OpenCode vía `https://mcp.mem0.ai/mcp`; SDK Python/TS [S33] | Apache-2.0 [S30] | Free (50.000 adds y 10.000 retrievals/mes con clave LLM propia) y Custom; sin precio de lista en la página [S31] | 71.238 estrellas; último release GitHub ts-v3.3.1 (2026-09-25) [S30] | Memoria para apps/agentes, no canon de negocio. **OpenMemory fue retirado y eliminado del monorepo el 2026-07-29 (PR #6530)**; `mem0ai/openmemory` hoy describe otra herramienta (CLI/TUI para portar sesiones) [S34][S35] |
| **Graphiti / Zep** | Graphiti: framework de grafos de contexto temporales (hechos con vigencia, procedencia, ontología); Zep: plataforma empresarial [S36] | Grafo (Neo4j, FalkorDB, Amazon Neptune o Relate embebido) + LLM [S36] | SDK Python; Graphiti MCP Server [S36] | Apache-2.0 (Graphiti) [S36] | Graphiti gratis; Zep Flex US$125/mes mensual (50.000 créditos; luego US$25/10.000); Enterprise a medida [S37] | 34.088 estrellas; mcp-v2.0.0 (2026-12-27) [S36] | Potente para hechos que cambian y procedencia; infraestructura pesada (grafo + LLM), no reglas curadas en Markdown [S36] |
| **Cognee** | Motor/plataforma de memoria AI que convierte documentos, código y conversaciones en memoria; plugins para Claude Code y Codex [S38][S41] | Relacional + vectorial + grafo; defaults locales ligeros e intercambiables [S39] | Claude Code, Codex, OpenClaw; MCP para Cursor, Cline, Continue y otros [S41] | Apache-2.0 [S38] | Cloud: Standard US$0/mes (US$10 de uso gratis, luego US$0,10/1M tokens); Premium US$99/mes; Business US$499/mes [S40] | 34.350 estrellas; v1.6.21 (2026-12-28) [S38] | Memoria automática de sesiones/empresa; potente pero pesada (tres almacenes + pipeline LLM), no texto plano curado [S38][S39] |
| **claude-mem** | Plugin que captura sesiones de agentes, las comprime con IA e inyecta contexto en sesiones futuras; búsqueda MCP [S42] | SQLite en `~/.claude-mem/claude-mem.db` (sesiones, observaciones, resúmenes; índices semántico y keyword) [S42] | Claude Code, Codex, Cursor, OpenCode y 11 más; otros solo búsqueda [S42] | Apache-2.0 [S42] | Local gratis; Cloud Sync 30 días gratis y luego US$12/mes [S42][S43] | 124.803 estrellas; v18.4.0 (2026-12-31) [S42] | Memoria automática de actividad, no curaduría humana de reglas; mucho ruido potencial frente a un canon curado; SQLite no editable a mano [S42] |
| **ByteRover CLI (antes Cipher)** | CLI/REPL con "context tree", sync a nube, revisión de cambios de curación, MCP y 22+ agentes [S44] | Context tree + nube (el repo no detalla el esquema en lo leído) [S44] | Cursor, Claude Code, Windsurf, Cline y 22+ agentes [S44] | Elastic-2.0 [S44] | CLI archivado; la empresa ahora ofrece búsqueda documental en byterover.ai; sin precio verificado [S44][S45] | 4.946 estrellas; v3.16.1 (2026-05-27); **archivado por el dueño el 2026-09-27** [S44] | Muy cercano a "conocimiento curado con revisión para agentes", pero descontinuado como CLI; la empresa pivotó a búsqueda de documentos [S44][S45] |
| **Letta Code (Letta, ex MemGPT)** | Harness de agentes con estado que tienen memoria e identidad y aprenden reescribiendo su propia memoria y habilidades [S47] | Memoria del propio agente/harness; no es un canon de archivos curado [S47] | TUI, Letta Cloud, canales (Slack, Telegram, Discord), Agent SDK TS [S47] | Apache-2.0 [S47] | OSS gratis; nube disponible (precio no verificado; la web devolvió 403) [S47] | 4.114 estrellas; v0.34.137 (2026-12-31, hora local) [S47]; el repo anterior tiene 25.879 estrellas y es fuente histórica [S46] | Es un runtime/harness de agentes que memorizan, no una enciclopedia de negocio consultable por otros agentes [S46][S47] |

## 4. Plataformas de contexto y conocimiento: ¿compiten de verdad?

| Plataforma | Qué es | Precio (2026-12-31) | Veredicto |
| --- | --- | --- | --- |
| **Unblocked** | Context engine para desarrollo agéntico: contexto curado de código, conversaciones, issues, docs y sistemas de producción; coding agents y MCP, revisión AI, Q&A [S48] | US$29/usuario/mes facturado anual (US$35 mensual); prueba de 21 días [S49] | Compite por el presupuesto "contexto para agentes", no por la memoria de negocio en archivos. SaaS de equipo [S48][S49] |
| **Sourcegraph** | Capa de contexto del codebase: Code Search, Deep Search, MCP de "code graph knowledge for agents", Batch Changes [S50] | Enterprise desde contrato mínimo anual de US$16.000; escalas con el equipo [S51] | Contexto de código empresarial; no es una enciclopedia de reglas de negocio curada [S50][S51] |
| **Augment Code** | Plataforma de desarrollo agéntico (Cosmos, Software Factory, Context Engine, code review, tickets a PR) [S52] | Standard US$20/mes (hasta 50 asientos, US$20 de uso incluido); Business US$100/mes; Enterprise a medida [S53] | Suite de agentes y contexto de código; no es memoria de negocio portable [S52][S53] |
| **Greptile** | Revisión AI de pull requests con contexto del codebase, tickets, docs y reglas del equipo [S54] | Pro pago por uso a US$1/crédito (100 créditos gratis); Core US$100/mes para solo devs; Enterprise [S55] | No compite directamente: es revisión de código, no memoria [S54][S55] |
| **Swimm** | Su web actual vende "Agentic modernization, delivered" (modernización de sistemas legacy); la URL `/pricing` redirige a cómo funciona [S56][S57] | Sin precio público; la página de pricing ya no existe como tal [S57] | Ya no compite como memoria/documentación de código: pivote a servicios de modernización [S56][S57] |
| **Glean** | Plataforma de IA empresarial: Enterprise Context, 275+ conectores, agentes, assistant y búsqueda [S58] | Sin precio público; la URL `/pricing` redirige a la home [S58] | Conocimiento empresarial adyacente; no es lógica de negocio para agentes de código [S58] |
| **Notion MCP** | Conector MCP para que asistentes (Claude, ChatGPT, Gemini) busquen, creen y editen páginas y bases de Notion [S59] | Notion Free US$0/asiento/mes; Plus US$10/asiento/mes [S60] | Acceso a una wiki SaaS existente; no define protocolo de consulta/actualización ni lógica de negocio [S59] |
| **Atlassian Rovo MCP** | Conector MCP para que clientes de IA accedan con seguridad a datos y contexto de Atlassian (Jira, Confluence) [S61] | Por consumo de créditos Rovo; excedente a US$0,01/crédito (pay-as-you-go) [S62] | Acceso a datos existentes; no es memoria de negocio [S61][S62] |

## 5. Otros proyectos cercanos que no entraron al top 12

- **Business-Logic-MCP** (ncsound919) — MIT, 0 estrellas, sin releases. Servidor MCP con 37 herramientas (28 de lectura y 9 de verificación/codegen determinista, sin LLM ni red) sobre reglas, máquinas de estado, semántica de campos y "footguns"; carga almacenes YAML/JSON externos. Muy afinado al dolor, pero sin curaduría humana, sin Markdown y sin protocolo de actualización [S63].
- **briefd** (ismailperim) — Apache-2.0, 31 estrellas. Compilador de contexto autoalojado en Go: conocimiento de equipo en Markdown sobre git, servido a agentes como bundles con presupuesto de tokens por MCP [S64].
- **ductus** (stonean) — 1 estrella. Specs y reglas de negocio durables en Markdown para Claude Code y Pi, sin dependencias ni compilación; flujo `/specify` → `/clarify` en el que no se planifica hasta responder las preguntas. Es un workflow de desarrollo, no una memoria MCP de negocio [S65].
- **Gortyn** — producto en lista de espera, probado en privado en un repo TypeScript/JavaScript; su guía (actualizada el 2026-12-31) propone escribir reglas en `AGENTS.md` con fuente, dueño y código, y "si un cambio rompe esta regla, para y pregunta al dueño". Contenido muy alineado; producto todavía no disponible [S66][S67].
- **memory-manage-mcp** (AbdulqaderAhmed) — 0 estrellas. Servidor MCP local y "database-free" para agentes de código: archivos planos en `~/.agent-memory/`, memoria curada (decisiones, requisitos, arquitectura, tareas, handoffs), no logs de chat [S68].
- **CtxCore Brain** — aparecía en resultados de búsqueda con "Business rules for AI agents, over MCP"; `ctxcore.io/relay` hoy redirige a la página de servicios de automatización de CtxCore y no hay página de producto vigente [S69][S70]. No verificable como producto activo.

## 6. Registro de evidencia

### 6.1 Afirmaciones clave

| # | Afirmación | Etiqueta | Fuentes |
| :-: | --- | --- | --- |
| 1 | TwinMind describe una base de conocimiento de producto (reglas de negocio, decisiones, pantallas, flujos, glosario) en Markdown versionado en git, leída y modificada por propuestas vía MCP, con validadores deterministas y aprobación humana por dominio; "lo que no está en TwinMind es una pregunta, no una suposición". | Verificado | [S5][S6][S8] |
| 2 | TwinMind es un producto nuevo (docs al 2026-12-01, "arquitectura aún en movimiento"), servidor Laravel con Postgres y Redis, despliegue en Kubernetes; la documentación abierta no indica precio ni licencia open source. | Verificado (lo afirmado en las páginas; el precio/licencia podría existir fuera de ellas: Desconocido) | [S5][S7] |
| 3 | lat.md (Vercel Labs) es MIT, gratis, con 2.126 estrellas y release v0.13.14 del 2026-12-02; guarda el grafo en Markdown y expone 8 herramientas MCP de lectura (locate, section, search, expand, check, refs, external list/show). | Verificado | [S1][S3][S4] |
| 4 | lat.md genera instrucciones para agentes que ordenan consultar el grafo antes de trabajar ("Before starting work") y mantenerlo actualizado antes de commit, con hook pre-commit y `lat check`. | Verificado | [S1][S2] |
| 5 | MarkdownLM vende gobernanza de reglas (incluida `business_logic`) con MCP que consulta antes de escribir código, valida código y gestiona huecos; su repo MCP es "solo el puente", con copyright "All Rights Reserved", 17 estrellas y sin actividad desde el 2026-02-23; su home no muestra precio. | Verificado | [S9][S10][S11] |
| 6 | GitMir Vibe ofrece un MCP comercial de lógica de negocio que el agente consulta antes de editar código; precio US$29/desarrollador activo/mes (Vibe incluido), US$9/persona/mes suelto, con plan gratuito de 10.000 créditos. | Verificado | [S12][S13] |
| 7 | Lore (AGPL-3.0, 0 estrellas, v0.1.0 del 2026-06-23) permite a agentes proponer reglas de negocio y a humanos aprobarlas o rechazarlas por MCP y UI, sobre PostgreSQL + pgvector. | Verificado | [S14] |
| 8 | Basic Memory es AGPL-3.0, gratis en local, con nube desde US$19/mes; 5.169 estrellas, v1.1.0 (2026-12-06); almacena conocimiento como Markdown y se conecta por MCP a Claude, Codex, Cursor, etc. | Verificado | [S15][S16][S17] |
| 9 | Serena almacena memorias como Markdown en `.serena/memories/`, con convenciones (`memory_maintenance`) e integridad (`serena memories check`); licencia GPL-3.0-or-later (app) y MIT (SolidLSP); 32.659 estrellas, v2.1.0 (2026-10-19). | Verificado | [S19][S20] |
| 10 | Engram (MIT, 8.781 estrellas, v3.10.0 del 2026-12-31) es un binario Go con SQLite + FTS5 y MCP/CLI/HTTP/TUI, con 14 agentes configurados y nube opcional autoalojada; Memorix (Apache-2.0, 1.020 estrellas, v2.7.1 del 2026-12-30) usa SQLite local y MCP para 21 herramientas, incluido DeepSeek Harness. | Verificado | [S21][S22][S23][S71] |
| 11 | El servidor de memoria de referencia de MCP guarda el grafo en un JSONL y es genérico; el monorepo tiene 93.348 estrellas (no por servidor) y el paquete npm va en 2.2.4 (2026-12-18). | Verificado | [S25][S26][S27] |
| 12 | Mem0 retiró OpenMemory: el PR #6530 se fusionó el 2026-07-29; el MCP actual de Mem0 es alojado (`https://mcp.mem0.ai/mcp`) y la página de precios muestra Free y Custom, sin precio de lista. | Verificado | [S31][S33][S34][S35] |
| 13 | Graphiti (Apache-2.0, 34.088 estrellas, mcp-v2.0.0 del 2026-12-27) usa grafos (Neo4j, FalkorDB, Neptune o Relate); Zep cobra Flex US$125/mes (50.000 créditos). | Verificado | [S36][S37] |
| 14 | Cognee (Apache-2.0, 34.350 estrellas, v1.6.21 del 2026-12-28) combina almacenes relacional, vectorial y de grafo; precios de nube US$0 / US$99 / US$499 al mes. | Verificado | [S38][S39][S40] |
| 15 | claude-mem (Apache-2.0, 124.803 estrellas, v18.4.0 del 2026-12-31) guarda sesiones, observaciones e índices en SQLite local y ofrece Cloud Sync por US$12/mes tras 30 días de prueba. | Verificado | [S42][S43] |
| 16 | ByteRover CLI (antes Cipher) fue archivado por su dueño el 2026-09-27; su licencia es Elastic-2.0 y el sitio de la empresa ahora ofrece búsqueda documental "open-book". | Verificado | [S44][S45] |
| 17 | Letta trasladó su código activo a letta-ai/letta-code (Apache-2.0, 4.114 estrellas, v0.34.137), un harness de agentes con estado; letta-ai/letta queda como fuente histórica. | Verificado | [S46][S47] |
| 18 | Unblocked cuesta US$29/usuario/mes anual (US$35 mensual); Sourcegraph Enterprise parte de un contrato mínimo anual de US$16.000; Augment Code anuncia Standard US$20/mes y Business US$100/mes; Greptile es revisión de PR con Pro a US$1/crédito y Core US$100/mes; Swimm y Glean no muestran precio público en las URLs de pricing abiertas. | Verificado | [S48]–[S58] |
| 19 | En el corpus abierto revisado no hay un proyecto gratuito y OSS que reúna a la vez foco exclusivo en negocio, Markdown local, curaduría/aprobación humana, protocolo de consulta previa, actualización gobernada y ligereza sin base de datos. | Inferencia (ausencia en búsqueda no exhaustiva) | [S1]–[S71] |
| 20 | El hueco defendible es la gobernanza local-first de lógica de negocio (Markdown en repo + MCP/CLI sin infraestructura), no "otra memoria MCP". | Inferencia | se deriva de 1–19 |

### 6.2 Conflictos y datos que envejecen

- **Precio de Mem0:** resultados de búsqueda y notas de terceros muestran planes Starter US$19 y Pro US$249; la página oficial abierta el 2026-12-31 solo lista **Free** y **Custom**. Pesó la página oficial (primaria y vigente).
- **OpenMemory:** tutoriales y comparativas siguen describiendo el servidor local con Docker; el PR #6530 (2026-07-29) lo eliminó del monorepo y `mem0ai/openmemory` ya describe otra herramienta. Pesó el PR primario y la documentación actual de Mem0.
- **Swimm:** listados de terceros citan planes gratuitos y Pro de US$29 o US$11 por usuario/mes; la web oficial abierta el 2026-12-31 vende servicios de modernización y `/pricing` redirige a `/how-it-works`. Pesó la web oficial.
- **Letta:** muchas referencias apuntan a `letta-ai/letta` (25.879 estrellas); su README dice que el código activo pasó a `letta-ai/letta-code` (4.114 estrellas). Pesó el README actual.
- **ByteRover / Cipher:** documentación antigua lo presenta como capa de memoria; el repo está archivado desde el 2026-09-27 y el sitio actual ofrece búsqueda documental. Pesó el aviso de archivo y el sitio actual.
- **Estrellas de lat.md:** la API de GitHub devolvió 2.126 y la página redondea a 2,1 mil; se usa la cifra exacta observada. Todas las cifras de estrellas son una foto del 2026-12-31 y cambian a diario.

### 6.3 Qué cambiaría la respuesta y preguntas abiertas

- **Cambiaría la respuesta:** que TwinMind publique licencia open source, edición local gratuita o precio público; que lat.md añada propiedad de dominio y aprobación humana orientada a reglas de negocio; que Lore o Business-Logic-MCP maduren con Markdown y flujo de aprobación; o que el usuario relaje "gratis/OSS/ligero" (en ese caso TwinMind es casi el producto).
- **Preguntas abiertas:** precio, licencia y opción self-host de TwinMind (no constan en las páginas abiertas); precio de Letta Cloud (la web devolvió 403); si MarkdownLM sigue vendiéndose (home activa, repos dormidos, sin precio visible); calidad real de recuperación y cumplimiento del protocolo por cada agente (no se probó ningún producto en ejecución).
- **Límites del barrido:** búsqueda en GitHub y web con foco en inglés y español; algunas consultas a la API de búsqueda de GitHub devolvieron 403 por límite y se sustituyeron por búsqueda web y páginas HTML; proyectos privados, muy nuevos o en otros idiomas pueden no aparecer. "Verificado" significa afirmado en la página primaria abierta, no probado en ejecución.

## 7. Fuentes (todas abiertas el 2026-12-31)

- **[S1]** *vercel-labs/lat.md — Agent Lattice: a knowledge graph for your codebase, written in markdown*. GitHub. Sin fecha en la página (creado 2026-03-09; último push 2026-12-14). https://github.com/vercel-labs/lat.md
- **[S2]** *lat.md — AGENTS.md (instrucciones generadas para agentes)*. GitHub raw. Sin fecha. https://raw.githubusercontent.com/vercel-labs/lat.md/main/AGENTS.md
- **[S3]** *Releases — vercel-labs/lat.md (v0.13.14)*. GitHub. Publicado 2026-12-02. https://github.com/vercel-labs/lat.md/releases
- **[S4]** *lat.md — src/mcp/server.ts (servidor MCP)*. GitHub raw. Sin fecha. https://raw.githubusercontent.com/vercel-labs/lat.md/main/src/mcp/server.ts
- **[S5]** *TwinMind — TwinForge Docs*. Webjump (AI/R). Sin fecha de publicación; el texto describe el estado al 2026-12-01. https://docs.twinforge.webjump.ai/en/twinmind
- **[S6]** *MCP and plugin — TwinMind, TwinForge Docs*. Sin fecha. https://docs.twinforge.webjump.ai/en/twinmind/mcp
- **[S7]** *Architecture — TwinMind, TwinForge Docs*. Sin fecha. https://docs.twinforge.webjump.ai/en/twinmind/arquitetura
- **[S8]** *Proposals and review — TwinMind, TwinForge Docs*. Sin fecha. https://docs.twinforge.webjump.ai/en/twinmind/propostas-e-revisao
- **[S9]** *MarkdownLM/mcp — MarkdownLM MCP server for agentic operations*. GitHub. Sin fecha (creado 2026-02-23; release v3 2026-02-23). https://github.com/MarkdownLM/mcp
- **[S10]** *MarkdownLM (organización)*. GitHub. Sin fecha. https://github.com/MarkdownLM
- **[S11]** *MarkdownLM — AI Code Governance & Policy Enforcement*. MarkdownLM. Sin fecha. https://markdownlm.com/
- **[S12]** *An MCP server that gives your coding agent the business logic*. GitMir. Sin fecha. https://gitmir.com/mcp-server
- **[S13]** *GitMir Pricing — Start with 10,000 Credits*. GitMir. Sin fecha. https://gitmir.com/pricing
- **[S14]** *eliasem-ka/lore-oss — Agent-driven, human-in-the-loop knowledge base*. GitHub. Sin fecha (v0.1.0 2026-06-23). https://github.com/eliasem-ka/lore-oss
- **[S15]** *basicmachines-co/basic-memory*. GitHub. Sin fecha (v1.1.0 2026-12-06). https://github.com/basicmachines-co/basic-memory
- **[S16]** *Pricing: Free Open Source, Cloud $19, Pro $99, Business $249 — Basic Memory*. Sin fecha. https://basicmemory.com/pricing
- **[S17]** *Knowledge Format — Basic Memory Docs*. Sin fecha. https://docs.basicmemory.com/raw/concepts/knowledge-format.md
- **[S18]** *Code Project Documentation — Basic Memory Docs*. Sin fecha. https://docs.basicmemory.com/raw/how-to/project-documentation.md
- **[S19]** *oraios/serena — A powerful MCP toolkit for coding*. GitHub. Sin fecha (v2.1.0 2026-10-19). https://github.com/oraios/serena
- **[S20]** *Memories & Onboarding — Serena Documentation*. Sin fecha. https://oraios.github.io/serena/02-usage/045_memories.html
- **[S21]** *Gentleman-Programming/engram — Persistent memory system for AI coding agents*. GitHub. Sin fecha (v3.10.0 2026-12-31). https://github.com/Gentleman-Programming/engram
- **[S22]** *Gentle-AI stack for teams: memory, process and proof (Engram)*. Gentleman Programming. Sin fecha. https://gentlemanprogramming.com/
- **[S23]** *AVIDS2/memorix — Local-first memory for AI coding agents*. GitHub. Sin fecha (v2.7.1 2026-12-30). https://github.com/AVIDS2/memorix
- **[S24]** *Patdolitse/piia-engram — Local-first AI memory you can see, edit, and override*. GitHub. Sin fecha (v4.32.1 2026-12-29). https://github.com/Patdolitse/piia-engram
- **[S25]** *Knowledge Graph Memory Server — modelcontextprotocol/servers/src/memory*. GitHub. Sin fecha. https://github.com/modelcontextprotocol/servers/tree/main/src/memory
- **[S26]** *modelcontextprotocol/servers — LICENSE (transición MIT → Apache-2.0)*. GitHub raw. Sin fecha. https://raw.githubusercontent.com/modelcontextprotocol/servers/main/LICENSE
- **[S27]** *npm registry: @modelcontextprotocol/server-memory (2.2.4)*. npm. Publicado 2026-12-18. https://registry.npmjs.org/@modelcontextprotocol/server-memory
- **[S28]** *doobidoo/mcp-memory-service — Persistent Shared Memory for AI Agent Pipelines*. GitHub. Sin fecha (v14.2.0 2026-12-29). https://github.com/doobidoo/mcp-memory-service
- **[S29]** *Memory for AI Agents — REST, MCP, OAuth, CLI (mcp-memory-service v14.2.0)*. Sin fecha. https://mcpmemory.services/
- **[S30]** *mem0ai/mem0 — The Memory Layer for AI Agents*. GitHub. Sin fecha (release ts-v3.3.1 2026-09-25). https://github.com/mem0ai/mem0
- **[S31]** *AI Memory Pricing — Mem0*. Sin fecha. https://mem0.ai/pricing
- **[S32]** *Open Source Overview — Mem0 Docs*. Sin fecha. https://docs.mem0.ai/open-source/overview
- **[S33]** *Mem0 MCP — Mem0 Docs*. Sin fecha. https://docs.mem0.ai/integrations/mcp (redirige a https://docs.mem0.ai/platform/mem0-mcp)
- **[S34]** *chore: remove OpenMemory from the monorepo — Pull Request #6530*. GitHub. Fusionado 2026-07-29. https://github.com/mem0ai/mem0/pull/6530
- **[S35]** *mem0ai/openmemory — Open-source CLI & TUI to port AI coding sessions*. GitHub. Sin fecha. https://github.com/mem0ai/openmemory
- **[S36]** *getzep/graphiti — Build Real-Time Knowledge Graphs for AI Agents*. GitHub. Sin fecha (mcp-v2.0.0 2026-12-27). https://github.com/getzep/graphiti
- **[S37]** *Pricing — Zep*. Sin fecha. https://www.getzep.com/pricing/
- **[S38]** *topoteretes/cognee — Cognee: AI Memory for Agents*. GitHub. Sin fecha (v1.6.21 2026-12-28). https://github.com/topoteretes/cognee
- **[S39]** *Architecture — Cognee Documentation*. Sin fecha. https://docs.cognee.ai/core-concepts/architecture
- **[S40]** *Pricing — Cognee*. Sin fecha. https://www.cognee.ai/pricing
- **[S41]** *Cognee MCP Memory Server — Cognee Documentation*. Sin fecha. https://docs.cognee.ai/cognee-mcp/mcp-overview
- **[S42]** *thedotmack/claude-mem — Persistent Context Across Sessions for Every Agent*. GitHub. Sin fecha (v18.4.0 2026-12-31). https://github.com/thedotmack/claude-mem
- **[S43]** *Claude-Mem — AI Memory for Agents and Cloud Sync*. cmem.ai. Sin fecha. https://claude-mem.ai/ (redirige a https://cmem.ai/)
- **[S44]** *campfirein/byterover-cli — ByteRover CLI (brv), formerly Cipher*. GitHub. Sin fecha (v3.16.1 2026-05-27; archivado 2026-09-27). https://github.com/campfirein/byterover-cli
- **[S45]** *ByteRover: open-book document search for agents*. Sin fecha. https://www.byterover.dev/ (redirige a https://www.byterover.ai/)
- **[S46]** *letta-ai/letta — Build stateful agents*. GitHub. Sin fecha. https://github.com/letta-ai/letta
- **[S47]** *letta-ai/letta-code — Agents that self-improve with experience*. GitHub. Sin fecha (v0.34.137 2026-12-31 hora local). https://github.com/letta-ai/letta-code
- **[S48]** *Context for agentic software development — Unblocked*. Sin fecha. https://getunblocked.com/
- **[S49]** *Unblocked Pricing — Plans for Dev Teams of All Sizes*. Sin fecha. https://getunblocked.com/pricing/
- **[S50]** *The Context Layer for Your Entire Codebase — Sourcegraph*. Sin fecha. https://sourcegraph.com/
- **[S51]** *Pricing — Sourcegraph*. Sin fecha. https://sourcegraph.com/pricing
- **[S52]** *Augment Code: Agentic software development at organizational scale*. Sin fecha. https://www.augmentcode.com/
- **[S53]** *Augment Code Pricing — Standard, Business, and Enterprise Plans*. Sin fecha. https://www.augmentcode.com/pricing
- **[S54]** *AI Code Review and Validation — Greptile*. Sin fecha. https://www.greptile.com/
- **[S55]** *Greptile Pricing — Pro, Core, and Enterprise Plans*. Sin fecha. https://www.greptile.com/pricing
- **[S56]** *Swimm — Agentic modernization, delivered*. Sin fecha. https://swimm.io/
- **[S57]** *Swimm pricing (redirige a How it works)*. Sin fecha. https://swimm.io/pricing
- **[S58]** *Glean — Enterprise AI that Works*. Sin fecha. https://www.glean.com/ (la URL /pricing redirige aquí)
- **[S59]** *Connect AI assistants to Notion with MCP — Notion Docs*. Sin fecha. https://developers.notion.com/docs/mcp (redirige a https://developers.notion.com/guides/mcp/overview)
- **[S60]** *Notion Pricing Plans: Free, Plus, Business, & Enterprise*. Sin fecha. https://www.notion.com/pricing
- **[S61]** *Extend Atlassian into any AI assistant using MCP — Atlassian*. Sin fecha. https://www.atlassian.com/platform/remote-mcp-server (redirige a https://www.atlassian.com/platform/mcp)
- **[S62]** *Rovo Plans and Trial — Atlassian*. Sin fecha. https://www.atlassian.com/software/rovo/pricing (redirige a https://www.atlassian.com/licensing/rovo)
- **[S63]** *ncsound919/Business-Logic-MCP — Logic aid for software development*. GitHub. Sin fecha (creado 2026-02-23; último push 2026-10-08; sin releases). https://github.com/ncsound919/Business-Logic-MCP
- **[S64]** *ismailperim/briefd — Your agents, briefed. Not flooded*. GitHub. Sin fecha. https://github.com/ismailperim/briefd
- **[S65]** *stonean/ductus — Focused, grounded AI-assisted development*. GitHub. Sin fecha. https://github.com/stonean/govern (redirige a https://github.com/stonean/ductus)
- **[S66]** *Business rules for coding agents: AGENTS.md examples — Gortyn*. Actualizado 2026-12-31. https://gortyn.app/business-rules-for-coding-agents/
- **[S67]** *Gortyn — Business rules and code map for migrations*. Sin fecha. https://gortyn.app/
- **[S68]** *AbdulqaderAhmed/memory-manager-mcp (memory-manage-mcp)*. GitHub. Sin fecha. https://github.com/AbdulqaderAhmed/memory-manager-mcp
- **[S69]** *CtxCore — AI Agents & Automation in Your Systems*. Sin fecha. https://ctxcore.io/relay (redirige a https://ctxcore.io/services/ai-automation/)
- **[S70]** *CtxCore — AI agents & bespoke software*. Sin fecha. https://ctxcore.io/
- **[S71]** *Memorix — Local-first memory for coding agents*. Sin fecha. https://mem.rglens.com/

*Diseño del informe: método unslop, de Damir Sokolovsky (@heydamir), CC BY 4.0 (aplicado solo a la presentación; los hechos, fuentes y datos no se alteraron).*
