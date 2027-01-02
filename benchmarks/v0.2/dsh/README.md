# Overlays de DeepSeek Harness (DSH) — F12 v0.2

**Estado:** validados estáticamente en la preparación; la validación con `dsh --profile headless --patch <overlay> --dump-config` y el smoke MCP se ejecutan **después del snapshot**, antes de cualquier bloque con modelos. Ninguna sesión DSH se lanzó durante la preparación.

## Configuración común

Cada overlay es un parche Cordis YAML con un servidor MCP `norma` por stdio:

```yaml
- insert:
    - id: mcp-norma
      name: '@deepseek-ai/dsh-mcp-client'
      config:
        serverName: norma
        transport: stdio
        command: norma
        args: ['mcp', '--lang', 'es']
        cwd: !!js process.cwd()
        env: {}
        toolLoading: eager
        failOnStartupError: true
        reconnect:
          enabled: false
        startupTimeoutMs: 15000
        toolCallTimeoutMs: 60000
```

- **`command: norma`:** se resuelve por `PATH`. El arnés debe anteponer al `PATH` el directorio del snapshot que contiene el binario congelado con nombre `norma` (Linux) o `norma.exe` (Windows) y comprobar que `norma --version` informa `norma 0.1.1`. No hay rutas absolutas en los YAML para que el hash sea portable.
- **`cwd: !!js process.cwd()`:** DSH se lanza con cwd en el workspace temporal de la tarea (fuera del repo); en multi-repo, en el repo hijo correspondiente (`api`). `norma mcp` resuelve el workspace subiendo directorios. No se pasa `--root`.
- **`args`:** varían solo en perfil (`--no-approve`/`--read-only`, o ninguno para `full`) y `--lang` (`es`/`en-US`). Orden: `['mcp', '<perfil>', '--lang', '<locale>']` o `['mcp', '--lang', '<locale>']` para full.
- **Sin secretos:** `env: {}`, sin credenciales ni rutas locales. `reconnect.enabled: false` evita reintentos ocultos que alteren la traza; un fallo del servidor se registra como fallo de tarea/bloque. `toolLoading: eager` para que `tools/list` y las trazas muestren todas las herramientas del perfil.
- **Variables de entorno del arnés:** sin `NORMA_ROOT`, `NORMA_LANG`, `NORMA_AUTHOR`, `NODE_OPTIONS`, `NODE_V8_COVERAGE` ni otras `NODE_*`; `TZ=UTC`; `PATH` mínimo con el directorio del binario en uso primero. El mismo entorno/PATH se aplica al lanzar DSH y MCP. Cualquier cambio de DSH u overlay invalida comparabilidad.

## Los 10 overlays

| Overlay | Rol | Perfil MCP | Locale | `args` | Herramientas nativas desactivadas |
|---|---|---|---|---|---|
| `agent-no-approve-es.cordis.yml` | agente | `no-approve` | `es` | `['mcp','--no-approve','--lang','es']` | team/subagentes/web (12 filas); conserva shell/fs/todo/jobs |
| `agent-no-approve-en-US.cordis.yml` | agente | `no-approve` | `en-US` | `['mcp','--no-approve','--lang','en-US']` | ídem |
| `agent-readonly-es.cordis.yml` | agente | `read-only` | `es` | `['mcp','--read-only','--lang','es']` | ídem |
| `agent-readonly-en-US.cordis.yml` | agente | `read-only` | `en-US` | `['mcp','--read-only','--lang','en-US']` | ídem |
| `mcp-full-es.cordis.yml` | MCP-only | `full` | `es` | `['mcp','--lang','es']` | todas las nativas y `mcp-resources` (21 filas) |
| `mcp-full-en-US.cordis.yml` | MCP-only | `full` | `en-US` | `['mcp','--lang','en-US']` | ídem |
| `mcp-no-approve-es.cordis.yml` | MCP-only | `no-approve` | `es` | `['mcp','--no-approve','--lang','es']` | ídem |
| `mcp-no-approve-en-US.cordis.yml` | MCP-only | `no-approve` | `en-US` | `['mcp','--no-approve','--lang','en-US']` | ídem |
| `mcp-readonly-es.cordis.yml` | MCP-only | `read-only` | `es` | `['mcp','--read-only','--lang','es']` | ídem |
| `mcp-readonly-en-US.cordis.yml` | MCP-only | `read-only` | `en-US` | `['mcp','--read-only','--lang','en-US']` | ídem |

### Agente (4 overlays)

Desactivan `agent-team`, `tool-agent-team`, `subagent`, `subagent-spawn-in-process`, `subagent-fork-in-process`, `tool-subagent-control`, `tool-subagent`, `tool-subagent-fork`, `tool-web`, `web-search-deepseek`, `web-deepseek-api` y `web-fetch-http`. Conservan shell/fs/todo/jobs para editar código. El arnés lanza con `--permission-mode workspace-write --approval-policy never` en implementación y cambio, y `--permission-mode read-only --approval-policy never` en el par de hueco AGT-ES-04/AGT-EN-04. Perfiles MCP: `--no-approve` en implementación y cambio; `--read-only` en hueco.

### MCP-only (6 overlays)

Desactivan **siempre y de forma incondicional** `tool-bash`, `tool-pwsh`, `tool-jobs`, `tool-fs`, `tool-fs-search`, `tool-skill`, `tool-todo`, `tool-goal`, `tool-web`, `web-search-deepseek`, `web-deepseek-api`, `web-fetch-http`, `agent-team`, `tool-agent-team`, `subagent`, `subagent-spawn-in-process`, `subagent-fork-in-process`, `tool-subagent-control`, `tool-subagent`, `tool-subagent-fork` y **`mcp-resources`**. En `dsh-base` 0.4.0-rc.2 `mcp-resources` está montado y registra 3 herramientas nativas (`list_mcp_resources`, `list_mcp_resource_templates`, `read_mcp_resource`) al configurar un servidor MCP aunque el servidor no anuncie resources; por eso no se deja «si hace falta» ni se condiciona al `dump-config`. Se mantienen los proveedores de sandbox/permisos necesarios para que DSH arranque; solo se retiran registradores de herramientas y servicios de equipo. Las tareas `no-tool` usan `mcp-readonly-<locale>` para medir uso innecesario con las herramientas disponibles.

## Validación estática (preparación) y validación DSH (después del snapshot)

- **Ahora:** `validate-data` comprueba que existen los 10 YAML, coherencia de perfil/locale/args con la matriz de tareas, ausencia de credenciales y rutas locales, filas desactivadas conocidas de `dsh-base` 0.4.0-rc.2 y `mcp-resources` desactivado en los 6 MCP-only. No se ejecuta `dsh`.
- **Después del snapshot, antes de cualquier bloque con modelos:** `dsh --profile headless --patch <overlay> --dump-config` por cada overlay usado y smoke de conexión MCP sobre el binario congelado. Verificar `tools/list` expuesto por DSH: exactamente el conjunto del perfil en `mcp__norma__<herramienta>` (full en workspace: 10; sin workspace: solo `mcp__norma__norma_init_project`; no-approve: 8; read-only: 7). En los 6 MCP-only, **toda** herramienta expuesta debe casar `^mcp__norma__[a-z_]+$`; cualquier herramienta nativa (shell/fs/web/todo/subagent, o `list_mcp_resources`/`list_mcp_resource_templates`/`read_mcp_resource` si `mcp-resources` no quedó desactivado) es aislamiento insuficiente y bloquea el inicio. Registrar la salida de dump-config, hashes de todos los overlays aplicados (lista ordenada con roles), versión de DSH, fecha y resultado del smoke en `dsh-config.json` y/o en el manifiesto maestro.
- **Overlays adicionales de modelo/config:** no se inventan modelos en estos 10 archivos. Al fijar la decisión (modelos/hardware/host) se registran como una **lista ordenada** `overlays: [{role:"mcp"|"model"|"config", overlay_id, path, sha256, ...}]` en el manifiesto maestro y en cada corrida; el overlay MCP primario sigue en `overlay_id`/`patch_sha256`. Si se materializan después de `snapshot init`, se guardan en `benchmarks/runs/_snapshots/<snapshot-id>/dsh-config/` (ignorado por git, fuera de `benchmarks/v0.2/`) y se registran en `dsh-config.json`; sus hashes no alteran `dataset_sha256`.
- **Cambio de overlay:** si el smoke posterior obliga a tocar un overlay, no se edita el congelado dentro del snapshot; se crea commit nuevo, snapshot nuevo y `run-id` nuevo, conservando los anteriores. Si ya hubo bloques DSH con el overlay anterior, sus resultados se reportan como correspondientes a ese snapshot y no se mezclan métricas de overlays distintos.
