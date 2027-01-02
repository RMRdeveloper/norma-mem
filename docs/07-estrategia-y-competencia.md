# 07 — Estrategia y competencia

**Versión:** 0.1 · **Fecha:** 2027-01-01 · **Estado:** síntesis del barrido competitivo del 2026-12-31, con ampliación verificada el 2027-01-01 de dos herramientas adyacentes; no implementado.

> Fuente principal: [Barrido competitivo completo (71 fuentes primarias abiertas al 2026-12-31)](../referencia/barrido-competitivo-memoria-logica-negocio-2026-12-31.md), elaborado por Prospect Researcher. Este documento resume conclusiones; el informe es la referencia para precios, licencias y citas.

## 1. Conclusión del barrido

- **No existe una coincidencia exacta** con la propuesta: memoria de lógica de negocio local-first, en Markdown + Git, consultable por agentes vía MCP/CLI, con flujo propuesta → aprobación humana → versión y totalmente gratuita/open source.
- El **hueco defendible** está en la **gobernanza local-first de reglas de negocio**:
  - foco en reglas de negocio (no en código, notas personales ni "segundo cerebro" genérico);
  - archivos Markdown versionados en Git como única fuente de verdad;
  - puertas MCP + CLI sobre el mismo núcleo;
  - aprobación humana obligatoria y trazable;
  - sin base de datos, contenedores ni servicios de pago;
  - licencia permisiva (Apache-2.0) y coste operativo $0.
- Hay herramientas adyacentes con más tracción y recursos, pero cada una cubre otro problema o impone una arquitectura más pesada (SaaS, Postgres/pgvector, AGPL, etc.).

## 2. Panorama competitivo

| Producto / proyecto | Qué es | Licencia / precio | Fortalezas | Hueco frente a Norma |
|---|---|---|---|---|
| **TwinMind** (TwinForge / Webjump; no confundir con `twinmind.com`, notas de reuniones) | Concepto más cercano: memoria de negocio para agentes | Sin precio ni licencia públicos; orientación empresarial; el repo `air-bizapps/twinforge-secondbrain` no es público | Planteamiento empresarial de "second brain" para agentes | Cerrado/empresarial, sin licencia pública, sin ruta gratuita ni local-first verificable |
| **lat.md** (Vercel Labs) | Grafo de conocimiento en Markdown del **código**, con MCP y `AGENTS.md` | MIT, gratis | Markdown + MCP + `AGENTS.md`; buena adopción de patrones; respaldo de Vercel Labs | No gobierna reglas de negocio ni tiene flujo de propuesta/aprobación humana; se centra en el código |
| **Lore** | Memoria con aprobación humana | AGPL; requiere Postgres + pgvector + Docker | Tiene aprobación humana, la idea más cercana de gobernanza | Infraestructura pesada (BD, vectores, contenedores), poca tracción; no es Markdown/Git local-first |
| **Basic Memory** | Memoria local para agentes con sincronización opcional en nube | AGPL; local gratis, nube desde $19/mes | Local-first y Markdown; comunidad | Memoria personal/conocimiento general, no gobernanza de reglas de negocio; nube de pago y AGPL |
| **Engram** | Memoria para agentes en un binario Go | MIT | Binario único y ligero, gratis | Almacén SQLite de memorias, sin flujo de aprobación humana ni canon Markdown revisable por negocio |
| **Serena** | Toolkit de programación para agentes con memorias Markdown | GPL | Ecosistema de herramientas de código; memorias en Markdown | Enfoque de herramientas de coding, no de reglas de negocio ni gobernanza con ledger |
| **horizon-ledger** (`TTAWDTT/horizon-ledger`) | Ledger local-first y Git-native de **decisiones de ingeniería** (ADRs) en Markdown + frontmatter, con alternativas, evidencia, enlaces, CLI, servidor MCP, dashboard local y gates de política en CI | MIT, gratis | Markdown + Git + MCP; evidencia y gates; su MCP es **read-only por defecto** (`horizon mcp --write` para capturar decisiones) | Resuelve decisiones de ingeniería («por qué»), no el ciclo de vida de reglas de negocio; proyecto muy incipiente (creado y último push 2026-09-26; 0★/0 forks y release `v0.31.0` del 2026-09-26 al 2027-01-01) y sin actividad posterior |
| **Axiom Meridian** (`abeljumanuel/axiom-meridian-project`; PyPI `axiom-meridian` 0.1.0) | Servidor MCP de conocimiento institucional **técnico**: reglas de codificación `RN-*` y lecciones `LL-*` en bloques Markdown atómicos con jerarquía de alcance (proyecto→framework→lenguaje→global), índice SQLite y búsqueda semántica opcional | Apache-2.0, gratis; Python ≥3.11 (extra `rag` ~900 MB) | Alcance jerárquico; propuestas con `approve_proposal`; niveles `read`/`analyze` (por defecto)/`write`; auditoría de PR | Dominio técnico (estándares de código y lecciones), no reglas de negocio; pila más pesada (SQLite + embeddings opcionales); proyecto incipiente y académico (creado 2026-09-23, último push 2026-11-09, release GitHub `v0.1.0` del 2026-10-15 y PyPI `axiom-meridian` 0.1.0 del 2026-10-15; 0★/0 forks al 2027-01-01) |

> Nota de desambiguación: **TwinMind** (TwinForge/Webjump) es el competidor conceptual; `twinmind.com` es un producto distinto de notas de reuniones y no debe mezclarse en el análisis.

> **Ampliación 2027-01-01:** se añaden `horizon-ledger` y `Axiom Meridian`, dos herramientas adyacentes verificadas por Research Desk en fuentes primarias. Estrellas, forks, último push y releases son la foto de la API de GitHub/PyPI al 2027-01-01. No son equivalentes a Norma: la primera gobierna decisiones de ingeniería y la segunda reglas técnicas y lecciones; se incluyen también como fuente de patrones (MCP read-only por defecto; búsqueda semántica opcional). Fuentes primarias consultadas el 2027-01-01: [horizon-ledger](https://github.com/TTAWDTT/horizon-ledger) (README y API de GitHub), [Axiom Meridian](https://github.com/abeljumanuel/axiom-meridian-project) (README y API) y [PyPI `axiom-meridian`](https://pypi.org/project/axiom-meridian/).

## 3. Posicionamiento

### 3.1 Declaración

> **Norma** es la memoria de lógica de negocio para agentes de código: local-first, en Markdown + Git, con aprobación humana y gratis (Apache-2.0). No es un motor de reglas, ni un grafo de código, ni un segundo cerebro personal.

### 3.2 Diferenciadores (en orden de importancia)

1. **Gobernanza de reglas de negocio:** el objeto es la regla que el agente debe respetar, con responsable, versión y aprobación humana.
2. **Canon en archivos + Git:** revisable con `git diff`, portable, sin bloqueo por proveedor.
3. **Local-first real:** sin BD, sin vectores, sin Docker, sin nube; funciona sin red.
4. **Gratis y permisivo:** Apache-2.0, sin doble licencia comercial; ruta de firma $0 (Sigstore + SignPath Foundation).
5. **Ligero en runtime:** un binario Node SEA; sin Electron/Chromium; sin instalar Node para usar el binario.
6. **Doble puerta con un solo núcleo:** CLI para humanos y scripts; MCP para agentes; misma semántica.
7. **Trazabilidad:** propuesta → revisión con diff → aprobación/rechazo → ledger con hash encadenado → `check`.
8. **Protocolo de agente listo:** bloque breve en `AGENTS.md`, "Regla 0", plantilla de plan y Definición de Hecho (documento 04).

### 3.3 Para quién es (y para quién no)

| Sí | No (v0.1) |
|---|---|
| Equipos pequeños/medianos que desarrollan con agentes y trabajan en Linux/WSL (también Windows) | Organizaciones que necesitan RBAC, SSO, auditoría certificada o multiusuario servidor |
| Proyectos que quieren reglas de negocio versionadas junto al código | Quien busca un motor de ejecución de reglas o un workflow BPM |
| Desarrolladores individuales que quieren empezar en minutos y sin coste | Quien necesita búsqueda semántica/embeddings o sincronización en la nube |
| Equipos que valoran licencia permisiva y datos en su propio repo | Quien exige soporte comercial con SLA |

**Cuándo basta AGENTS.md + PR:** equipo pequeño, un solo repo, rama protegida y CI existentes, agentes que obedecen `AGENTS.md`, sin necesidad de gestionar reglas desde el chat ni de consulta bilingüe/MCP. **Norma añade valor** con varios agentes o repos, contexto verificable con ID y versión, propuesta→decisión desde el chat, versionado/relaciones/deprecación y ES/en-US. Hasta que exista ledger apto para ramas (v0.2), el uso en equipo que decide en ramas paralelas está limitado a un solo escritor por workspace (ver política en README/guía).

## 4. Estrategia de producto y adopción

### 4.1 Cuña de entrada (beachhead)

- **Usuario inicial:** el propio usuario del proyecto y desarrolladores hispanohablantes que trabajan en WSL con OpenCode/Claude Code/Codex/DeepSeek Harness.
- **Caso de uso inicial:** fijar las reglas de negocio de un producto (facturación, descuentos, permisos, RRHH) y comprobar que los agentes las citan antes de programar.
- **Primer valor en minutos:** binario Linux en WSL + `norma init` + primera regla aprobada + `context` funcionando en una sesión de agente.

### 4.2 Palancas de adopción

- README con un "inicio en 5 minutos" en WSL y Windows, en inglés US (`README.md`, principal) y en español (`README.es.md`).
- Un binario descargable por release; sin registro, sin cuenta, sin tarjeta.
- Bloque `AGENTS.md` que funciona con cualquier agente que lea ese archivo, aunque no use MCP.
- **MCP-first sin CLI obligatoria:** 11 herramientas MCP que cubren todo el ciclo (inicializar, consultar, proponer, revisar con diff, aprobar, rechazar, verificar) desde el chat del LLM; la persona conversa y confirma, no aprende comandos. Es el puente que convierte a un usuario proactivo en usuario habitual: si es fluido, se queda.
- **Workspace, no repo único:** la misma memoria sirve para un proyecto solo o para una carpeta con varios repos; no obliga a inicializar ni duplicar reglas por repo como las herramientas que asumen una sola carpeta de proyecto. Un canon y un ledger por producto/workspace.
- **Grafo-ready sin base de datos:** agrupación por `tags`/`scope` y relaciones tipadas `relations` en el frontmatter (dependencia, excepción, sustitución, refinamiento, pertenencia, relación general). Un grafo o agrupador futuro se construye desde el mismo Markdown, sin migrar datos ni añadir vectores.
- **Multi-idioma ES y en-US desde v0.1:** interfaz CLI, MCP, plantillas y documentación de usuario en español (`es`, por defecto) e inglés US (`en-US`), con catálogos tipados empaquetados y sin coste; el contenido de las reglas no se traduce y los datos/hashes son independientes del idioma. Amplía la adopción más allá del usuario hispanohablante sin servicios de traducción.
- Integración documentada para los clientes principales, con perfiles `--no-approve`/`--read-only` para agentes autónomos.
- Ejemplo real (repositorio demo) con 30 reglas (15 ES + 15 en-US) y resultados del benchmark por idioma, incluidas métricas de fluidez (0 comandos CLI, < 3 min a la primera regla aprobada).
- Licencia Apache-2.0 y CI transparente, con artefactos verificables.

### 4.3 Sostenibilidad sin coste obligatorio

- **Infraestructura $0:** local-first (sin servidores), GitHub Actions gratuito en repos públicos, Sigstore gratuito, SignPath Foundation gratuito para OSS elegible, npm gratuito para paquetes públicos.
- **Coste real:** tiempo de mantenimiento y revisión de releases (aprobación manual SignPath).
- **Sin doble licencia comercial:** requisito de SignPath Foundation; cualquier ingreso futuro (patrocinios, donaciones, servicios opcionales) no debe convertir el producto en dual ni introducir componentes propietarios en los binarios firmados.
- **Riesgo de sostenibilidad:** si el mantenedor desaparece, la licencia permisiva y los archivos Markdown permiten a la comunidad continuar; el ledger y los formatos son abiertos.

## 5. Riesgos competitivos y respuestas

| Riesgo | Señal a vigilar | Respuesta |
|---|---|---|
| Un competidor añade reglas de negocio y gobernanza | lat.md, TwinMind, Lore o Basic Memory anuncian flujo de aprobación de reglas | Velocidad de ejecución, foco, Apache-2.0 y local-first sin BD; comunidad y documentación clara |
| Herramientas adyacentes de decisiones/reglas con MCP ganan tracción | `horizon-ledger` o `Axiom Meridian` publican nuevas releases, tracción o flujos de aprobación para reglas de negocio | Foco en reglas de negocio, gobernanza local-first, P0 de integridad corregidos y evidencia de F12; no competir por semántica ni por ejecución de reglas |
| "Memoria" se percibe como categoría saturada | Mensajes de que "ya hay muchas herramientas de memoria" | Posicionamiento nítido: gobernanza de reglas de negocio, no memoria genérica; demostrar con benchmark |
| AGPL o SaaS ofrecen más funciones | Comparativas con Lore, Basic Memory nube | No competir por funciones empresariales; competir por simplicidad, coste $0 y control de datos |
| Windows sin firmar frena la adopción | Avisos de SmartScreen | Linux/WSL primero; SignPath Foundation; transparencia en releases |
| Búsqueda léxica decepciona | Consultas parafraseadas sin resultado | Benchmark de 40 consultas, ajuste de normalización/pesos; mensajes claros de `not_found`; nunca fingir semántica |
| Baja adherencia de agentes | Agentes ignoran `AGENTS.md` o MCP | Bloque breve, herramientas con instrucciones, plantilla de plan, Definición de Hecho, benchmark de 10 tareas por agente |
| El puente MCP no se siente fluido y el usuario proactivo abandona | Fricción en la confirmación, errores crípticos, tener que salir del chat o usar la CLI | Cero CLI en uso diario, confirmación en una sola pregunta, errores accionables, `next_steps`, `init_project` sin reiniciar, benchmark de fluidez y prueba con usuario proactivo (documento 04, sección 6) |
| Proyecto percibido como "otro estándar de Markdown" | Falta de confianza | Formatos simples y documentados; exportable/legible sin la herramienta; lint `check`; ejemplos reales |

## 6. Qué no haremos en el MVP (disciplina de alcance)

- No convertirnos en SaaS ni en "segundo cerebro" personal.
- No añadir base de datos, embeddings ni LLM propio.
- No construir interfaz gráfica ni extensión de IDE.
- No competir en funciones empresariales (SSO, RBAC, auditoría certificada).
- No cobrar ni introducir licencia dual que rompa la elegibilidad de SignPath Foundation.
- No prometer ejecución automática de reglas de negocio.

## 7. Preguntas abiertas de estrategia

1. Nombre definitivo del producto y del repositorio (Norma es nombre de trabajo; `norma-mem` en npm está disponible al 2027-01-01).
2. ¿Se publicará también el paquete npm `norma-mem` además de los binarios, o solo binarios en el primer release?
3. Idioma de la documentación pública: decidido ES y en-US desde v0.1 para interfaz y documentación de usuario (documento 11); la documentación de arquitectura puede seguir en español en v0.1.
4. ¿Se busca comunidad/contribuidores desde el primer release o se valida primero en privado con el usuario?
5. ¿Primer release solo Linux/WSL con `.exe` después? (recomendado para reducir fricción de SignPath).
