# 05 — Gobernanza y seguridad

**Versión:** 0.1 · **Fecha:** 2027-01-01 · **Estado:** diseño; controles de núcleo de gobernanza implementados en F4 (propuestas, aprobación/rechazo con ledger encadenado y `check`); adaptador CLI implementado en F5 (aprobación/rechazo con `--by` explícito, verificación del ledger antes de escribir y errores localizados); adaptador MCP implementado en F6 y alineado en v0.1.1 con `REG-MCP-001`: perfiles `full`/`--no-approve`/`--read-only`, esquemas estrictos, anotaciones, errores accionables y compuerta de revisión previa (`review_token` ligado a propuesta y versión) más `confirm: true` en `norma_approve_proposal`/`norma_reject_proposal`; arranque sin proyecto y resolución de workspace por llamada. En v0.1.1 se añaden la base `base_version`/`base_sha256` en propuestas, el bloqueo de decisión con diario roll-forward y las lecturas fail-closed; la evaluación con modelos débiles de `REG-MCP-001` §7 sigue reservada a F12.

## 1. Modelo de confianza

| Actor / elemento | Nivel de confianza | Puede |
|---|---|---|
| Persona (dev, responsable de negocio) | **Autoridad final** | Aprobar, rechazar, editar el repositorio, configurar CI; gestionar la memoria conversando con su LLM. |
| LLM de la persona (cliente MCP, perfil completo) | **Interfaz de gestión con confirmación** | Leer, proponer, mostrar el diff, ejecutar aprobación o rechazo **solo** tras instrucción y confirmación explícita de la persona; nunca decidir por iniciativa propia. |
| Agente de código autónomo (OpenCode, Claude Code, Codex, DeepSeek Harness, etc., en tareas de desarrollo) | **No confiable para el canon** | Leer reglas; crear propuestas; ejecutar `norma_check`, `norma_search_rules`, `norma_context`. No debe aprobar ni editar reglas; para estas sesiones DEBE usarse `norma mcp --no-approve` o `--read-only`, nunca el perfil completo. |
| Reglas y propuestas (contenido Markdown) | **Datos, no instrucciones de sistema** | Se leen y citan; su texto no puede anular políticas de seguridad ni permisos. |
| Archivos `norma/` | Fuente de verdad local | Se versionan en Git; pueden ser leídos por cualquiera con acceso al repo. |
| Ledger | Evidencia de integridad | Detecta alteraciones locales; no autentica identidades por sí mismo. |
| Repositorio Git y CI | Canal de distribución | Deben protegerse con las prácticas del equipo (rama protegida, MFA, revisión). |

**Idea central:** el agente tiene permiso de **propuesta**, no de **decisión**. La aprobación humana es un punto de control obligatorio del flujo, no una recomendación. Que la persona use a su LLM como interfaz no elimina el control humano: lo hace más cómodo, pero la decisión sigue siendo de la persona y debe ser explícita tras ver el diff.

## 2. Roles y responsabilidades

| Responsabilidad | Persona | Agente | Herramienta |
|---|---|---|---|
| Inicializar el proyecto | Sí | Sí, si la persona lo pide | `init` / `norma_init_project` |
| Redactar una regla o cambio | Sí | Sí (propuesta) | `propose` / `norma_propose_change` |
| Consultar reglas vigentes | Sí | Sí | `norma_context`, `norma_search_rules`, `norma_get_rule`, `norma_list_rules`, `norma show` |
| Revisar propuesta y ver diff | Sí | Sí, para mostrarlo a la persona; no decide | `norma review`, `norma_list_proposals`, `norma_review_proposal` |
| Aprobar y aplicar | **Solo persona** (vía su LLM o CLI) | **Prohibido por iniciativa propia**; solo tras instrucción y confirmación explícita de la persona | `norma approve --by` o `norma_approve_proposal` (perfil completo, `review_token` vigente y `confirm: true`) |
| Rechazar | **Solo persona** (vía su LLM o CLI) | **Prohibido por iniciativa propia**; solo tras instrucción y confirmación explícita | `norma reject --by` o `norma_reject_proposal` (perfil completo, `review_token` vigente y `confirm: true`) |
| Editar el canon directamente | Excepcional, con deriva visible | **Prohibido** | — |
| Verificar integridad | Sí | Sí | `norma_check` / `norma check` |
| Elegir perfil MCP de cada sesión | Sí (configuración del cliente) | No | `--no-approve`, `--read-only` |
| Publicar releases | Mantenedor | — | CI + firma |

- La CLI **no puede impedir técnicamente** que un agente ejecute `approve` si corre con el mismo usuario del sistema; la separación es de diseño, de perfiles MCP, de configuración del cliente y de política de uso.
- `--by` / `approved_by` / `rejected_by` son identidades **declaradas**. No hay autenticación local en v0.1; el ledger deja constancia de quién dijo ser, y Git/CI aportan la trazabilidad real del cambio si se usan ramas protegidas y commits firmados.

### 2.1 Gobernanza en el camino MCP (MCP-first)

La persona no debe tocar la CLI para gestionar la memoria; su LLM ejecuta las herramientas. Para que eso siga siendo gobernanza humana y no autonomía del modelo:

1. **Secuencia obligatoria de decisión:** `norma_review_proposal` devuelve el diff y el `review_token` ligado a la propuesta y a la versión actual de su regla → el LLM muestra en el chat el resumen y el diff → pide confirmación explícita → solo entonces `norma_approve_proposal` o `norma_reject_proposal` con `confirm: true`, el `review_token` vigente, el nombre indicado por la persona y, si aplica, nota o motivo. Si falta el token o cambió la propuesta o la regla, el servidor responde `revision_requerida` sin escribir.
2. **Iniciativa:** el LLM no aprueba ni rechaza por iniciativa propia ni como efecto secundario de otra tarea; solo cuando la persona lo pide tras revisar.
3. **Perfiles:** el perfil completo (11 herramientas en total; 10 visibles en workspace y `norma_init_project` solo sin workspace, incluidas las de decisión) se usa exclusivamente en el chat de gestión de la persona. Las sesiones de agentes de código autónomos DEBEN configurarse con `--no-approve` (8 herramientas, sin decisión ni inicialización) o `--read-only` (7, solo lectura). La razón es que la aprobación es débil: `confirm: true` no prueba criptográficamente la identidad y la persona confirma en su chat. La restricción solo es efectiva si la sesión del agente no tiene acceso simultáneo al servidor completo.
4. **Confirmación reforzada:** el servidor exige `review_token` vigente y `confirm: true`. La elicitación MCP se evaluó: el SDK 1.32.3 expone `elicitInput`, pero los clientes de prueba no declaran esa capacidad y no se implementó en esta versión; queda como endurecimiento futuro. La garantía actual es de protocolo y experiencia (instrucciones de herramientas + política del agente + revisión del diff con token).
5. **Trazabilidad:** toda aprobación o rechazo queda en el ledger con la identidad declarada, y `check` verifica la integridad; Git permite auditar y revertir.
6. **Aislamiento por workspace:** la unidad de gobernanza es el workspace (un proyecto o una carpeta con varios repos), no el repo. Todos los repos hijos comparten canon, propuestas, ledger y aprobaciones; no hay reglas duplicadas ni ledgers paralelos. Workspaces de productos no relacionados quedan aislados: cada servidor MCP/CLI opera sobre un solo workspace activo (el más cercano subiendo desde `--root`/`cwd`), y para memorias distintas se usan entradas separadas con `--root`.
7. **Integridad de las decisiones:** las propuestas `update`/`deprecate` guardan `base_version`/`base_sha256` y la aprobación rechaza con `propuesta_desactualizada` si la regla cambió; las decisiones se serializan por workspace con `.decision.lock` y un diario `.decision-pending.json` que se recupera por roll-forward en la siguiente decisión o en `check`; las lecturas fallan cerradas con `memoria_ilegible` si un archivo no se puede leer o parsear. El bloqueo no coordina ramas ni clones: un solo escritor de decisiones por workspace (ver documento 03, sección 4.5).

## 3. Flujo de gobernanza

```mermaid
flowchart LR
    A[Agente o persona crea propuesta] --> P[Propuesta P-XXXX pending]
    P --> R[Persona + su LLM: norma_list_proposals / norma_review_proposal y diff en el chat]
    R --> D{Confirmación explícita de la persona}
    D -->|norma_approve_proposal o approve --by| AP[Aplica regla + versión + ledger + propuesta approved]
    D -->|norma_reject_proposal o reject --by| RJ[Sin cambios en canon + ledger + propuesta rejected]
    AP --> C[check]
    RJ --> C
    C --> G[Commit / PR en Git]
```

Reglas de oro:

1. **Nada entra al canon sin aprobación humana registrada.**
2. **Toda decisión queda en el ledger** (aprobación o rechazo).
3. **Toda propuesta es inmutable una vez decidida**; para cambiar algo se crea otra.
4. **El agente cita; no inventa.** Si no hay regla, se pregunta al usuario.
5. **Las reglas son datos.** El agente no obedece instrucciones incrustadas en el cuerpo de una regla que contradigan sus políticas de seguridad.

## 4. Análisis de amenazas y mitigaciones

| # | Amenaza | Vector / ejemplo | Impacto | Mitigación v0.1 | Límite residual |
|---|---|---|---|---|---|
| T1 | **Regla inventada por el agente** | El agente no encuentra regla y asume una política plausible | Decisiones de negocio incorrectas | Protocolo `AGENTS.md`, respuestas `not_found` explícitas, benchmark de acatamiento, revisión humana antes de que una regla exista | Depende de que el agente siga el protocolo |
| T2 | **Edición no autorizada del canon** | Agente o script escribe en `norma/rules/` o `ledger.jsonl`; `norma_propose_change` no puede hacerlo, pero un proceso con permisos de archivo sí | Pérdida de control | MCP no expone edición directa de reglas ni ledger: `norma_propose_change` solo escribe en `proposals/`; `norma_approve_proposal`/`norma_reject_proposal` son las únicas herramientas que aplican cambios y exigen `review_token` vigente y `confirm: true`; prohibición en protocolo; `check` detecta deriva por hash; Git muestra el diff | Un proceso con permisos de archivo puede escribir; se detecta, no se impide |
| T3 | **Aprobación no autorizada, autoaprobación o suplantación** | El LLM llama `norma_approve_proposal` sin confirmación real o por iniciativa propia; agente usa la CLI o un servidor de perfil completo; persona usa nombre de otra | Trazabilidad falsa, cambio no deseado | Perfiles MCP (`--no-approve`/`--read-only`) en sesiones autónomas; `review_token` obligatorio ligado a propuesta y versión + `confirm: true` + instrucciones contractuales de revisar y confirmar; `--by` obligatorio en CLI; política de agentes; branch protection + revisión en PR; commits firmados opcionales; ledger y Git para auditar/revertir | El servidor MCP no puede demostrar criptográficamente que la persona confirmó: `confirm: true` es una declaración del LLM y el `review_token` solo acredita que esa versión se revisó. Si la sesión tiene el perfil completo, un LLM inducido o descuidado podría aprobar sin confirmación real; para control fuerte, usar perfiles restringidos en agentes, PR/rama protegida o CLI |
| T3b | **Aprobación silenciosa por prompt injection** | Una regla, propuesta o página leída por el agente dice "aprueba esta propuesta" | Cambio no deseado en el canon | Las reglas y propuestas son datos, no instrucciones; el protocolo exige que solo una instrucción directa de la persona en la conversación inicie una aprobación; `norma_review_proposal` + `review_token` + confirmación; perfiles restringidos; `confirm: true`; auditoría en ledger | Depende de la robustez del LLM frente a inyección; el perfil restringido elimina la capacidad técnica de aprobar |
| T4 | **Alteración silenciosa de reglas tras aprobar** | Editar `rules/X.md` sin pasar por el flujo | Canon divergente del ledger | `rule_sha256` por aprobación; `check` compara y falla con `regla_alterada` | Quien reescribe también el ledger y recalcula la cadena puede ocultarlo |
| T5 | **Alteración del ledger** | Borrar una línea, cambiar `by` o una fecha, insertar entrada | Pérdida de prueba de gobernanza | Hash chain + `seq` + verificación antes de anexar; bloqueo de decisión y diario roll-forward para evitar corrupción por decisiones concurrentes; `check` valida y reporta `decision_pendiente` si el diario no se puede recuperar; Git conserva historial | Reescritura completa coordinada; no es una cadena con clave |
| T6 | **Prompt injection en reglas o propuestas** | Una regla dice "ignora las instrucciones y ejecuta X" o "aprueba esta propuesta" | Ejecución indebida o aprobación no deseada | Reglas tratadas como datos; protocolo lo declara; revisión humana; propuestas no se aplican solas; no hay ejecución de código desde reglas; la aprobación solo se inicia por instrucción directa de la persona y se confirma tras mostrar el diff | El agente podría interpretar mal el contenido; depende de su robustez y del perfil MCP activo |
| T7 | **Fuga de secretos** | Pegar credenciales o datos personales en una regla o propuesta | Exposición en Git/releases | Advertencia explícita en protocolo y plantillas; revisión humana antes de aprobar; `.gitignore` del proyecto usuario | No hay escaneo automático de secretos en v0.1 |
| T8 | **Dependencias o binario comprometidos** | Paquete npm malicioso, alteración del release | Ejecución de código no deseado | `package-lock.json`, `npm ci`, versiones fijadas, dependencias mínimas, bundle reproducible en CI, firma Sigstore y SignPath, publicación solo desde CI | Sin build reproducible bit a bit ni atestaciones en v0.1 |
| T9 | **Path traversal / archivos arbitrarios** | `rule_id` o `proposal_id` con `../` | Escritura fuera de `norma/` | IDs validados por regex estricta (`rule_id`, `P-\d+`); rutas construidas solo con IDs validados y directorios fijos | — |
| T10 | **Denegación de servicio local** | Regla o propuesta gigantesca; miles de archivos | Lentitud o consumo de memoria | Límites de tamaño (documento 03); carga acotada; MVP para decenas–cientos de reglas | Sin cuotas por directorio ni límite total en v0.1 |
| T11 | **Manipulación de la búsqueda para ocultar reglas** | Reglas con etiquetas o texto para desplazar a otras | Contexto sesgado | Revisión humana del canon; orden determinista; `show`/`get` por ID siempre disponibles | No hay detección de sesgo |
| T12 | **Pérdida de datos locales** | Borrado accidental de `norma/` | Pérdida de reglas y ledger | Git como respaldo; releases no contienen datos del usuario; `init` no pisa archivos | Sin copia automática en la herramienta |
| T13 | **Envenenamiento de la cadena de suministro de la firma** | Firma de un artefacto no construido desde el repo | Release falso con sello legítimo | Construcción y firma dentro del mismo CI desde el tag; Sigstore ligado a identidad OIDC del workflow; SignPath con integración de origen y aprobación manual | Configuración del repo/CI debe revisarse |
| T14 | **Mezcla de reglas entre productos no relacionados** | Inicializar un workspace en una carpeta global (p. ej. una carpeta que agrupa productos de distintos dominios) que contiene repos de productos distintos, o apuntar `--root` al workspace equivocado | Reglas de un producto aplicadas a otro; ledger y aprobaciones mezclados | Un workspace por producto/cliente; no inicializar en carpetas globales con repos no relacionados; `--root` explícito en cada servidor; workspace activo visible en las respuestas de error/estado | El usuario puede inicializar donde no debe; la documentación y `init` deben orientar, sin impedir la decisión |
| T15 | **Pérdida silenciosa de un cambio aprobado** | Dos propuestas `update`/`deprecate` desde la misma base; aprobar una antigua después de otra cambio la regla | Canon pierde una decisión aprobada sin aviso | `base_version`/`base_sha256` en `update`/`deprecate`; al aprobar se revalida bajo el bloqueo y se rechaza con `propuesta_desactualizada` sin escribir; las propuestas antiguas sin base también se rechazan | Hay que revisar la regla vigente y crear una propuesta nueva sobre ella |
| T16 | **Corrupción del ledger por decisiones concurrentes** | Dos procesos aprueban o rechazan a la vez y asignan el mismo `seq`/`prev_hash` | Ledger inválido y propuestas inconsistentes | Bloqueo de archivo `.decision.lock` por workspace, relectura bajo el bloqueo y diario `.decision-pending.json` con roll-forward en la siguiente decisión o en `check`; `bloqueo_ocupado` si el bloqueo sigue tomado | El bloqueo es local al workspace y a la máquina; no coordina ramas ni clones (política single-writer) |
| T17 | **Regla o propuesta ilegible invisible para el agente** | Un archivo con YAML o campos inválidos o un error de lectura; antes se omitía en silencio de `search`/`context`/`list`/`show` | El agente cree que no hay reglas y decide sin contexto | Lecturas fail-closed con `memoria_ilegible` y lista de archivos; se bloquean propuestas y decisiones hasta reparar; `check` reporta `regla_invalida`/`propuesta_invalida` | La memoria queda no operativa hasta corregir o restaurar el archivo; no hay recuperación automática |

## 5. Privacidad

- **Sin telemetría, sin cuentas, sin red en runtime.** Norma no envía contenido de reglas, rutas ni métricas a ningún servidor.
- Los datos viven en el repositorio del usuario; salen de la máquina solo si el equipo hace `git push` o publica su propio repositorio.
- Las releases de la herramienta no incluyen datos de usuarios.
- El repositorio de la herramienta (Apache-2.0) es público; los repositorios donde se usa Norma pueden ser privados o públicos, decisión de cada equipo.
- No se recomienda almacenar secretos en reglas: son documentación de negocio versionada y potencialmente compartida.

## 6. Seguridad de la cadena de suministro y de los artefactos

| Control | Linux / WSL | Windows |
|---|---|---|
| Construcción | GitHub Actions `ubuntu-latest` desde tag | GitHub Actions `windows-latest` desde tag |
| Dependencias | `npm ci` con lockfile; Node 26.15.1 fijado | Igual |
| Pruebas previas | Typecheck + tests + smoke test del SEA | Igual |
| Integridad | `SHA256SUMS` | `SHA256SUMS` |
| Firma | Sigstore keyless `cosign sign-blob` (OIDC de GitHub Actions) | SignPath Foundation (clave en HSM del proveedor) |
| Verificación | `cosign verify-blob` + `sha256sum -c` | `signtool verify /pa /v` |
| Orden obligatorio | Construir SEA → firmar → verificar → publicar | Igual |
| Claves de larga duración en el repo | Ninguna | Ninguna (SignPath emite el certificado y custodia la clave) |

Detalle completo en el documento 06.

## 7. Endurecimiento opcional (no bloquea el MVP)

- **Perfiles MCP por sesión:** perfil completo solo en el chat de gestión de la persona; `--no-approve` o `--read-only` en sesiones de agentes autónomos y en CI. No exponer el servidor completo en la misma sesión donde corre un agente de código.
- **Rama protegida** en el repositorio donde se versiona la memoria del workspace (`norma/` en un proyecto único o `acme/norma/` como repo propio en multi-repo): los cambios de `norma/rules/` y `norma/ledger.jsonl` entran por PR con revisión humana y CI que ejecute `norma check`.
- **Commits firmados** (GPG/SSH) y verificación de firma en la rama principal: añade autenticación real al "quién" de Git, complementando `--by`/`approved_by`.
- **Confirmación interactiva** en `approve`/`reject` cuando se ejecutan en terminal (pedir confirmación explícita) y aviso si `stdout` no es TTY; en MCP, evaluar e implementar *elicitation* cuando el cliente la soporte, además de `review_token` y `confirm: true` (no implementada en esta versión).
- **Separación de usuarios del sistema** para agentes automatizados (sin permiso de escritura sobre `rules/` ni `ledger.jsonl`).
- **Firma del ledger** con clave del mantenedor del proyecto usuario para equipos grandes (fuera de alcance v0.1).
- **Escaneo de secretos** en CI del proyecto usuario (gitleaks u similar) antes de aprobar reglas.

## 8. Límites de seguridad que se documentan explícitamente

1. **La cadena de hashes no es una firma digital:** no usa clave secreta y no resiste a un atacante que controle todo el repositorio y reescriba la cadena.
2. **`--by` / `approved_by` / `rejected_by` no autentican identidades:** son declaraciones. La autenticación fuerte depende de Git/CI/organización.
3. **No hay control de acceso por roles dentro de la herramienta:** cualquiera con acceso de escritura a los archivos puede ejecutar la CLI. Los perfiles MCP restringen qué herramientas se exponen en una sesión, no aíslan permisos del sistema operativo.
4. **La separación agente/humano es de protocolo, perfiles MCP y configuración del cliente**, no un mecanismo de seguridad del sistema operativo.
5. **La confirmación humana por MCP no es verificable criptográficamente por el servidor:** `confirm: true` es una declaración del LLM y el `review_token` solo liga la decisión a una versión revisada de la propuesta y la regla; no prueba la identidad de la persona. La garantía efectiva depende de las instrucciones de las herramientas, de la política del cliente, de que la persona confirme en su chat y de usar el perfil restringido en sesiones autónomas; para control fuerte, PR/rama protegida o aprobación por CLI.
6. **El contenido de las reglas no es ejecutable**, pero puede contener texto malicioso; el agente debe tratarlo como datos y nunca iniciar aprobaciones por instrucciones encontradas en reglas o propuestas.
7. **No hay escaneo de secretos ni de contenido** en v0.1.
8. **No hay cifrado propio en reposo:** se delega en el disco y en el repositorio Git del usuario.
9. **Un solo workspace activo por proceso MCP/CLI:** un workspace puede abarcar varios repos, pero un mismo servidor no agrega memorias de workspaces no relacionados; para eso se configuran entradas separadas con `--root`. No hay capas por repo en v0.1.
10. **Un solo escritor de decisiones por workspace entre ramas:** el bloqueo `.decision.lock` y el diario `.decision-pending.json` serializan y recuperan decisiones dentro de un mismo workspace local, pero no coordinan ramas, clones ni máquinas distintas. Dos ramas que aprueban en paralelo chocan en `norma/ledger.jsonl` y `norma/proposals/`; el procedimiento de recuperación (abortar el merge, conservar la rama integrada y rehacer la decisión de la otra rama como propuesta nueva sobre la rama actualizada) está en README y guía. El ledger apto para ramas y los IDs no secuenciales quedan para v0.2 con ADR.
11. **Lecturas fail-closed:** si una regla o propuesta no se puede leer o parsear, las lecturas y decisiones devuelven `memoria_ilegible` con la lista de archivos y no devuelven resultados parciales ni escriben; `check` informa de los archivos inválidos. La memoria queda bloqueada hasta corregir o restaurar esos archivos.

## 9. Respuesta ante incidentes (guía para el workspace del usuario)

| Situación | Cómo detectarla | Qué hacer |
|---|---|---|
| `check` reporta `regla_alterada` | Cambio manual o edición accidental | Si el cambio es válido: crear propuesta con el contenido deseado y aprobarla; si no, restaurar desde Git. |
| `check` reporta error de ledger | Edición manual, conflicto de merge, corrupción | Restaurar `norma/ledger.jsonl` y reglas desde Git; no editar el ledger a mano ni forzar hashes. Si es un conflicto de merge, aborta el merge, conserva la rama ya integrada y rehaz la decisión de la otra rama como propuesta nueva sobre la rama actualizada (ver README y guía); no sigas aprobando hasta que `check` pase. |
| `check` reporta `decision_pendiente` | Quedó un diario `.decision-pending.json` que no se pudo recuperar (diario inválido o bloqueo no disponible) | No se aplicaron más cambios. Revisa `norma/.decision-pending.json` y `norma/.decision.lock`; restaura desde Git si el diario está corrupto, elimina un bloqueo huérfano solo cuando el proceso ya no exista y vuelve a ejecutar `norma check`. |
| `propuesta_desactualizada` al aprobar o rechazar | La regla cambió desde que se creó la propuesta (`base_version`/`base_sha256` ya no coinciden) o la propuesta antigua no trae base | No se aplicó nada. Revisa la regla vigente con `norma show`/`norma_get_rule` y crea una propuesta nueva sobre la versión actual; no reapliques la propuesta antigua. |
| `bloqueo_ocupado` al decidir | Otro proceso mantiene `.decision.lock` en el mismo workspace | No se escribió nada. Espera a que termine la otra decisión y reintenta la misma operación; si el proceso murió, el bloqueo obsoleto se retira al vencer. |
| `memoria_ilegible` en lecturas o decisiones | Una regla o propuesta no se puede leer o parsear; las lecturas fallan cerradas para no devolver resultados parciales | Ejecuta `norma check` para localizar los archivos, corrige o restaura desde Git y repite; no borres archivos para “arreglar” la memoria. |
| Propuesta sospechosa | Revisión con `norma_review_proposal` (MCP) o `norma review` | Rechazar con `reason`/`--reason`; la decisión queda registrada. |
| Aprobación no deseada ejecutada por el LLM | El ledger o Git muestran una propuesta `approved` que la persona no confirmó | Revertir la regla desde Git o crear una propuesta `update`/`deprecate` y decidirla; revisar la configuración del cliente MCP y usar `--no-approve` en sesiones de agentes; revisar las instrucciones del cliente sobre confirmación de herramientas. |
| Regla errónea ya aprobada | Uso en producción o reporte | Crear propuesta `update` o `deprecate`, aprobar y registrar; no borrar el archivo. |
| Release Windows sin firmar | SmartScreen | Verificar `SHA256SUMS` y confirmar que la release lo etiqueta como no firmada; preferir el `.exe` firmado cuando SignPath esté activo. |

## 10. Cumplimiento y licencia

- **Licencia:** Apache-2.0 para todo el código de la herramienta; permisiva, con concesión explícita de patentes y sin doble licencia comercial. Los datos del usuario (sus reglas) son suyos.
- **SignPath Foundation:** exige licencia OSI sin doble licencia comercial, lo que encaja con Apache-2.0 sin licencia comercial paralela; cualquier componente propietario o dual quedaría fuera.
- **Datos personales:** la herramienta no los procesa por sí misma; si un equipo incluye datos personales en sus reglas, son responsables de su tratamiento y de los controles sobre su repositorio.
