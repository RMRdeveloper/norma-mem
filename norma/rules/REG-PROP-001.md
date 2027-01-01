---
id: REG-PROP-001
title: Lenguaje de negocio en reglas y propuestas
status: active
version: 1
owner: Arquitectura
source: Recomendación aprobada 2027-01-01 (Software Architect y Research Desk); MCP 2026-07-28; guías Anthropic y OpenAI
tags:
  - negocio
  - lenguaje
  - propuestas
  - reglas
  - mcp
scope:
  - mcp
  - contenido
  - arquitectura
relations:
  - type: related_to
    target: REG-MCP-001
updated_at: "2027-01-01"
approved_by: Ronald Moreno
---

# Lenguaje de negocio en reglas y propuestas

Esta regla se aplica al contenido de las reglas canónicas y de las propuestas en `norma/rules/` y `norma/proposals/`, con independencia de la interfaz que las origine (MCP, CLI o edición humana), y al proceso de revisión previo a su aprobación. Aplica en `es` y `en-US`.

## 1. Principio: lenguaje de negocio, no especificación de implementación

Las reglas describen qué debe cumplirse, para quién, cuándo, con qué alcance, límites y excepciones. Deben ser legibles y revisables por una persona del negocio.

**Esta regla no prohíbe los términos técnicos; prohíbe los términos técnicos innecesarios para entender o aplicar la lógica de negocio.** Un término técnico es admisible cuando:

- es imprescindible para expresar la regla o cambia su alcance; o
- el tema de la regla es técnico (por ejemplo, una regla sobre herramientas MCP).

En esos casos el término se conserva. Cuando la persona destinataria no sea técnica, se explica en lenguaje llano la primera vez, sin sustituirlo si aporta precisión.

## 2. Contenido de reglas y propuestas

- `title`, `body` y `rationale` DEBEN redactarse en lenguaje de negocio.
- `body` DEBE empezar por la regla y describir el comportamiento o criterio de negocio: qué debe cumplirse, para quién, cuándo, alcance, límites, excepciones y resultado observable. Se usan frases completas y concretas.
- `body` NO DEBE incluir detalles de implementación (endpoints, rutas HTTP, tablas, columnas, clases, funciones, componentes, frameworks, archivos, variables, comandos o código) salvo que sean imprescindibles para la lógica de negocio. Si son imprescindibles, se incluyen solo esos y se explican en lenguaje llano.
- No se inventan detalles técnicos que la persona no haya proporcionado. Si faltan datos para redactar una regla fiel, se pregunta antes de proponerla.
- `rationale` expresa el motivo de negocio o el problema que resuelve; no es una especificación técnica.
- `owner`, `tags`, `scope` y `source` usan roles, dominios y referencias de negocio. `source` no incluye rutas de código, logs ni credenciales.
- `deprecate` y `update` siguen la misma norma de contenido cuando redactan texto nuevo; los metadatos existentes que no cambian no se alteran por esta regla.
- No se consideran términos técnicos innecesarios los del dominio del negocio (por ejemplo, IVA, SKU o API cuando la propia empresa los usa como vocabulario de negocio) ni los necesarios en reglas cuyo tema es técnico, como `REG-MCP-001`.

Ejemplos:

- **Inadecuado (implementación, no regla):** «Añadir endpoint `POST /api/descuentos` que valide el payload con Zod y persista en la tabla `discounts`; el frontend mostrará un toast si falla.»
- **Adecuado (regla de negocio):** «Los vendedores pueden aplicar descuentos manuales de hasta el 15 % sobre el subtotal. Los descuentos superiores requieren autorización de dirección comercial y quedan registrados con el motivo.»
- **Término técnico necesario:** «Las claves de API caducan a los 30 días; el sistema debe avisar 5 días antes de la caducidad.» «Clave de API» cambia la regla y se conserva; si la persona no es técnica, puede añadirse una explicación breve.

## 3. Flujo de revisión

- Antes de aprobar una propuesta, la persona revisora (o el agente que se la presenta) DEBE comprobar que `title`, `body` y `rationale` cumplen esta regla.
- Si el revisor detecta jerga técnica innecesaria o una descripción de implementación, DEBE pedir que se reescriba la propuesta en lenguaje de negocio antes de aprobarla. No se aprueba con la intención de corregirla después.
- Si el término técnico es imprescindible, el revisor DEBE confirmar que aporta a la lógica de negocio y que se entiende; no se exige eliminarlo cuando cambiarlo alteraría el significado.
- El agente que prepara una aprobación DEBE mostrar la propuesta y el diff a la persona y pedir confirmación explícita; no debe aprobar por iniciativa propia.
- Si la propuesta debe corregirse, se pide la corrección y se vuelve a revisar antes de aprobar. No se reescribe silenciosamente el texto durante la revisión.

## 4. Herramientas, plantillas y avisos automáticos

- Las descripciones de las herramientas MCP que crean o revisan propuestas y las descripciones de sus parámetros DEBEN comunicar esta norma en `es` y `en-US`, con un ejemplo positivo. Las plantillas de `AGENTS.md` y `norma/README.md` DEBEN incluir una frase corta equivalente para cubrir también la CLI.
- Los avisos automáticos de lenguaje, cuando existan, DEBEN ser orientativos y no bloqueantes. No rechazan la propuesta, no reescriben ni alteran su Markdown o hash, no se guardan en la propuesta y no se usan en `check`.
- Los avisos se muestran al crear (`propose_change`) y al revisar (`review_proposal`); en revisión se recalculan sobre el texto actual y se añade un paso siguiente que pida valorar los términos y corregir la propuesta si procede.
- Los detectores automáticos solo marcan señales de alta confianza (bloques de código, rutas o extensiones, URLs, métodos HTTP con path, identificadores `camelCase`/`PascalCase`/`snake_case` y términos claros de implementación). NO marcan términos ambiguos de negocio (cliente, cuenta, factura, pedido, pago, usuario, token cuando el dominio los usa) ni términos técnicos necesarios.
- Un rechazo automático con `isError: true` para señales de alta confianza no forma parte de esta regla; requeriría una decisión y una actualización posteriores.

## 5. Evaluación

- Antes de ampliar descripciones o diccionarios, evaluar con un conjunto reservado de tareas y modelos débiles y del equipo, en ES y EN: petición solo de negocio; petición técnica que debe quedar como regla; término técnico necesario; petición ambigua; `create`, `update` y `deprecate`.
- Medir: propuestas con términos técnicos innecesarios, términos necesarios conservados, fidelidad semántica respecto a lo pedido, avisos con falsos positivos, pasos y correcciones humanas.
- No se fija un porcentaje mínimo ni una lista cerrada de términos prohibidos; se ajusta con evidencia.
