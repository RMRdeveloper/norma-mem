# Benchmarks y evaluaciones de Norma

Este directorio guarda los conjuntos, rúbricas y resultados reproducibles de los benchmarks de Norma definidos en [docs/13-benchmarks-y-evaluaciones.md](../docs/13-benchmarks-y-evaluaciones.md). **Aún no contiene corridas ejecutadas**: la ejecución corresponde a F12 (ver [docs/12-roadmap-implementacion.md](../docs/12-roadmap-implementacion.md)).

## Estructura prevista

```text
benchmarks/
├── README.md                 # este archivo (comandos y convenciones del arnés de F12)
├── v0.1/                     # conjuntos versionados e inmutables de la versión 0.1
│   ├── corpus/               # 30 reglas ES/en-US y workspaces fixture
│   ├── search/queries.json   # 80 consultas + respuesta esperada + tipo
│   ├── integrity/cases.json  # alteraciones inducidas + código esperado
│   ├── agents/tasks.md       # 10 tareas por agente + rúbrica
│   ├── mcp/tasks.json        # 24 tareas de herramientas MCP + rúbrica
│   ├── proposals/tasks.json  # 24 tareas de lenguaje de negocio + rúbrica
│   ├── fluency/protocol.md   # protocolo de fluidez MCP-first
│   ├── dsh/                  # overlay(s) de DeepSeek Harness con el MCP de Norma
│   └── CHANGELOG.md
└── runs/
    └── <run-id>/             # una carpeta inmutable por corrida
        ├── manifest.json
        ├── results.json
        ├── report.md
        └── transcripts/        # events.jsonl, log de sesión, salida y stderr saneados
```

Los nombres exactos pueden ajustarse al implementar F12, pero deben mantenerse la separación por bloques, el versionado y el manifiesto mínimo de `docs/13`. El arnés se ejecutará con un comando documentado aquí y se negará a sobrescribir corridas existentes.

## Arnés de ejecución (F12)

- **Bloques deterministas** (búsqueda e integridad): script sobre el binario real (`scripts/benchmark.mjs` o equivalente), sin red ni modelo.
- **Bloques con agentes, modelos o usuario** (agentes, herramientas MCP, lenguaje y fluidez): **DeepSeek Harness (DSH)** con el MCP de Norma conectado, según [docs/13](../docs/13-benchmarks-y-evaluaciones.md) §5.0 y ADR-022. Referencia observada: `dsh 0.4.0-rc.2`, perfil `headless` (`--json`, `--session-id`).
- **Overlay mínimo de MCP** (composición validada con `dsh --profile headless --patch <archivo> --dump-config`; la conexión real se valida en el smoke de F12):

```yaml
- insert:
    - id: mcp-norma
      name: "@deepseek-ai/dsh-mcp-client"
      config:
        serverName: norma
        transport: stdio
        command: norma
        args: ["mcp", "--no-approve", "--root", "/ruta/al/workspace", "--lang", "es"]
```

- **Aislamiento:** en fluidez y tareas de usuario el perfil de DSH expone solo las herramientas MCP necesarias y la conversación (sin shell/fs que toquen el workspace); las llamadas se auditan como `mcp__norma__*`. En tareas de agente se usa `norma mcp --no-approve` o `--read-only` según corresponda; el perfil completo `norma mcp` solo corresponde al chat de gestión de la persona (o del usuario simulado en fluidez) porque la aprobación es débil (`confirm: true` no prueba identidad y la persona confirma en su chat). El overlay anterior es ilustrativo y no existe aún un archivo de overlay versionado en este repositorio; se creará y validará en F12 (pendiente).
- **Trazas:** por tarea y repetición se guardan `events.jsonl` (proyección `--json`), salida final, `stderr`, `session_id` y log de sesión si está disponible; el manifiesto registra `dsh_version`, `dsh_profile`, `patch_sha256`, `session_ids`, `mcp_server_args` y `locale`.
- **Usuario simulado:** la fluidez y las confirmaciones de las evaluaciones las ejecuta el evaluador actuando como usuario según guion congelado, en DSH y sin CLI; el resultado se etiqueta como simulado (ver docs/13 §5.6 y §8).

## Reglas

- No usar datos reales, secretos ni credenciales en los conjuntos ni en las transcripciones.
- Los conjuntos `v0.1` se congelan antes de la corrida definitiva; cualquier cambio crea una versión nueva.
- Las corridas que no tengan manifiesto completo no cuentan como evidencia para M5.
- Los resultados se reportan completos, incluidos fallos y repeticiones; no se seleccionan solo los mejores.
- El informe oficial de cierre es `docs/validacion-v0.1.md` (se crea en F12).
