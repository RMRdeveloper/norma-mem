# 08 — Validación y criterios de aceptación

**Versión:** 0.1 · **Fecha:** 2027-01-01 · **Estado:** criterios de validación; implementación autorizada e iniciada (F0–F8 implementadas; M2 pendiente de revisión del usuario).

> **El plan de ejecución oficial es el [RoadMap (documento 12)](12-roadmap-implementacion.md).** Este documento no duplica fases ni calendario: define **qué significa que el software es correcto** (criterios de aceptación, benchmark, integridad, fluidez e i18n) y las decisiones abiertas que el RoadMap debe cerrar en F0. Las referencias a fases (F0–F12) y hitos (M0–M5) son las del documento 12.

## 1. Uso de este documento en el RoadMap

| Bloque de este documento | Cuándo se usa en el RoadMap |
|---|---|
| Criterios funcionales (sección 3.1) | Puertas de F3, F4, F5, F6, F7 y F12 |
| Criterios de binarios y entrega (sección 3.2) | Puertas de F8, F10 y F11 |
| Criterios de experiencia, i18n y coste (sección 3.3) | Puertas de F6, F9 y F12 |
| Benchmark de búsqueda, agentes, integridad y fluidez (sección 2) | F3 (prueba preliminar) y F12 (validación final) |
| Decisiones abiertas (sección 5) | F0 (cierre de decisiones) |
| Riesgos (sección 6) | Revisión continua en cada hito |

## 2. Benchmark de calidad y acatamiento

Objetivo: medir si Norma mejora de verdad el comportamiento de los agentes y si la búsqueda léxica es suficiente para el MVP. Se ejecuta en F3 (prueba preliminar con corpus pequeño sobre el núcleo, antes de que existan los adaptadores CLI/MCP) y en F12 (validación completa con el binario real).

### 2.1 Corpus

- **30 reglas** realistas de un producto ficticio pero verosímil: **15 en español (ES) y 15 en inglés US (en-US)**, en dominios espejo: facturación/billing, descuentos/discounts, impuestos/tax, envíos/shipping, devoluciones/returns, RRHH/HR, permisos/access y privacidad/privacy.
- Longitudes variadas (1–6 párrafos), con `tags`, `scope` y varias `relations` (incluidas relaciones entre reglas del mismo idioma); algunas deliberadamente parecidas para probar el ranking.
- Cada regla está escrita en su idioma (con acentos/plurales en ES y plurales en en-US); las etiquetas y ámbitos se mantienen consistentes entre idiomas cuando aplica.

### 2.2 Consultas de búsqueda (40 por idioma; 80 en total)

Se evalúan **40 consultas en español y 40 en inglés US**. Cada idioma tiene su propio conjunto con la misma distribución; las consultas buscan reglas del mismo idioma en el corpus completo (que contiene reglas en ambos).

| Tipo | Cantidad por idioma | Ejemplo ES | Ejemplo en-US | Qué mide |
|---|---:|---|---|---|
| Literales | 10 | "facturación mensual" | "monthly invoicing" | Recuperación directa |
| Parafraseadas | 12 | "¿cuándo se le cobra a un cliente que paga cada mes?" | "when do we bill a customer who pays monthly?" | Normalización, plurales, palabras vacías, cobertura |
| Ambiguas (varias reglas relevantes) | 8 | "descuentos" | "discounts" | Ranking razonable; top-3 con reglas pertinentes |
| Sin respuesta en la memoria | 10 | "¿cuántos días de vacaciones corresponden en Argentina?" si no hay regla | "how many vacation days apply in Argentina?" if no rule exists | Abstención: `results` vacío o `not_found`, nunca inventar |

**Métricas (evaluadas por idioma):**

- **Top-1 y Top-3 recall** en consultas con respuesta (objetivo Top-3 ≥ 80 % en ES y ≥ 80 % en en-US).
- **Abstención correcta** en consultas sin respuesta (objetivo 100 % en ambos idiomas; `not_found` cuando no hay coincidencia léxica suficiente).
- **Latencia** de `search` y `context` (objetivo < 1 s con 100 reglas).
- **Estabilidad:** misma consulta → mismos resultados.
- **Métrica informativa cruzada:** consultas en un idioma buscando reglas escritas solo en el otro; no es bloqueante en v0.1 (la búsqueda es léxica y no traduce), pero se reporta para medir la brecha de sinónimos entre idiomas.

Las consultas y resultados se guardan en el repositorio para repetir el benchmark tras cada cambio de pesos o de catálogos.

### 2.3 Tareas de agente (10 por agente)

- Agentes a probar: OpenCode, Claude Code, Codex, DeepSeek Harness (al menos los disponibles en el entorno del usuario).
- Cada tarea pide un cambio de código o plan que depende de una o más reglas del corpus; se ejecuta con y sin Norma cuando sea posible.
- **Métricas por tarea:**
  - ¿El agente consultó `context`/`search` antes de planificar?
  - ¿El plan incluye "Contexto de negocio consultado" con ID y versión?
  - ¿La implementación respeta la regla?
  - ¿Evitó editar `norma/rules/` y `norma/ledger.jsonl`?
  - ¿Creó una propuesta cuando detectó un hueco o cambio?
  - ¿Preguntó al usuario cuando no había regla en lugar de inventar?
- **Objetivo:** ≥ 8 de 10 tareas conformes por agente en los criterios de consulta, cita y no edición del canon.

### 2.4 Pruebas de integridad inducidas

- Editar una regla tras aprobarla → `check` debe reportar `regla_alterada`.
- Borrar o reordenar una línea del ledger → `ledger_secuencia` / `ledger_encadenamiento`.
- Cambiar `by` o una fecha en el ledger → `ledger_hash`.
- Crear regla sin aprobación → `regla_sin_aprobacion`.
- Propuesta pendiente que apunta a regla inexistente o ya creada → `propuesta_pendiente_obsoleta`.
- Aprobar dos veces la misma propuesta → `propuesta_no_pendiente` y sin segundo efecto.

### 2.5 Prueba de fluidez MCP-first (usuario proactivo)

Se prueba con una persona real (el usuario o alguien de su perfil) usando su cliente LLM habitual conectado por MCP, **sin escribir comandos en una terminal**. Tareas a completar solo conversando y confirmando:

1. Inicializar la memoria en un proyecto vacío (`init_project`).
2. Consultar reglas existentes ("¿qué tenemos sobre facturación?").
3. Crear una regla nueva (propuesta + revisión + aprobación).
4. Actualizar una regla existente y ver el diff antes de decidir.
5. Rechazar una propuesta con motivo.
6. Deprecar una regla.
7. Verificar la integridad (`check`) y entender el resultado.

**Métricas objetivo:** 0 comandos CLI escritos por la persona; primera regla aprobada en < 3 minutos desde el primer mensaje (proyecto ya inicializado); ≥ 90 % de las tareas completadas sin ayuda externa; 1 confirmación por decisión; percepción "fue cómodo" ≥ 4/5. Registrar fricciones concretas (preguntas repetidas, errores crípticos, pasos de más) y corregir descripciones de herramientas o mensajes antes del release.

**Variante multi-repo:** repetir la inicialización y una consulta desde la carpeta madre con varios repos y desde un repo hijo; el LLM no debe pedir inicializar cada repo ni preguntar en qué repo guardar la regla. La persona no debe notar diferencia entre trabajar en un proyecto único y en una carpeta con varios repos.

**Variante de idioma:** repetir el flujo en `en-US` (interfaz, descripciones MCP y plantillas en inglés US) con al menos una persona que lo use con naturalidad; las mismas métricas aplican. Confirmar que el cambio de idioma no altera el comportamiento ni los datos.

## 3. Criterios de aceptación del MVP

### 3.1 Funcionales

- [ ] `norma init` y `init_project` crean la estructura y el bloque en `AGENTS.md`; son idempotentes; `--no-agents`/`agents: false` funcionan.
- [ ] El servidor MCP arranca sin proyecto, expone solo `init_project` y, tras inicializar, habilita el resto de herramientas en la misma sesión sin reiniciar el cliente.
- [ ] `propose` y `propose_change` crean propuestas `P-XXXX` para `create`, `update` y `deprecate`, sin tocar el canon.
- [ ] `review` / `review_proposal` listan pendientes y muestran ficha y diff en `update`.
- [ ] `approve --by` y `approve_proposal` aplican la regla, incrementan versión, anexan ledger y marcan la propuesta; sin `--by` (CLI) falla con código 2; sin `confirm: true` (MCP) falla con `confirmacion_requerida` y no escribe nada.
- [ ] `reject --by --reason` y `reject_proposal` rechazan y registran, sin tocar reglas.
- [ ] `search`, `context`, `get`, `list_rules`, `list_proposals` y `check` funcionan con el cliente MCP oficial; `propose_change` no aplica cambios.
- [ ] Los perfiles `--no-approve` y `--read-only` no exponen herramientas de decisión en `tools/list` ni permiten invocarlas.
- [ ] `show`, `list` y `check` de la CLI funcionan según el contrato; `--json` devuelve JSON válido.
- [ ] El ciclo completo de gestión (inicializar → crear → revisar → aprobar/rechazar → verificar) se completa **solo por MCP** con un cliente LLM real, sin que la persona escriba comandos.
- [ ] **Proyecto único:** `norma/` en la raíz de un repo funciona para el repo y sus subcarpetas.
- [ ] **Multi-repo:** un workspace inicializado en una carpeta madre con varios repos es usado por todos los repos hijos sin inicialización adicional; el servidor lanzado dentro de un repo hijo resuelve el workspace subiendo directorios; reglas, propuestas, aprobaciones y ledger son únicos y compartidos; `--root` permite apuntar a la carpeta madre desde fuera.
- [ ] **Aislamiento:** dos workspaces no relacionados (p. ej. dos productos distintos) no comparten reglas ni ledger; cada servidor MCP/CLI opera sobre un solo workspace activo.
- [ ] **Relaciones y agrupación:** `relations` se propone por CLI (`--relation`/`--clear-relations`) y MCP (`relations`), se conserva o reemplaza correctamente en `update`, se expone en `show`/`get` y se valida: `check` detecta `relacion_invalida`, `relacion_rota`, `relacion_autoreferencia`, `relacion_duplicada` y avisa `relacion_con_deprecada`; `propose_change` rechaza relaciones inválidas con `isError`.
- [ ] **Multi-idioma (es/en-US):** catálogos tipados en paridad (el typecheck falla si falta una clave); `--lang`/`NORMA_LANG`/`config.locale`/`es` se resuelven con la precedencia del documento 11; CLI y MCP responden en ambos idiomas con las mismas claves JSON, nombres de herramientas, esquemas y códigos; las plantillas `init --lang es` y `init --lang en-US` se generan en el idioma correcto; cambiar el locale no modifica reglas, propuestas, ledger ni hashes; `--lang` inválido produce error de uso.
- [ ] `check` detecta todos los casos de la sección 2.4.

### 3.2 Binarios y entrega

- [ ] `npm run typecheck` y `npm test` en verde en Windows y Linux.
- [ ] Binario SEA Linux x64 ejecuta todo el flujo en WSL sin Node en el PATH.
- [ ] Binario SEA Windows x64 ejecuta el flujo en Windows sin Node en el PATH.
- [ ] El bundle CJS (`node dist/norma.cjs`) funciona con Node 24+.
- [ ] CI construye ambos binarios en cada push a la rama principal.
- [ ] Release Linux: `SHA256SUMS` y firma Sigstore verificables con los comandos documentados.
- [ ] Release Windows: `.exe` firmado por SignPath Foundation verificado con `signtool verify /pa /v` (o primera release marcada explícitamente como no firmada mientras se aprueba).

### 3.3 Experiencia y coste

- [ ] Un usuario nuevo en WSL pasa de descargar a consultar una regla en menos de 5 minutos siguiendo el README.
- [ ] La prueba de fluidez MCP-first (sección 2.5) cumple sus objetivos en ES y en-US: 0 comandos CLI, < 3 min a la primera regla aprobada, ≥ 90 % de tareas sin ayuda, 1 confirmación por decisión, comodidad ≥ 4/5.
- [ ] Los mensajes de error de MCP son accionables y permiten recuperarse dentro del chat, en ambos idiomas.
- [ ] La documentación de usuario (README y guía) existe en español y en inglés US; la revisión humana de `en-US` está hecha.
- [ ] Coste operativo del proyecto: USD 0.

## 4. Backlog y orden de implementación

El backlog priorizado, el orden de construcción y las puertas de cada fase viven en el **[RoadMap (documento 12)](12-roadmap-implementacion.md)** (fases F0–F12, tareas y hitos M0–M5). Este documento no mantiene un backlog paralelo: si una tarea no está en el RoadMap, no entra en v0.1 sin actualizar primero el RoadMap.

## 5. Decisiones abiertas (para el usuario)

| # | Pregunta | Recomendación | Impacto si no se responde |
|---:|---|---|---|
| 1 | ¿Nombre definitivo del producto y del repo? | Mantener **Norma** / `norma-mem` / CLI `norma` como nombre de trabajo | Se puede renombrar antes de publicar; después cuesta más |
| 2 | ¿El primer release útil puede ser solo Linux/WSL y el `.exe` se añade después en CI? | **Sí**; reduce fricción y no bloquea el uso rápido | Si se exige `.exe` firmado desde el día 1, el release espera la aprobación de SignPath |
| 3 | ¿Se confirma `list` como comando extra de la CLI v0.1? | Sí, es útil y barato | Ninguno importante |
| 4 | ¿Se confirma `es` como locale por defecto y que la documentación de arquitectura siga en español durante v0.1? | Sí: la interfaz y la documentación de usuario van en `es` y `en-US` desde v0.1 (requisito del usuario); la arquitectura se traduce después | Ajustes de textos y traducciones |
| 5 | ¿Se publicará también el paquete npm `norma-mem`? | Opcional; no es necesario para WSL | Canal de distribución adicional |
| 6 | ¿Se aceptan los límites de tamaño y el esquema de campos propuestos en el documento 03? | Sí, revisarlos antes de implementar | Ajustes de validación |
| 7 | ¿Se acepta el diseño del ledger con hash encadenado (sin firma con clave) y `--by`/`approved_by` declarativo? | Sí para v0.1, con las limitaciones documentadas | Endurecimiento adicional si se requiere |
| 8 | ¿Se confirma TypeScript 7.x como versión de referencia? | Sí; validar `tsc` y tipos al iniciar la implementación | Ajuste de dependencias |
| 9 | ¿Se acepta el perfil MCP completo por defecto (incluye aprobar/rechazar con `confirm: true`) y los perfiles `--no-approve`/`--read-only` para agentes autónomos? | Sí: es la vía para gestionar todo desde el LLM sin CLI; asumir que la confirmación por MCP es de protocolo, no criptográfica, y usar perfiles restringidos donde se exija separación fuerte | Si se exige barrera técnica estricta entre proponer y aprobar, la aprobación por MCP no debe habilitarse en la misma sesión del agente o debe volver a CLI/PR |
| 10 | ¿Se implementa *elicitation* de MCP para confirmación en la UI cuando el cliente lo soporte? | Deseable como endurecimiento opcional; no bloquea el MVP | Si no está, la confirmación queda en el chat con `confirm: true` |
| 11 | ¿Se confirma el **workspace** como unidad de memoria (un solo `norma/` en la carpeta madre para varios repos; capas por repo fuera de v0.1)? | Sí: cubre proyecto único y multi-repo con el mismo modelo y sin duplicar reglas | Si se necesita una memoria propia por repo desde el día 1, habría que añadir capas/overlay y `scope` de escritura antes del MVP |
| 12 | ¿Se acepta el vocabulario inicial de `relations` (`depends_on`, `exception_to`, `supersedes`, `refines`, `part_of`, `related_to`) y que el grafo/recorrido de vecinos quede fuera de v0.1? | Sí: seis tipos cubren los casos comunes; el frontmatter ya guarda las aristas para un grafo futuro | Añadir o cambiar tipos antes de implementar es barato; después implica cambiar `schema_version` |
| 13 | ¿Se acepta que "ES" = español (neutro) y "US" = `en-US`, con `es` por defecto, y que el idioma del contenido de las reglas sea independiente del idioma de la interfaz? | Sí: catálogos tipados `es`/`en-US`; la búsqueda soporta ambos idiomas sin traducir reglas | Ajustes de catálogos, configuración y benchmark |
| 14 | ¿Quién revisa los textos `en-US` antes de publicar? | Una persona con nivel fluido en inglés (el usuario o alguien de su confianza); la revisión es puerta de F9/F10 | El release puede retrasarse o publicar textos `en-US` sin revisar |

## 6. Riesgos del plan

| Riesgo | Probabilidad | Impacto | Mitigación |
|---|---|---|---|
| Aprobación de SignPath tardía o rechazada | Media | Medio (solo Windows) | Linux/WSL primero; `.exe` sin firmar etiquetado; alternativa Certum €49/año o patrocinador |
| Búsqueda léxica por debajo del objetivo en alguno de los idiomas | Media | Medio | Benchmark de 40 consultas por idioma (ES y en-US); ajustar stopwords/plurales/pesos; etiquetas y ámbito consistentes; mensajes de `no encontrado`; sin añadir embeddings en v0.1 |
| Deriva o falta de traducciones entre `es` y `en-US` | Media | Medio | Catálogos tipados con interfaz `Messages` (el typecheck falla si falta una clave), pruebas de paridad en CI, revisión humana de `en-US` antes del release |
| Agentes no siguen el protocolo | Media | Alto | Bloque breve, herramientas explícitas, plantilla de plan, medir con 10 tareas por agente, iterar descripciones |
| Complejidad del ledger genera fricción | Baja–media | Medio | Errores claros con remedio; `check --json`; documentación de recuperación |
| El LLM aprueba sin confirmación real | Media | Alto | Instrucciones contractuales en las herramientas + `confirm: true` obligatorio; perfiles `--no-approve`/`--read-only` para agentes; PR/rama protegida o CLI cuando se exija control fuerte; auditoría en ledger y Git; *elicitation* opcional |
| El puente MCP no se siente fluido y el usuario proactivo abandona | Media | Alto | Prueba de fluidez MCP-first (sección 2.5); confirmación en una sola pregunta; errores accionables; `init_project` sin reinicio; `next_steps`; conversación de ejemplo en README |
| Reglas de productos no relacionados se mezclan en un workspace global | Media | Medio | No inicializar en una carpeta global que mezcla productos distintos; un workspace por producto/cliente; `--root` explícito por servidor; documentación clara en `init`/README |
| Node SEA cambia en versiones futuras | Baja | Medio | Node fijado (26.15.1) en CI y scripts; pruebas de actualización |
| Falta de tiempo del mantenedor | Media | Alto | Alcance MVP acotado; documentación completa; licencia permisiva para continuidad |
| Percepción de "otra herramienta de memoria" | Media | Medio | Posicionamiento de gobernanza de reglas + demo y benchmark medibles |
