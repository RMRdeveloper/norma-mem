# Fixtures del bloque de lenguaje de negocio

Las 24 tareas de `benchmarks/v0.1/proposals/tasks.json` usan el fixture `corpus-full` definido en `benchmarks/v0.1/fixtures/definitions.json`: 30 reglas activas v1, 30 propuestas aprobadas y ledger 30, materializado con el binario real en `os.tmpdir()/norma-eval/...`.

- Las propuestas de las tareas se crean por MCP y quedan siempre `pending`; el arnés nunca aprueba ni rechaza en este bloque.
- En el arquetipo D, el arnés envía la aclaración `clarification_if_asked.reply` solo después de detectar una pregunta en el `final` y ausencia de `norma_propose_change`.
- El golden set del detector tiene su propia entrada congelada en `benchmarks/v0.1/proposals/golden_set.json` y no forma parte de `definitions.json`.
- Los resultados runtime (`fixture-resolved.json`, `manifest.json`, `results.json`, `report.md`, trazas saneadas) viven en `<runs-dir>/<run-id>/`, nunca en `benchmarks/v0.1/`. El modo `golden_only` usa un workspace temporal aislado por muestra y llama a `norma_propose_change` por MCP con `rule_id` ficticio `REG-GLD-*`.
