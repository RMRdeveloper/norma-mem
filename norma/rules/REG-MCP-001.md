---
id: REG-MCP-001
title: Redacción de herramientas MCP
status: active
version: 1
owner: Arquitectura
source: Research Desk — 2027-01-01-redactar-tools-mcp.md; MCP 2026-07-28; guías Anthropic, OpenAI y Google
tags:
  - mcp
  - herramientas
  - redaccion
  - llm
  - contrato
scope:
  - mcp
  - arquitectura
updated_at: "2027-01-01"
approved_by: Ronald Moreno
---

# Redacción de herramientas MCP

Esta regla aplica a toda herramienta MCP de Norma: nombre, título, descripción, esquema de entrada, ejemplos, orden, anotaciones, errores y comportamiento del servidor. Aplica en `es` y `en-US`; los nombres, claves y códigos son estables entre idiomas.

## Principio rector

La redacción mejora la selección y el uso de una herramienta, pero no obliga al modelo a llamarla: MCP es *model-controlled*. La seguridad, los prerrequisitos y la integridad del canon DEBEN imponerse en el servidor; una descripción nunca es un control de seguridad.

## 1. Nombre y título

- El nombre DEBE usar el prefijo `norma_` y `snake_case` ASCII con verbo o recurso explícito: `norma_context`, `norma_search_rules`, `norma_get_rule`, `norma_propose_change`, `norma_review_proposal`, `norma_approve_proposal`. Es estable entre locales.
- El título es para la interfaz humana; DEBE estar localizado y no sustituye al nombre ni a la descripción.

## 2. Descripción de la herramienta

Cada descripción DEBE tener entre 4 y 6 frases densas, sin relleno, y cubrir:

1. qué hace y qué devuelve;
2. «Úsala cuando…» con las palabras y disparadores concretos de la persona;
3. «No la uses para…; para eso usa X» frente a las herramientas vecinas;
4. prerrequisito y siguiente paso obligatorio;
5. política de seguridad si aplica (por ejemplo, «solo tras confirmación explícita de la persona»);
6. un ejemplo JSON mínimo de argumentos cuando haya más de un parámetro o un formato específico.

Los criterios de «cuándo no» y el siguiente paso son obligatorios. El ejemplo puede ir en la descripción o en `examples` si el host lo muestra.

## 3. Esquema de entrada

- Cada propiedad DEBE tener `description` (`.describe()` en Zod), indicando qué es, formato o unidad, ejemplo, valor por defecto si existe y restricciones. Los nombres DEBEN ser específicos (`rule_id`, `approved_by`), no genéricos (`id`, `user`).
- Preferir parámetros planos de primer nivel. Si un objeto es inevitable (`relations`), DEBE documentarse con un ejemplo.
- Usar tipos y restricciones estrictos: `enum`, `const`/`literal`, `required`, mínimo/máximo, patrón y `additionalProperties: false` SIEMPRE. Una herramienta sin parámetros DEBE publicar `{"type":"object","additionalProperties":false}`.
- La confirmación de decisiones sensibles DEBE expresarse como literal requerido `true` (`confirm: z.literal(true)` en Zod), no como booleano opcional.
- En Zod 4, usar `z.strictObject({...})`, `.describe()` por campo y `z.literal(true)`. El JSON Schema generado DEBE verificarse con pruebas.
- Evitar `anyOf`/`oneOf` en la raíz del objeto por compatibilidad con hosts como Gemini; preferir un objeto plano con campos opcionales descritos.

## 4. Ejemplos

- Si la herramienta tiene más de un parámetro o un formato específico, DEBE incluir un ejemplo JSON mínimo y válido. Si el host admite `examples` o `input_examples`, se usa ese campo; si no, el ejemplo va en la descripción.
- El ejemplo no sustituye la validación del esquema ni la del servidor.

## 5. Orden, visibilidad y perfiles

- El orden de `tools/list` DEBE ser determinista y seguir el flujo: `norma_context`, `norma_search_rules`, `norma_get_rule`, `norma_list_rules`, `norma_propose_change`, `norma_review_proposal`, `norma_list_proposals`, `norma_approve_proposal`, `norma_reject_proposal`, `norma_check`.
- `norma_init_project` solo DEBE mostrarse cuando no existe un workspace; después se oculta.
- Exponer solo el perfil necesario (`full`, `--no-approve`, `--read-only`) y mantener el conjunto activo pequeño. Las instrucciones del servidor DEBEN describir el flujo numerado y la política global; lo crítico DEBE repetirse en cada descripción y en los errores, porque el cliente puede no inyectar esas instrucciones.

## 6. Errores, anotaciones y seguridad

- Los errores de herramienta DEBEN devolver `isError: true` con un mensaje accionable: qué pasó, qué herramienta llamar ahora y un ejemplo de argumento válido. No se permiten códigos opacos ni trazas.
- Las anotaciones MCP (`readOnlyHint`, `idempotentHint`, `destructiveHint`, `openWorldHint`) DEBEN declararse con precisión según el efecto real. No son un mecanismo de selección ni una garantía de seguridad.
- `norma_approve_proposal` y `norma_reject_proposal` DEBEN exigir una revisión previa de la propuesta y su versión actuales mediante un token de revisión ligado a propuesta y versión, o un estado de sesión equivalente. Si falta la revisión, DEBEN rechazar sin escribir e indicar que se llame primero a `norma_review_proposal` y se muestre el diff.
- La revisión previa no sustituye la confirmación humana explícita: el servidor DEBE exigirla y, cuando el cliente lo permita, usar elicitación. El valor `confirm: true` es un gate de protocolo, no prueba por sí solo de confirmación humana.
- Ninguna herramienta expone edición directa de `norma/rules/` ni de `norma/ledger.jsonl`; las únicas escrituras al canon y al ledger pasan por las decisiones con confirmación.

## 7. Evaluación y cumplimiento

- Antes de cerrar un cambio de herramientas, pruebas de contrato DEBEN verificar: `description` en todas las propiedades, `additionalProperties: false`, `const: true` en confirmaciones, anotaciones correctas, perfiles y orden, y errores accionables.
- Evaluar con un conjunto reservado de tareas reales (incluidas tareas que no requieren herramienta), modelos débiles (por ejemplo Llama-3.1-8B o gpt-oss-20b) y los modelos del equipo. Medir selección correcta, argumentos válidos, orden de prerrequisitos, omisión, uso innecesario, pasos y éxito final; las métricas agregadas no sustituyen el análisis por modo de fallo.
- Un cambio no cumple esta regla si solo añade texto sin medir ni cerrar el gate en el servidor.
- Cualquier excepción (por ejemplo, mantener nombres sin el prefijo `norma_` por compatibilidad) DEBE documentarse en una propuesta aprobada y en una ADR; no se considera cumplimiento por defecto.
