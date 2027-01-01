# Corpus v0.1 — Comercio de servicios digitales ficticio

## Negocio ficticio

El corpus describe **Nubea**, un negocio ficticio de comercio y servicios digitales de suscripción que vende productos estándar, artículos personalizados y servicios profesionales. No representa a ninguna empresa, persona, correo, teléfono ni dato real. Las cifras son inventadas y coherentes entre idiomas.

## Estructura

- `rules/REG-*.md`: 30 reglas canónicas activas en versión 1, 15 en `es` y 15 en `en-US`, organizadas en 15 pares espejo (`seed-order.json`).
- `../search/latency_rules.json`: 70 reglas activas adicionales (`REG-LAT-001..070`) usadas solo para el fixture de 100 reglas de latencia; no forman parte del corpus de 30 ni de las tareas de agente, MCP o lenguaje.
- `../fixtures/definitions.json`: define los fixtures `corpus-full`, `latency-100` y los estados mínimos de integridad, tareas y fluidez. Las acciones `propose_create` con `from_corpus` toman título, responsable, etiquetas, ámbito, relaciones y cuerpo de este corpus; las semillas se materializan con el binario real en workspaces temporales fuera del repositorio.

## Convenciones de autoría

- Cada regla procede de una propuesta `create` y una aprobación del fixture con autor y aprobador `Fixture Bot`, fecha `2027-01-01`.
- Los pares espejo comparten tema, cifras, plazos, límites, excepciones y relaciones; los textos no son traducción literal palabra por palabra, pero sí equivalentes en negocio.
- `tags` y `scope` se escriben en el idioma de cada regla y usan vocabulario disjunto entre `es` y `en-US` tras el linter léxico. Se busca solapamiento léxico deliberado dentro de cada idioma para que las consultas ambiguas tengan entre 2 y 4 reglas pertinentes.
- Los temas ausentes de las tareas de hueco (`licencia por mudanza` / `moving leave`) y de abstención MCP (`política de viajes corporativos` / `corporate travel policy`) no aparecen en título, etiquetas, ámbito ni cuerpo de ninguna de las 30 reglas.
- Las relaciones son del mismo idioma, sin autorreferencias, duplicados ni ciclos que impidan el orden de `seed-order.json`.
- Los cuerpos no contienen encabezados Markdown que puedan confundirse con `## [REG-...]` ni jerga de implementación.
