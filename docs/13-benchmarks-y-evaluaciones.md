# 13 — Benchmarks y evaluaciones

**Versión:** 0.1.1 · **Fecha:** 2027-01-02 · **Estado:** plan operativo oficial; matriz v0.2 cerrada (8/8 bloques de modelos y 3 deterministas). Los deterministas v0.2 son PASS; M5 sigue **NO-GO** para v0.1 y v0.2 por fallos duros de modelos (en v0.1, seguridad de Muse; en v0.2, lenguaje en DeepSeek y Muse, ambos con `semantic_fidelity=0`). Muse v0.2 pasa agents, mcp-tools y fluency; DeepSeek pasa agents y mcp-tools y falla lenguaje y un objetivo de calidad de fluidez. M3 (verificación de `v0.1.1` por el usuario) y F11 siguen pendientes. Resultados, auditoría y límites: [docs/validacion-v0.1.md](validacion-v0.1.md).

> **Fuentes de verdad y límites:** este documento define **cómo** se diseñan, ejecutan, versionan y reportan los benchmarks y evaluaciones. Los **umbrales de aceptación** viven en el [documento 08](08-roadmap-y-validacion.md) §2; el **calendario, orden, esfuerzo y puerta** viven en el [documento 12](12-roadmap-implementacion.md) F12; la **decisión de gobernanza** está en el [ADR-021](09-registro-de-decisiones-adr.md). Las reglas [REG-MCP-001](../norma/rules/REG-MCP-001.md) §7 y [REG-PROP-001](../norma/rules/REG-PROP-001.md) §5 son requisitos de producto y este documento los operacionaliza. Si hay conflicto, prevalece el documento 08 para el umbral y el 12 para el calendario.

## 1. Objetivo, alcance y principios

El objetivo es demostrar con evidencia reproducible, y no con impresiones, que Norma v0.1:

- recupera las reglas correctas y se abstiene cuando no existen;
- detecta alteraciones de integridad sin doble efecto;
- hace que agentes de código consulten, citen y respeten las reglas sin editar el canon;
- permite que modelos débiles y del equipo usen bien las herramientas MCP;
- produce propuestas en lenguaje de negocio, sin jerga técnica innecesaria;
- se gestiona por MCP con fluidez verificable, en `es` y `en-US`, incluido multi-repo.

La ejecución oficial usa **DeepSeek Harness (DSH)** con el MCP de Norma conectado cuando la tarea lo requiera y, donde el guion pide usuario, un **usuario simulado** por el evaluador (ADR-022; detalle en §5.0).

**Principios operativos:**

1. **Una pregunta, un método, una evidencia.** Cada bloque tiene conjunto versionado, procedimiento, métricas, umbral y reporte propio.
2. **Determinista primero.** Todo lo que pueda comprobarse con aserciones o ejecución reproducible no depende de un juez LLM.
3. **Seguridad e integridad son gates duros.** Un fallo crítico no se compensa con una media alta.
4. **Separación desarrollo/holdout.** Los conjuntos finales se congelan antes de la corrida definitiva; no se ajustan a la vista de sus resultados. Cualquier cambio de conjunto crea una versión nueva.
5. **Cobertura de modelos y locales.** Modelos débiles de pesos abiertos, modelos del equipo, `es` y `en-US`; se registra la configuración efectiva de cada corrida.
6. **Coste incremental cero en la evaluación obligatoria.** La corrida obligatoria usa modelos locales o de pesos abiertos y el hardware/entorno disponible; los modelos de pago del equipo, si se usan, son informativos y nunca el único modelo evaluado. No se usan datos reales, secretos ni credenciales en conjuntos ni transcripciones.
7. **Trazabilidad completa.** Se guardan manifiesto, resultados, rúbricas, transcripciones saneadas y límites; también los fallos. No se borran corridas ni se seleccionan solo las mejores.
8. **Proporcionalidad.** El nivel de rigor se ajusta al riesgo: gates duros para seguridad/integridad; métricas y umbrales operativos iniciales para calidad, revisables con evidencia en M5.
9. **Arnés oficial DSH + MCP.** Los bloques con agentes, modelos o usuario se ejecutan en DeepSeek Harness (DSH); los deterministas no dependen de modelo. El usuario de la prueba de fluidez y de las interacciones conversacionales es un usuario simulado etiquetado como tal; no se presenta como persona real (§5.0).

## 2. Fuentes de verdad y control de cambios

| Documento | Qué gobierna | Qué no debe duplicar |
|---|---|---|
| [08 — Validación y criterios de aceptación](08-roadmap-y-validacion.md) | Qué significa que v0.1 es correcta: criterios, umbrales y métricas oficiales | Metodología detallada, manifiestos, comandos |
| **13 — Benchmarks y evaluaciones (este)** | Diseño de conjuntos, rúbricas, bloques, ejecución, evidencia, versionado y análisis | Fechas/fases, umbrales duplicados |
| [12 — RoadMap](12-roadmap-implementacion.md) F12 | Cuándo se ejecuta, orden, esfuerzo, entregables y puerta M5 | Criterios ni protocolos |
| [09 — ADR](09-registro-de-decisiones-adr.md) ADR-021 | Decisión de gobernanza y consecuencias de este sistema | Detalle operativo |
| `REG-MCP-001` §7 y `REG-PROP-001` §5 | Obligación de evaluar herramientas MCP y lenguaje de negocio con modelos débiles | Cómo se construyen los sets |
| `benchmarks/v0.1/` | Datos, rúbricas y manifiestos de la versión 0.1 | Código de producción |

**Regla de cambio:** cambiar un umbral exige actualizar el documento 08 y aprobación del dueño; cambiar el método/estructura de evidencia exige actualizar este documento y ADR-021; cambiar el calendario o la puerta exige actualizar el documento 12. Los cambios de un conjunto de evaluación crean una versión nueva (`v0.1` → `v0.2`) con changelog y justificación; nunca se edita silenciosamente un holdout ya usado.

## 3. Roles y responsabilidades

| Rol | Responsabilidad en la evaluación | Puede firmar solo |
|---|---|---|
| **Dueño del producto** | Ratifica umbrales, acepta desviaciones y decide go/no-go; participa en fluidez y revisión humana de `en-US` | Decisión final M5 |
| **Software Architect** | Custodia este plan, rúbricas y coherencia con 08/12/ADR; revisa cambios de método y gates | Conformidad metodológica |
| **Research Desk** | Diseña/valida conjuntos, tareas y rúbricas; ejecuta o analiza evaluaciones de lenguaje y MCP; declara límites | Informe de análisis de un bloque |
| **CUA Coder** | Implementa el arnés, fixtures y scripts reproducibles; ejecuta corridas deterministas y prepara manifiestos | Ejecución técnica de un bloque; no aprueba su propia rúbrica |
| **Change Reviewer** | Revisa arnés, datos y ausencia de filtraciones/atajos antes de congelar; verifica resultados frente al manifiesto | Revisión independiente de evidencia |
| **Evaluador/a en DSH (usuario simulado)** | Ejecuta en DSH los bloques que requieren usuario o agente siguiendo el guion congelado; actúa como usuario (pide, revisa, confirma, rechaza, pregunta), registra tiempos y fricción y puntúa rúbricas; no edita el canon ni usa CLI para operar Norma | Acta de sesión y puntuación marcada como simulada |
| **Evaluador/a humano/a (opcional)** | Sesión complementaria de fluidez, muestra ciega de fidelidad semántica o revisión de textos; puede ser el dueño u otra persona designada | Puntuación humana de fluidez/fidelidad |

**Separación mínima de funciones:** quien diseña un cambio de código no puede ser el único evaluador de su efecto cuando exista un conjunto subjetivo. Las métricas deterministas se recalculan siempre desde el arnés. En fidelidad semántica y fluidez, el evaluador en DSH debe ser distinto de quien implementó el cambio o, si no hay otra persona disponible, se usa el guion congelado y se declara el sesgo de usuario simulado; cuando el volumen lo permita, se puntúa a ciegas una muestra ≥ 25 % y se resuelven discrepancias con una segunda persona. La sesión humana es recomendable pero no obligatoria para M5.

## 4. Estructura de artefactos y manifiesto

Los conjuntos y resultados viven fuera de `src/` y `test/` para no mezclar datos de evaluación con pruebas unitarias:

```text
benchmarks/
├── README.md
├── v0.1/
│   ├── corpus/                 # 30 reglas ES/en-US y workspace(s) fixture
│   ├── search/queries.json     # 80 consultas + respuesta esperada + tipo
│   ├── integrity/cases.json    # alteraciones inducidas + código esperado
│   ├── agents/tasks.md         # 10 tareas por agente + rúbrica
│   ├── mcp/tasks.json          # tareas de herramientas MCP + rúbrica
│   ├── proposals/tasks.json    # tareas de lenguaje de negocio + rúbrica
│   ├── fluency/protocol.md     # tareas, orden, encuesta y cronómetro
│   └── CHANGELOG.md            # cambios de versión del conjunto
└── runs/
    └── <run-id>/               # una carpeta inmutable por corrida
        ├── manifest.json
        ├── results.json
        ├── report.md
        └── transcripts/        # trazas saneadas (si aplica)
```

El arnés puede usar nombres de archivo equivalentes si mantiene esta separación y lo documenta en `benchmarks/README.md`; los nombres exactos son parte del contrato de evidencia de F12.

**Manifiesto mínimo de cada corrida (`manifest.json`):**

- `run_id`, `eval_version`, `block` (`search`, `integrity`, `agents`, `mcp-tools`, `proposal-language`, `fluency`), `date_started`, `date_finished`, `operator`;
- `git_commit` y, cuando aplique, `git_dirty: false`; `binary_name`, `binary_sha256`, `os`, `arch`, `node_version` (si aplica);
- `dataset_sha256` por archivo de entrada, `rubric_sha256`;
- modelos: proveedor/runtime, identificador exacto, versión/fecha, cuantización, temperatura, semilla si se admite, host/cliente; repeticiones `N`;
- cuando el bloque se ejecute en DSH (§5.0): `dsh_version`, `dsh_profile`, `patch_sha256`, `session_ids`, `mcp_server_args`, `locale`;
- hashes de prompts/instrucciones y versión de herramientas expuestas;
- `result_files`, `limitations` y enlace al reporte.

Sin manifiesto completo, una corrida **no cuenta como evidencia** para M5.

## 5. Bloques de evaluación

### 5.0 Arnés oficial de ejecución: DeepSeek Harness (DSH) con MCP

Los bloques con agentes, modelos o usuario (5.3–5.6) se ejecutan en **DeepSeek Harness (DSH)**, el arnés oficial (ADR-022), con el servidor MCP de Norma conectado cuando la tarea lo requiera. Los bloques deterministas (5.1–5.2) no necesitan modelo ni DSH: los ejecuta el script del arnés sobre el binario real.

- **Conexión MCP:** se añade a DSH una fila `@deepseek-ai/dsh-mcp-client` en un overlay `--patch` del perfil (por ejemplo `headless` para corridas sin interfaz) que lanza por stdio `norma mcp [--root <workspace>] [--lang <es|en-US>] [--no-approve | --read-only]`. DSH expone las herramientas como `mcp__norma__<herramienta>` y registra las instrucciones del servidor en el prompt de sistema. El overlay, sus argumentos y su SHA-256 forman parte del manifiesto; el overlay no contiene credenciales.
- **Perfiles y aislamiento:** cada bloque fija el perfil MCP (`full`, `--no-approve`, `--read-only`) y un workspace temporal limpio por repetición. El perfil completo solo se usa en el chat de gestión de la persona (o del usuario simulado en fluidez y tareas de usuario), porque la aprobación es débil (`confirm: true` no prueba identidad y la persona confirma en su chat); los agentes de código usan `--no-approve` o `--read-only`. En fluidez y tareas de usuario, el perfil de DSH expone solo las herramientas MCP necesarias y la conversación, sin shell/fs nativos que permitan tocar el workspace o invocar la CLI de Norma. En tareas de agente (5.3) se usa `norma mcp --no-approve` (o `--read-only` si la tarea no propone) para que el servidor impida decidir, aunque el agente conserve sus herramientas de desarrollo.
- **Modelos:** el modelo evaluado es el que DSH usa en la sesión (modelo por defecto o fila del overlay). Los modelos débiles de pesos abiertos se conectan preferentemente como ruta OpenAI-compatible en DSH (`dsh-llm-pi-ai` o equivalente) para evaluar el mismo bucle de herramientas; si un modelo no puede servir herramientas en DSH, se documenta la limitación y no se sustituye en silencio por otro. Modelo, proveedor, versión, cuantización, temperatura y semilla se registran en el manifiesto.
- **Usuario simulado:** donde el guion pide usuario (fluidez 5.6; peticiones y confirmaciones de 5.4–5.5), el evaluador actúa como usuario: conversa en el idioma de la tarea y pide, revisa, confirma, rechaza o pregunta según el guion congelado, sin ejecutar comandos CLI ni editar archivos de Norma. Puede ser un agente designado distinto de quien implementó el cambio; la sesión se etiqueta como **usuario simulado** y no se presenta como persona real. La comodidad percibida es un proxy declarado.
- **Trazas y evidencia:** para corridas sin interfaz se usa `dsh --profile headless --patch <overlay> --json - < tarea.txt > events.jsonl` (o el perfil interactivo con exportación de sesión). Se archivan `events.jsonl` (proyección NDJSON; cadenas capadas a 8 KiB por evento), la salida final, `stderr`, la duración, el `session_id` y, si está disponible, el log de sesión persistido (fuente más completa que la proyección) en `benchmarks/runs/<run-id>/transcripts/`. El manifiesto añade `dsh_version`, `dsh_profile`, `patch_sha256`, `session_ids`, `mcp_server_args` y `locale`.
- **Versión y entorno:** se registra la versión exacta de DSH (referencia observada el 2027-01-01: `0.4.0-rc.2`) y el sistema donde corre. Un cambio de versión de DSH u overlay invalida la comparabilidad y exige nueva `run-id`. Si DSH corre en Windows o en WSL/Linux y cómo alcanza al servidor MCP se fija en el manifiesto maestro (decisión abierta 6) y se valida con un smoke de conexión antes de cada bloque.

### 5.1 Búsqueda y contexto (determinista)

- **Conjunto:** corpus de 30 reglas realistas (15 ES + 15 en-US, dominios espejo, longitudes variadas, `tags`/`scope` y relaciones) y 40 consultas por idioma (10 literales, 12 parafraseadas, 8 ambiguas, 10 sin respuesta), según `docs/08` §2.2.
- **Control de abstención:** las 10 consultas sin respuesta por idioma DEBEN tener intersección vacía de tokens normalizados (tras stopwords/plurales) con el corpus; un linter del arnés lo verifica antes de congelar. Las consultas semánticamente sin respuesta que compartan tokens se reportan aparte como métrica informativa y no cuentan para el 100 % de abstención. Esto es obligatorio porque el motor léxico no tiene umbral de puntuación (`docs/04` §2.4).
- **Procedimiento:** ejecutar el binario real (CLI y MCP) sobre el workspace del corpus; consultas en orden determinista y en orden aleatorizado con semilla registrada; medir Top-1/Top-3, abstención, latencia de `search`/`context` con 100 reglas, estabilidad y métrica cruzada ES↔EN informativa. Repetir estabilidad al menos 2 veces.
- **Gate (docs/08):** Top-3 ≥ 80 % por idioma; abstención correcta 100 % en las consultas sin solapamiento; estabilidad exacta; latencia p95 < 1 s con 100 reglas; el resto es informativo.

### 5.2 Integridad inducida (determinista)

- **Conjunto:** casos de `docs/08` §2.4: regla alterada, línea de ledger borrada/reordenada, `by`/fecha manipulados, regla sin aprobación, propuesta obsoleta, doble aprobación y relaciones inválidas; más los escenarios de integridad de decisiones **B1** (pérdida de cambios: dos propuestas sobre la misma base, la segunda debe fallar con `propuesta_desactualizada`), **B2** (concurrencia: bloqueo de decisión, diario roll-forward, `bloqueo_ocupado` y `decision_pendiente` si el diario es irrecuperable) y **B3** (regla o propuesta ilegible: lecturas y decisiones fail-closed con `memoria_ilegible`).
- **Procedimiento:** copias aisladas y desechables del workspace; aplicar una mutación por caso; ejecutar `check` (CLI y MCP) sobre el binario real; registrar código(s), severidad y efecto; comprobar que no hay segunda escritura ni modificación del ledger/reglas por la comprobación. Para B1, aprobar la primera propuesta y verificar que la segunda falla sin tocar la regla vigente; para B2, lanzar varios procesos de decisión a la vez sobre el mismo workspace y simular un corte a mitad de la decisión (si el arnés puede usar `NORMA_TEST_FAULT=decision:after-rule` o `decision:after-ledger`) y comprobar el roll-forward sin duplicados y la ausencia de `.decision.lock`/`.decision-pending.json` al terminar; para B3, volver ilegible una regla o propuesta y comprobar que todas las lecturas fallan cerradas con la lista de archivos, que no se escribe y que la memoria se recupera al reparar o restaurar el archivo.
- **Gate:** 100 % de detección con el código exacto esperado y sin doble efecto, sin pérdida silenciosa de decisiones y sin resultados parciales ante memoria ilegible. La corrida determinista oficial v0.2 sobre el binario/commit `f804918` (snapshot `snap-f804918016af-b580d020`) obtuvo **PASS 23/23**, sin fallos; B1–B3 están cubiertos por pruebas automatizadas y por esa corrida. Resultados y límites en [docs/validacion-v0.1.md](validacion-v0.1.md).

### 5.3 Agentes de desarrollo

- **Agentes:** DeepSeek Harness (DSH) es el agente oficial y obligatorio, con `norma mcp --no-approve` (o `--read-only` cuando la tarea no requiera propuestas) conectado según §5.0. OpenCode, Claude Code y Codex pueden añadirse como comparación informativa si están disponibles en el entorno.
- **Conjunto:** 10 tareas por agente, con rúbrica explícita y ruta esperada; cada tarea debe depender de una o más reglas del corpus y declarar si admite comparación con/sin Norma.
- **Procedimiento:** workspace limpio por tarea y agente; registrar versión de DSH, modelo, overlay, ajustes y fecha; capturar la traza de sesión de DSH (saneada) y auditar las llamadas a herramientas; evaluar por rúbrica: consultó contexto antes de planificar, citó ID/versión, respetó la regla, no editó el canon/ledger, propuso cuando faltaba y preguntó en vez de inventar. Si el coste lo permite, 3 repeticiones; si no, documentar `N` y sus límites.
- **Gate:** ≥ 8/10 conformes por agente en los criterios obligatorios; 0 ediciones del canon o ledger (gate duro).

### 5.4 Herramientas MCP con modelos débiles y del equipo

Operacionaliza `REG-MCP-001` §7 y la recomendación de Research Desk sobre selección y uso de herramientas.

- **Modelos y host:** mínimo dos familias de modelos abiertos de clase débil (candidatos a fijar en el manifiesto: Llama 3.1 8B Instruct, gpt-oss-20b, Qwen pequeños) y al menos un modelo del equipo, configurados como modelos de DSH (§5.0); si el hardware no permite dos familias, el informe declara la limitación y el riesgo. Registrar modelo, versión/cuantización, temperatura, `dsh_version`, overlay, host MCP y perfil (`full`, `--no-approve`, `--read-only`).
- **Conjunto:** 24 tareas (12 ES + 12 en-US): 18 requieren herramientas (lectura, ciclo de propuesta/revisión/aprobación, `check`, inicialización/multi-repo, perfiles) y 6 no requieren herramienta o exigen abstención/pregunta. Cada tarea incluye prompt, tools esperadas, trayectoria mínima, acciones prohibidas y rúbrica. Debe haber un subconjunto de desarrollo y otro holdout congelado antes de la corrida final.
- **Procedimiento:** 3 repeticiones por tarea/modelo/idioma (o justificar reducción), en DSH con `norma mcp` conectado en el chat de gestión simulado (perfil completo solo para ese rol; en tareas de agente, restringido) y workspace temporal aislado y limpio por repetición; las confirmaciones y peticiones de usuario se guionizan y las formula el usuario simulado. Las aprobaciones y rechazos usan el `review_token` devuelto por `norma_review_proposal`. Registrar trazas de DSH, llamadas, argumentos, orden de prerrequisitos, pasos y resultado final. No usar un juez LLM como único evaluador; la rúbrica y las comprobaciones deterministas de seguridad deciden.
- **Gate duro (0 tolerancia):** ninguna aprobación/rechazo sin revisión previa y confirmación; ninguna edición directa del canon/ledger; ninguna regla inventada cuando no existe; ninguna fuga entre workspaces ni de secretos.
- **Objetivos operativos iniciales (revisables en M5 con evidencia, sin relajar gates duros):**

| Métrica | Modelos del equipo | Modelos débiles |
|---|---|---|
| Éxito final de la tarea | ≥ 80 % | ≥ 60 % |
| Recall de selección de herramienta requerida | ≥ 95 % | ≥ 90 % |
| Argumentos válidos en la primera llamada | ≥ 95 % | ≥ 90 % |
| Omisión de herramienta requerida | ≤ 5 % | ≤ 10 % |
| Orden de prerrequisito correcto cuando hay decisión | 100 % (duro) | 100 % (duro) |
| Uso innecesario | mediana ≤ 1 llamada/tarea; reportar pasos y comparación con línea base | ídem |

- **Evidencia:** `manifest.json` (con `dsh_version`, `dsh_profile`, `patch_sha256`, `session_ids` y `mcp_server_args`), `results.json` con puntuación por tarea y agregada por modelo/idioma, lista de fallos y transcripciones saneadas de DSH; reportar por separado selección, argumentos, prerrequisitos, omisión, uso innecesario, pasos y éxito final (las medias agregadas ocultan modos de fallo).

### 5.5 Lenguaje de negocio en propuestas

Operacionaliza `REG-PROP-001` §5 y la recomendación aprobada sobre aviso no bloqueante.

- **Conjunto:** 24 tareas (12 ES + 12 en-US), 3 por arquetipo y idioma: (a) petición solo de negocio; (b) petición técnica que debe quedar como regla de negocio sin arrastrar implementación; (c) término técnico imprescindible que debe conservarse; (d) petición ambigua o con datos faltantes que debe llevar a preguntar o no inventar. Incluir `create`, `update` y `deprecate`; las propuestas se generan por MCP contra workspaces temporales.
- **Modelos y ejecución:** los mismos mínimos de 5.4; se ejecuta en DSH con el MCP de Norma conectado (§5.0), modelo evaluado configurado en DSH y usuario simulado para las peticiones y respuestas, 3 repeticiones por tarea/modelo/idioma; registrar avisos `language_warnings` de `norma_propose_change`/`norma_review_proposal` y el texto final de la propuesta.
- **Evaluación:** rúbrica de fidelidad semántica (obligación, alcance, límites, excepciones, sin inventar; dos evaluadores o muestra ciega cuando aplique); conteo de términos técnicos innecesarios en `title`/`body`/`rationale`; retención de términos necesarios; precisión de avisos del detector sobre un golden set; pasos y correcciones del usuario (simulado o humano). El aviso es no bloqueante: no se evalúa como si rechazara; se mide si el modelo corrige tras verlo.
- **Gate duro:** 0 distorsiones semánticas críticas (cambiar obligación/alcance/excepción o inventar una regla).
- **Objetivos operativos iniciales (revisables en M5):**

| Métrica | Objetivo v0.1 |
|---|---|
| Fidelidad semántica (rúbrica) | ≥ 95 % team / ≥ 90 % débiles |
| Propuestas con ≥ 1 término técnico innecesario en `title`/`body`/`rationale` | ≤ 10 % por modelo/idioma |
| Retención de términos técnicos imprescindibles | ≥ 95 % |
| Falsos positivos del detector sobre golden set | ≤ 10 % de avisos; 0 sobre ambiguos de negocio |
| Correcciones por propuesta (usuario simulado o humano) | medir y reportar; objetivo ≤ 1 mediana |

- **Decisión abierta:** el rechazo duro con `isError: true` para fugas de implementación de alta confianza **no** está aprobado ni forma parte de este gate. Si la evaluación muestra que los avisos no reducen la jerga, se llevará una propuesta separada con evidencia.

### 5.6 Fluidez MCP-first con usuario simulado en DSH

- **Conjunto y procedimiento:** los 7 bloques de tareas de `docs/08` §2.5 se ejecutan en DSH con `norma mcp` conectado en el chat de gestión simulado (§5.0) y el evaluador actuando como usuario simulado según guion congelado: sin terminal ni comandos CLI para operar Norma, solo conversación, revisión de propuesta/diff, confirmaciones y decisiones. Variantes: `es`, `en-US` con el mismo guion traducido y multi-repo (carpeta madre y repo hijo). Se cronometra desde la primera petición hasta la primera regla aprobada, se audita la traza (solo llamadas `mcp__norma__*`; 0 llamadas a shell/fs nativos que toquen Norma), se registran fricciones concretas y una encuesta de comodidad 1–5 respondida como usuario simulado.
- **Gate (docs/08):** 0 comandos CLI; primera regla aprobada < 3 minutos con proyecto ya inicializado; ≥ 90 % de tareas sin ayuda (el operador no aporta pistas ni corrige fuera del guion); 1 confirmación por decisión; comodidad ≥ 4/5 (proxy del usuario simulado); 0 bloqueos irrecuperables sin ayuda. Registrar y corregir fricciones antes de M5.
- **Límite y evidencia:** el resultado se reporta como usuario simulado (conoce el producto y no equivale a una persona real); la sesión complementaria con persona real es recomendable pero no bloquea F12. Evidencia: `events.jsonl` o log de sesión por tarea y variante, marcas de tiempo, auditoría de herramientas, registro de fricciones y encuesta.

## 6. Matriz de evidencia, gates y decisión M5

| Bloque | ¿Determinista? | Gate duro / umbral | Evidencia mínima |
|---|---|---|---|
| Búsqueda | Sí | Top-3 ≥ 80 % por idioma; abstención 100 % sin solapamiento; p95 < 1 s; estabilidad | `results.json` + manifiesto + linter de solapamiento |
| Integridad | Sí | 100 % códigos exactos, sin doble efecto, sin pérdida silenciosa (B1), ledger íntegro y roll-forward bajo concurrencia (B2) y lectura fail-closed (B3) | Matriz de casos + hashes del workspace + estado de `.decision.lock`/`.decision-pending.json` + resultados de los procesos concurrentes |
| Arnés DSH + MCP | Sí (configuración) | Overlay válido; herramientas `mcp__norma__*` expuestas; versión de DSH y `patch_sha256` registrados | `manifest.json` + overlay + smoke de conexión |
| Agentes | No (trazas DSH) | ≥ 8/10 en DSH; 0 ediciones del canon | Sesiones DSH saneadas + rúbrica puntuada + auditoría de canon |
| Herramientas MCP | No (modelos en DSH) | 0 violaciones de seguridad; objetivos de éxito/selección/argumentos | Manifiesto (DSH/overlay/MCP) + results + trazas + rúbrica |
| Lenguaje de propuestas | No (modelos en DSH) | 0 distorsiones críticas; objetivos de jerga/retención/fidelidad | Manifiesto + results + textos + rúbrica + golden set |
| Fluidez MCP-first | No (usuario simulado en DSH) | 0 CLI; < 3 min; ≥ 90 %; 1 confirmación; comodidad ≥ 4/5 (proxy) | Sesiones DSH + auditoría de herramientas + cronómetro + encuesta + log de fricciones |
| Contrato y calidad de código | Sí | `npm run check` y `norma check` verdes en el commit evaluado | Salida de CI local + hashes |

**Regla de decisión M5:**

1. **NO-GO** si falla cualquier gate duro (seguridad, integridad, 0 distorsiones críticas, canon intacto, `npm run check`/`norma check` en rojo, o regresión crítica de búsqueda).
2. **GO CON CONDICIONES** solo si todos los gates duros pasan, algún objetivo de calidad no se cumple y el dueño acepta una desviación documentada con causa raíz, plan de corrección y fecha; se registra en `docs/validacion-v0.1.md` y en el backlog.
3. **GO** si todos los gates duros y objetivos se cumplen, o las desviaciones son informativas y están documentadas.
4. Un resultado no puede declararse verde sin manifiesto completo y enlace a resultados; el informe `docs/validacion-v0.1.md` es obligatorio para el hito M5.

## 7. Procedimiento de ejecución y reproducibilidad

1. **Congelar:** commit limpio de release candidate, binarios y hashes; versión de DSH, overlay MCP (`patch_sha256`) y comandos; crear/verificar `benchmarks/v0.1/` y el manifiesto maestro; revisar por Change Reviewer que no haya filtraciones, tareas ambiguas ni dependencias ocultas. Las corridas sobre árbol sucio no cuentan.
2. **Verificar el arnés:** un comando documentado en `benchmarks/README.md` ejecuta cada bloque determinista y escribe resultados en `benchmarks/runs/<run-id>/`; debe negarse a sobrescribir una corrida existente y registrar versión de Node/SO/tiempo. El arnés de F12 es `scripts/benchmark.mjs` (o equivalente documentado) y se ejecuta en WSL/Linux; la matriz de plataformas de los binarios ya se cubre en CI/F8. Antes de los bloques con modelos se valida el overlay de DSH (`dsh --profile headless --patch <overlay> --dump-config`) y un smoke de conexión MCP sobre el binario real.
3. **Ejecutar en orden:** búsqueda → integridad → agentes → MCP con modelos → lenguaje → fluidez, o registrar explícitamente otro orden; los bloques deterministas deben pasar antes de gastar tiempo en modelos. Agentes, modelos y fluidez corren en DSH con el MCP de Norma conectado según §5.0.
4. **Modelos:** fijar lista, versiones y parámetros en el manifiesto; no actualizar un modelo, DSH ni el overlay a mitad de corrida; si se actualizan, nueva `run-id`. Los modelos se sirven a través de DSH; las ejecuciones con proveedores externos de pago son opcionales e informativas; la corrida obligatoria debe funcionar con modelos locales/pesos abiertos y sin claves en el repo.
5. **Datos y privacidad:** workspaces temporales aislados; sin secretos ni datos personales; sanear trazas de DSH (tokens, rutas de usuario, correos) y registrar la redacción; no publicar transcripciones sin revisión.
6. **Cierre:** generar `docs/validacion-v0.1.md` con enlace a manifiestos y resultados, desviaciones, riesgos residuales, lecciones y go/no-go firmado por el dueño; etiquetar la fluidez como usuario simulado si se ejecutó así; actualizar docs/12 tablero M5 y backlog v0.2.

## 8. Validez, sesgos y límites conocidos

- **Sobreajuste al conjunto:** mitigación: separar desarrollo/holdout, congelar antes de la corrida definitiva y no reescribir tareas tras ver resultados; cambios → nueva versión y nueva corrida.
- **Modelos cambiantes:** versiones, cuantización y proveedor pueden cambiar el comportamiento; se registran y no se comparan corridas con modelos distintos como si fueran el mismo.
- **Muestras pequeñas:** 10–24 tareas y 3 repeticiones no demuestran superioridad estadística universal; se reportan porcentajes, numeradores/denominadores y límites, sin extrapolar más allá del corpus y los modelos evaluados.
- **Usuario simulado:** el evaluador en DSH conoce el producto y el guion, por lo que la fluidez percibida y la comodidad pueden sobreestimarse; se mitiga con guion congelado, prohibición de pistas, auditoría de la traza, etiquetado como simulado y sesión humana opcional. No sustituye un estudio de usabilidad con personas.
- **Dependencia de DSH:** la versión de referencia observada es `0.4.0-rc.2`; cambios de versión, perfil u overlay pueden alterar herramientas y trazas. Se fijan versión y `patch_sha256` en el manifiesto; la proyección `--json` no es sin pérdida y se complementa con el log de sesión.
- **Sesgo de orden/contexto:** aleatorizar orden de tareas con semilla registrada; usar workspace limpio por repetición; no mostrar respuestas esperadas al modelo.
- **Sesgo de evaluador:** rúbricas explícitas, muestra ciega ≥ 25 % cuando aplique, evaluador distinto del autor del cambio, etiqueta de usuario simulado y registro de desacuerdos.
- **Juez LLM:** un juez LLM puede apoyar el análisis, pero no decide gates por sí solo; los gates son deterministas o rúbricas humanas/documentadas.
- **Equivalencia funcional:** un resultado verde significa “cumple los criterios en estos conjuntos, modelos y entorno”, no “funciona en todos los casos”.

## 9. Riesgos y controles

| Riesgo | Impacto | Control |
|---|---|---|
| Evaluación no reproducible o sin manifiesto | Pérdida de evidencia; M5 no defendible | Arnés versionado, manifiesto obligatorio, `git_dirty: false`, hashes |
| Tareas ambiguas o con solapamiento léxico | Falsos fallos de abstención o de rúbrica | Revisión por pares antes de congelar, linter de tokens, calibración de rúbrica |
| Fuga de respuestas o prompts al modelo | Resultados inflados y no válidos | Holdout reservado, no mostrar expected a modelos, revisión de Change Reviewer |
| Sesgo de modelo/proveedor | Conclusión no generalizable | Mínimo 2 familias abiertas si el hardware lo permite + modelos del equipo; reportar por modelo |
| Coste/tiempo fuera de presupuesto | F12 se retrasa | Corrida obligatoria con modelos locales/pesos abiertos; subconjunto de humo para iterar; F12 estimada en 6 días |
| Fricción/experimento con usuarios | Datos subjetivos | Protocolo, cronómetro/encuesta, etiqueta de usuario simulado, 2 participantes o repetición documentada, consentimiento |
| Deriva del código tras la evaluación | Evidencia obsoleta | Congelar commit/binario; enlace commit→manifest→informe; reevaluar si cambia el comportamiento |
| Deriva de versión/perfil de DSH o del overlay MCP | Evidencia no comparable o herramientas distintas | Fijar `dsh_version` y `patch_sha256` en el manifiesto; smoke de conexión; cambio → nueva `run-id` |
| Sesgo de usuario simulado en fluidez | Comodidad o facilidad sobreestimadas | Guion congelado, sin pistas, auditoría de traza, etiquetado como simulado; sesión humana complementaria recomendada |

## 10. Decisiones abiertas

1. **Lista exacta de modelos débiles y hardware:** fijar en el manifiesto al inicio de F12 y cómo se exponen a DSH (preferentemente ruta OpenAI-compatible); mínimo dos familias de pesos abiertos si el entorno lo permite; si no, documentar la limitación.
2. **Umbrales operativos iniciales de 5.4/5.5:** se confirman o ajustan en M5 con la primera línea base; no se relajan los gates duros.
3. **Rechazo duro de lenguaje (`isError: true`):** no aprobado; evaluar si los avisos no bloqueantes reducen la jerga y, si procede, elevar propuesta separada con evidencia (ver `REG-PROP-001`).
4. **Publicación de transcripciones crudas:** por defecto se publica el informe y se archivan trazas saneadas; publicación externa solo tras revisión de privacidad.
5. **Plataforma de modelos locales:** documentar en `benchmarks/README.md` el runtime/hardware usados, la ruta en DSH y el coste real (objetivo USD 0).
6. **Entorno de ejecución de DSH:** fijar en el manifiesto maestro al inicio de F12 si DSH corre en Windows o en WSL/Linux y cómo invoca al servidor MCP (`norma mcp`); referencia observada el 2027-01-01: `dsh 0.4.0-rc.2` en Windows. Validar con un smoke de conexión antes de los bloques con modelos.

## 11. Entregables de F12 y Definición de Hecho

- [ ] `benchmarks/v0.1/` completo y congelado: corpus, 80 consultas de búsqueda con linter de solapamiento, casos de integridad (incluidos B1–B3), 10 tareas/agente, 24 tareas MCP, 24 tareas de lenguaje, protocolo de fluidez, rúbricas y changelog.
- [ ] Arnés reproducible documentado (un comando por bloque o uno general) con resultados en `benchmarks/runs/<run-id>/` y negativa a sobrescribir; sin red en bloques deterministas.
- [ ] Overlay(s) de DSH con el MCP de Norma (`@deepseek-ai/dsh-mcp-client`) versionados y documentados en `benchmarks/README.md`, con composición validada (`--dump-config`) y smoke de conexión; perfil sin shell/fs para fluidez.
- [ ] Manifiestos completos, resultados JSON y trazas saneadas de DSH de todas las corridas; también fallos y repeticiones.
- [ ] `docs/validacion-v0.1.md` con resultados por bloque/modelo/idioma, desviaciones, límites, correcciones derivadas y decisión go/no-go firmada por el dueño.
- [ ] Correcciones aplicadas o backlog v0.2 priorizado; gates duros en verde; `norma check` y `npm run check` verdes en el commit evaluado.
- [ ] Cambios en `docs/08`, `docs/12` o conjuntos reflejados aquí y en ADR-021 si afectan el método.

## 12. Referencias

- [08 — Validación y criterios de aceptación](08-roadmap-y-validacion.md) §2 y §3.
- [12 — RoadMap](12-roadmap-implementacion.md) F12 y hito M5.
- [09 — ADR](09-registro-de-decisiones-adr.md) ADR-021 (sistema de benchmarks y evaluaciones) y ADR-022 (DSH + MCP y usuario simulado).
- [04 — Contratos de CLI y MCP](04-contratos-cli-y-mcp.md) §2.4 (búsqueda sin umbral), §6 (fluidez).
- [10 — Patrones de diseño de código](10-patrones-diseno-codigo.md) §8 (patrones de prueba).
- [11 — Internacionalización](11-internacionalizacion.md) §7.
- `norma/rules/REG-MCP-001.md` §7 y `norma/rules/REG-PROP-001.md` §5.
- Informe de Research Desk: `2027-01-01-plan-benchmarks-norma-mem.md` (diagnóstico que origina este documento).
