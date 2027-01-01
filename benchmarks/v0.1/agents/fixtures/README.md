# Fixtures de agentes

- `projects/billing`, `projects/discounts` y `projects/returns`: proyectos JS mínimos sin dependencias externas. Se copian al workspace temporal de cada tarea; los verificadores ocultos no se copian al workspace.
- `checks/pair-01-billing.mjs`, `checks/pair-02-discounts.mjs` y `checks/pair-03-returns.mjs`: verificadores ocultos que reciben la ruta del proyecto como argumento (`node <checker> <project-root>`) y se ejecutan después de que DSH termine.

Los proyectos se asignan así: par 01 y hueco 04 → `billing`; par 02 → `discounts`; par 03 y cambio 05 → `returns`.
