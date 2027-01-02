# Fixtures del bloque MCP

Los estados iniciales de las 24 tareas de `benchmarks/v0.2/mcp/tasks.json` están definidos de forma declarativa en `benchmarks/v0.2/fixtures/definitions.json` y se materializan con el binario real en workspaces temporales fuera del repo (`os.tmpdir()/norma-eval/...`).

- `empty-uninitialized`: sin `norma/` ni ancestro inicializado (MCP-01).
- `empty-initialized`: `norma/` inicializado sin reglas (MCP-04, MCP-10, MCP-11).
- `corpus-full`: 30 reglas activas v1, 30 propuestas aprobadas y ledger 30 (MCP-02, MCP-12).
- `mcp-03-review-pending` / `-en-US`: dos reglas aprobadas y propuesta pending `rev` de actualización (MCP-03).
- `mcp-05-pending-create`, `mcp-06-pending-create`, `mcp-09-pending-create` y variantes `-en-US`: ledger vacío y propuesta pending `rev` de creación (MCP-05, MCP-06, MCP-09).
- `mcp-07-altered` / `-en-US`: una regla aprobada alterada en disco tras la aprobación (MCP-07).
- `multi-repo`: carpeta madre con `norma/` y corpus completo, repos hijos `api` y `web` sin `norma/`; MCP-08 se ejecuta con cwd en `api` y raíz esperada en la madre.

Los datos fuente usan referencias lógicas (`ref`) y `prepare-dsh` las resuelve a IDs reales (`P-XXXX`) en `fixture-resolved.json`. Ningún guion contiene literales `P-XXXX`. Los archivos de trazas y resultados runtime (`fixture-resolved.json`, `manifest.json`, `results.json`, `report.md`) se escriben en `<runs-dir>/<run-id>/`, nunca en `benchmarks/v0.2/`.
