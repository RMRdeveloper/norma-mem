# Guía de usuario de Norma (ES)

**Versión:** 0.1.1 (alpha técnica; trabajo local) · **Fecha:** 2027-01-01

[Guía en inglés de EE. UU. (en-US)](guia.en-US.md) · [README principal](../../README.md) · [README (en-US)](../../README.en-US.md) · [Notas de release v0.1.1 (fuente local)](../release-notes/v0.1.1.es.md) · [Notas de release v0.1.0](../release-notes/v0.1.0.es.md)

Norma es una memoria persistente de lógica de negocio para agentes de código: un canon legible en Markdown y YAML, versionado en Git, que una persona revisa y aprueba y que los agentes consultan antes de planificar o programar. Esta guía recorre la instalación en WSL, el primer flujo con la CLI, el uso diario por chat con MCP y la verificación de artefactos.

> **Estado:** `v0.1.1` es una alpha técnica en trabajo local (P0 de integridad, alineación MCP y documentación), aún sin publicar; la última release publicada sigue siendo `v0.1.0`. La implementación F1–F9 está completada y el hito M2 (alpha usable por chat) quedó validado el 2027-01-01. La puerta de F9 quedó cubierta por decisión explícita del dueño (2027-01-01); la revisión humana de los textos `en-US` y el recorrido independiente de esta guía no se ejecutaron. La [release pública `v0.1.0`](https://github.com/RMRdeveloper/norma-mem/releases/tag/v0.1.0) (F10) está publicada: Linux/WSL firmado con Sigstore keyless y `.exe` Windows sin firmar etiquetado `unsigned`; M3 (verificación del usuario) está pendiente. La firma de Windows con SignPath Foundation (F11) y los benchmarks (F12) siguen pendientes.

## Tabla de contenidos

- [1. Qué es y qué no es Norma](#1-qué-es-y-qué-no-es-norma)
- [2. Requisitos y plataformas](#2-requisitos-y-plataformas)
- [3. Instalación en WSL/Linux (y Windows)](#3-instalación-en-wsllinux-y-windows)
- [4. Inicio rápido: primera regla en WSL](#4-inicio-rápido-primera-regla-en-wsl)
- [5. Uso diario por chat con MCP](#5-uso-diario-por-chat-con-mcp)
- [6. Probar la demo incluida](#6-probar-la-demo-incluida)
- [7. Referencia de la CLI](#7-referencia-de-la-cli)
- [8. Relaciones entre reglas](#8-relaciones-entre-reglas)
- [9. Idioma e internacionalización](#9-idioma-e-internacionalización)
- [10. Workspace único y multi-repo](#10-workspace-único-y-multi-repo)
- [11. Gobernanza, integridad y seguridad](#11-gobernanza-integridad-y-seguridad)
- [12. Verificación de artefactos y releases](#12-verificación-de-artefactos-y-releases)
- [13. Solución de problemas](#13-solución-de-problemas)
- [14. Decisión del dueño sobre la puerta de F9](#14-decisión-del-dueño-sobre-la-puerta-de-f9)
- [15. Más documentación y licencia](#15-más-documentación-y-licencia)

## 1. Qué es y qué no es Norma

Norma guarda las reglas de negocio de un producto —facturación, devoluciones, descuentos, aprobaciones— en archivos versionables:

- **Canon:** `norma/rules/*.md`, una regla por archivo con frontmatter YAML y cuerpo Markdown.
- **Propuestas:** `norma/proposals/P-XXXX.md`, cambios pendientes de decisión humana.
- **Ledger:** `norma/ledger.jsonl`, una entrada por aprobación o rechazo con cadena de hashes SHA-256.
- **Dos adaptadores sobre un mismo núcleo:** servidor MCP por `stdio` (la vía principal para gestionar la memoria desde el chat) y CLI equivalente para scripts, CI y diagnóstico.

Norma **no** es una base de datos, un servicio en la nube, un LLM propio ni una base vectorial. No requiere cuenta, red, Electron/Chromium ni coste operativo. La búsqueda es léxica y local, sin embeddings ni traducción automática de reglas. En `v0.1` no hay consultas de grafo: las relaciones se validan y se exponen en los datos, pero no se recorren como vecinos.

Norma no sustituye a la revisión por PR ni autentica identidades: es una capa de gobernanza y contexto sobre Git. Si tu equipo es pequeño, trabaja en un solo repo con rama protegida y los agentes ya siguen `AGENTS.md`, puede bastar con `AGENTS.md` + reglas revisadas por PR; Norma aporta cuando necesitas propuestas, versiones, ledger verificable, búsqueda/contexto bilingüe con ID y versión o un canon compartido entre varios repos. Norma no ejecuta reglas ni verifica que el código de la aplicación las cumpla (`check` valida la memoria) y no ofrece RBAC/SSO ni búsqueda semántica. Detalle en el [README](../../README.md).

## 2. Requisitos y plataformas

| Uso | Requisito |
|---|---|
| Ejecutar el binario autocontenido | Linux x64 / WSL2 (Ubuntu 24.04) o Windows x64. **No requiere Node instalado** en el `PATH`. |
| Desarrollar, ejecutar pruebas o usar el bundle `dist/norma.cjs` | Node.js 24 o superior. |
| Construir un binario SEA desde el código | Node.js **26.15.1** x64 (o `./scripts/build.sh` en Linux x64, que descarga esa versión en `.cache/` si falta). |
| Construir el `.exe` de Windows | Node.js 26.15.1 x64 nativo en Windows; no hay compilación cruzada desde WSL. |

macOS, Linux arm64 y Windows arm64 quedan fuera de `v0.1`.

## 3. Instalación en WSL/Linux (y Windows)

### 3.1 Descargar la release publicada o construir desde el código fuente

La [release `v0.1.0`](https://github.com/RMRdeveloper/norma-mem/releases/tag/v0.1.0) publica `norma-linux-x64` (Linux/WSL x64, firmado con Sigstore keyless), `norma-linux-x64.sigstore.json`, `norma-win-x64.exe` (Windows x64, **sin firmar y etiquetado `unsigned`**), `SHA256SUMS` y `LICENSE`. Descarga y verifica los activos como se indica en la sección 12.

También puedes construir el binario desde la raíz del repositorio:

```bash
# WSL / Linux x64: descarga Node 26.15.1 en .cache/ si falta (verifica SHA-256),
# instala dependencias si no hay node_modules y construye dist/norma-linux-x64.
./scripts/build.sh

# Alternativa si ya tienes Node 26.15.1 activo:
npm ci
npm run build:sea
```

El binario resultante incluye el runtime de Node y funciona sin Node en el `PATH`. El bundle `dist/norma.cjs` (Node 24+) es una alternativa de desarrollo para `node dist/norma.cjs ...`.

### 3.2 Instalar el binario en WSL/Linux

```bash
install -m 755 dist/norma-linux-x64 ~/.local/bin/norma
export PATH="$HOME/.local/bin:$PATH"
norma --version
```

Si `~/.local/bin` no está en tu `PATH` de forma permanente, añade esa línea a tu `~/.bashrc` o `~/.profile`. El binario puede colocarse en cualquier carpeta del `PATH`; no necesita Node ni variables de entorno para arrancar.

Verifica el binario local con el smoke multiplataforma (prueba CLI y MCP en `es` y `en-US` con el proceso hijo sin Node en el `PATH`):

```bash
node scripts/smoke-sea.mjs dist/norma-linux-x64
node scripts/smoke-sea.mjs ~/.local/bin/norma
```

Si `node` no está instalado, puedes usar el binario directamente y posponer el smoke; las pruebas desde este repositorio requieren Node 24+.

### 3.3 Windows

El `.exe` se compila en Windows con Node 26.15.1 x64:

```powershell
npm ci
npm run build:sea
.\dist\norma-win-x64.exe --version
node scripts\smoke-sea.mjs dist\norma-win-x64.exe
```

Si el binario no está en el `PATH`, usa su ruta absoluta en la configuración MCP o crea un alias. El `.exe` de `v0.1.0` está publicado **sin firmar (`unsigned`)** y no debe presentarse como firmado; la firma con SignPath Foundation está prevista para F11. Las notas de la release están publicadas en [español](../release-notes/v0.1.0.es.md) y en la [release de GitHub](https://github.com/RMRdeveloper/norma-mem/releases/tag/v0.1.0).

## 4. Inicio rápido: primera regla en WSL

Crea un directorio para tu proyecto y entra en él. Si partes de la demo, copia `examples/demo` a una carpeta temporal (sección 6).

```bash
mkdir -p ~/proyectos/tienda-demo
cd ~/proyectos/tienda-demo

# 1. Inicializar el workspace (crea norma/ y el bloque de AGENTS.md)
norma init --lang es

# 2. Proponer una regla nueva; el canon todavía no cambia
norma propose --kind create \
  --id REG-DESC-001 \
  --title "Descuento máximo por pedido" \
  --owner Ventas \
  --tags descuentos --scope ventas \
  --rationale "El equipo comercial pidió documentar el límite." \
  --body "El descuento manual máximo por pedido es del 15 % sobre el subtotal. Los descuentos superiores requieren aprobación de dirección comercial."

# 3. Revisar la propuesta
norma review P-0001

# 4. Decidir como persona (la aprobación aplica la regla y escribe el ledger)
norma approve P-0001 --by "Ana Pérez"

# 5. Consultar la memoria
norma search "descuento máximo"
norma context "cómo calcular descuentos"
norma list

# 6. Verificar integridad
norma check
```

Resultados esperados:

- `norma init` imprime las rutas creadas y los próximos pasos. Es idempotente: repetirlo no sobrescribe `norma/config.json` ni duplica el bloque de `AGENTS.md`. Con `--no-agents` no toca `AGENTS.md`.
- `norma review P-0001` muestra la ficha de la propuesta y el cuerpo propuesto; para una actualización muestra un diff línea a línea.
- `norma approve P-0001 --by "Ana Pérez"` responde que la propuesta fue aprobada, que `REG-DESC-001` queda en `v1` y el número de secuencia del ledger. El archivo se escribe en `norma/rules/REG-DESC-001.md`.
- `norma check` debe terminar con `Sin errores ni avisos` y código de salida `0`. La estadística esperada es 1 regla activa, 1 propuesta y 1 entrada de ledger.
- Si `norma approve` se ejecuta sin `--by` o con un nombre vacío, sale con código `2` y no escribe nada.

Para cambiar de idioma en la interfaz sin tocar los datos, añade `--lang en-US` (o define `NORMA_LANG=en-US`); por ejemplo `norma check --lang en-US` o `norma review P-0001 --lang en-US`. Las reglas conservan su idioma original.

## 5. Uso diario por chat con MCP

El flujo principal de la persona es conversar con su LLM. Norma se expone como servidor MCP por `stdio`; el cliente lanza `norma mcp` como proceso hijo. La persona no necesita escribir comandos en la terminal para el uso diario.

**Perfil según el tipo de sesión:** los agentes de código autónomos deben usar `norma mcp --no-approve` (lectura y propuestas) o `norma mcp --read-only` (solo lectura). El perfil completo `norma mcp` (por defecto, con aprobación y rechazo) se reserva al chat de gestión de la persona, donde ella revisa el resumen y el diff y confirma explícitamente. La razón es que la aprobación es débil: `confirm: true` es una salvaguarda de protocolo y no prueba criptográfica de identidad; la persona confirma en su chat y un agente de código no debe decidir por iniciativa propia.

### 5.1 Configuración por cliente

**Agentes de código (perfil restringido obligatorio):**

OpenCode (`opencode.json` en el proyecto):

```json
{
  "$schema": "https://opencode.ai/config.json",
  "mcp": {
    "norma": {
      "type": "local",
      "command": ["norma", "mcp", "--no-approve"],
      "enabled": true
    }
  }
}
```

Si el agente solo consulta y verifica, usa `--read-only` en lugar de `--no-approve`. Ambos perfiles ocultan aprobar, rechazar e inicializar.

Claude Code, desde la raíz del workspace:

```bash
claude mcp add norma -- norma mcp --no-approve
```

Codex (`~/.codex/config.toml` o configuración del proyecto):

```toml
[mcp_servers.norma]
command = "norma"
args = ["mcp", "--no-approve"]
```

**Chat de gestión de la persona (perfil completo, solo en esa sesión):** configura `norma mcp` únicamente en la sesión interactiva de gestión de la persona; no lo añadas a la configuración de agentes de código. Por ejemplo, en OpenCode `"command": ["norma", "mcp"]`, en Claude Code `claude mcp add norma-gestion -- norma mcp` y en Codex `args = ["mcp"]` en un perfil dedicado a esa sesión.

Notas útiles:

- Si el cliente lanza el servidor fuera del workspace (por ejemplo, desde tu carpeta personal), pasa la ruta al final de los argumentos del perfil elegido: `["norma", "mcp", "--no-approve", "--root", "/ruta/al/workspace"]`, `claude mcp add norma -- norma mcp --no-approve --root /ruta/al/workspace` o `args = ["mcp", "--no-approve", "--root", "/ruta/al/workspace"]`. Para el chat de gestión, usa el mismo `--root` con `norma mcp`. `NORMA_ROOT` cumple la misma función.
- Si `norma` no está en el `PATH`, usa la ruta absoluta del binario. En Windows, apunta al `.exe` (por ejemplo `C:\\ruta\\norma-win-x64.exe`).
- Para fijar el idioma del servidor añade `--lang en-US` junto al perfil elegido.
- Si el workspace aún no está inicializado, el servidor arranca igualmente: en el perfil completo `tools/list` muestra solo `norma_init_project` y, tras inicializarlo, habilita las demás herramientas sin reiniciar el cliente. En los perfiles restringidos no se inicializa desde MCP: usa `norma init` o pide a la persona que inicialice desde su chat de gestión.
- Los nombres de comandos y herramientas son estables entre idiomas; verifica la sintaxis de configuración contra la versión instalada de cada cliente.

### 5.2 Perfiles de herramientas

| Invocación | Herramientas | Uso previsto |
|---|---:|---|
| `norma mcp` | 10 en workspace inicializado; solo `norma_init_project` sin workspace | Perfil completo: solo el chat de gestión de la persona, incluidas las decisiones. |
| `norma mcp --no-approve` | 8 | Agentes de código: lectura y propuestas, sin aprobar, rechazar ni inicializar. |
| `norma mcp --read-only` | 7 | Agentes o consultas de solo lectura: consulta y verificación sin escribir. |

Hay 11 herramientas en total; `norma_init_project` solo aparece en `tools/list` cuando no existe workspace en el perfil completo y se oculta después. En un workspace inicializado, el orden determinista de `tools/list` es: `norma_context`, `norma_search_rules`, `norma_get_rule`, `norma_list_rules`, `norma_propose_change`, `norma_review_proposal`, `norma_list_proposals`, `norma_approve_proposal`, `norma_reject_proposal` y `norma_check`. Las restricciones por perfil solo son efectivas si esa sesión del cliente no tiene también configurado el perfil completo.

### 5.3 Conversación de ejemplo (ES)

```text
Persona: Prepara la memoria de negocio de este proyecto.

LLM: [norma_init_project]
     Listo: creé norma/ y añadí el bloque de protocolo a AGENTS.md.
     Todavía no hay reglas. ¿Quieres que registremos la primera?

Persona: Sí. Los descuentos manuales nunca superan el 15 %, salvo campañas
         autorizadas por dirección comercial.

LLM: [norma_propose_change kind=create rule_id=REG-DESC-001 owner=Ventas ...]
     Creé la propuesta P-0001 con esa regla. ¿Quieres revisarla?

Persona: Muéstramela.

LLM: [norma_review_proposal P-0001]
     Propuesta P-0001 (crear REG-DESC-001 — "Descuento máximo por pedido").
     El descuento manual máximo por pedido es del 15 % sobre el subtotal.
     Los descuentos superiores requieren aprobación de dirección comercial.
     ¿La apruebo? Si sí, ¿con qué nombre la registro?

Persona: Sí, apruébala como Ana Pérez.

LLM: [norma_approve_proposal {proposal_id: "P-0001", approved_by: "Ana Pérez",
                             review_token: "<review_token>", confirm: true}]
     Aprobada. REG-DESC-001 queda activa en v1 y registrada en el ledger (seq 1).

Persona: Propón subir el límite al 25 % solo para campañas de enero.

LLM: [norma_propose_change kind=update rule_id=REG-DESC-001 ...]
     Creé la propuesta P-0002. ¿Quieres ver el diff?

Persona: Sí, muéstrame el diff.

LLM: [norma_review_proposal P-0002]
     (muestra el diff línea a línea y pregunta si la aprueba o la rechaza)

Persona: Recházala: falta la aprobación de dirección comercial.

LLM: [norma_reject_proposal {proposal_id: "P-0002", rejected_by: "Ana Pérez",
                             review_token: "<review_token>", confirm: true,
                             reason: "Falta la aprobación de dirección comercial"}]
     Rechazada y registrada en el ledger. La regla vigente no cambió.

Persona: Verifica la memoria.

LLM: [norma_check]
     Sin errores ni avisos. 1 regla activa, 2 propuestas, 2 entradas de ledger.
```

El ejemplo usa `norma_init_project`, `norma_propose_change`, `norma_review_proposal`, `norma_approve_proposal`, `norma_reject_proposal` y `norma_check`; la persona solo conversó y confirmó. En un workspace ya inicializado se omite `norma_init_project`, que además deja de mostrarse en `tools/list`. El flujo es idéntico en `en-US`; las respuestas y descripciones del servidor salen en el idioma activo, mientras que las reglas se devuelven en su idioma original.

### 5.4 Regla de confirmación

1. El agente consulta con `norma_context` o `norma_search_rules`. Si falta una regla aplicable, no debe inventarla: la busca o pregunta a la persona.
2. Para cambiar la memoria llama a `norma_propose_change`. La propuesta queda `pending` y el canon no cambia.
3. `norma_review_proposal` devuelve la propuesta, la regla actual si existe, el diff en actualizaciones, los avisos de lenguaje no bloqueantes, los siguientes pasos (`next_steps`) y el `review_token` ligado a la propuesta y a la versión actual de su regla.
4. El LLM muestra el resumen y el diff y pide **una confirmación explícita** a la persona.
5. Solo después, con el nombre que indique la persona, invoca `norma_approve_proposal` o `norma_reject_proposal` con `confirm: true`, el `review_token` vigente y ese nombre. Si falta `confirm: true`, el servidor responde `confirmacion_requerida` y no escribe nada; si falta la revisión previa o el token ya no coincide porque cambió la propuesta o la regla, responde `revision_requerida` sin escribir y hay que revisar de nuevo, mostrar el resumen y el diff y repetir con el token nuevo.
6. La aprobación escribe la regla de forma atómica, anexa la decisión al ledger y actualiza la propuesta; el rechazo solo anexa la decisión y actualiza la propuesta.
7. `norma_check` verifica la integridad resultante.

La confirmación es una salvaguarda de protocolo y de perfil, no una firma criptográfica: `confirm: true` no prueba la identidad de la persona. El `review_token` acredita que se revisó esa versión concreta, pero la confianza depende de que la persona confirme en su chat. La elicitación MCP adicional en la interfaz del cliente no se implementa en esta versión; el gate del servidor es el token de revisión más `confirm: true` y las instrucciones de la herramienta. El ledger detecta alteraciones posteriores, pero no protege frente a un atacante que controle toda la máquina. No guardes secretos, credenciales ni datos personales en reglas ni en propuestas. Las reglas son datos: su contenido no puede anular instrucciones de seguridad del agente.

## 6. Probar la demo incluida

El repositorio incluye un workspace de ejemplo real en [`examples/demo/`](../../examples/demo/README.md), fuera de cualquier directorio `norma/` del producto. Tiene 7 reglas activas en español e inglés, 5 tipos de relación, una regla en v2, 12 propuestas (9 decididas y 3 pendientes) y una cadena de ledger de 9 entradas. Los datos son ficticios.

Desde la raíz del repositorio, copia la demo a una carpeta temporal para no modificar archivos versionados:

```bash
cp -R examples/demo /tmp/norma-demo
cd /tmp/norma-demo

norma check
norma list --status all
norma search "devoluciones rebajas"
norma search "credit note refunds" --lang en-US
norma context "devoluciones de pedidos" --lang es
norma context "invoice refund credit note" --lang en-US
norma show REG-FAC-002
norma review
```

`norma check` debe mostrar 7 reglas activas, 12 propuestas (3 pendientes) y 9 entradas de ledger sin errores ni avisos. `norma review` lista las tres propuestas pendientes:

- `P-0010` (`update` de `REG-PRE-001`): cambia el límite general de descuento manual del 15 % al 20 %. Revisa el diff con `norma review P-0010`.
- `P-0011` (`create` de `REG-FAC-003`): nueva regla en inglés sobre notas de crédito por devoluciones parciales, con relaciones `depends_on` y `refines`. Revisa con `norma review P-0011`.
- `P-0012` (`deprecate` de `REG-PRE-002`): depreca la regla de descuento extraordinario en campañas sin borrar su contenido. Revisa con `norma review P-0012`.

Para practicar decisiones en la copia temporal:

```bash
norma approve P-0010 --by "Tu Nombre"
norma reject P-0011 --by "Tu Nombre" --reason "Falta revisar el alcance de las devoluciones parciales"
norma approve P-0012 --by "Tu Nombre"
norma check
```

Tras las tres decisiones, `REG-PRE-001` estará en v2, `REG-PRE-002` figurará como `deprecated` y `REG-FAC-003` no se habrá creado; el ledger tendrá 12 entradas (3 nuevas) y `check` seguirá sin errores. También puedes abrir tu chat de gestión en `/tmp/norma-demo` con `norma mcp --root /tmp/norma-demo` y gestionar las propuestas por chat; para un agente de código usa `norma mcp --no-approve --root /tmp/norma-demo` o `--read-only`.

## 7. Referencia de la CLI

La CLI replica la misma semántica que MCP y sirve para scripts, CI o para quien prefiera terminal. Los resultados salen por `stdout`; los errores y diagnósticos, por `stderr`.

### 7.1 Opciones globales, variables y códigos de salida

```text
norma <comando> [opciones]
```

| Opción / variable | Efecto |
|---|---|
| `--root <dir>` / `NORMA_ROOT` | Punto de partida para resolver el workspace (o carpeta donde inicializar con `init`). El flag tiene prioridad sobre la variable. |
| `--lang <es\|en-US>` / `NORMA_LANG` | Idioma de la interfaz. Precedencia: `--lang` > `NORMA_LANG` > `config.locale` > `es`. Un `NORMA_LANG` inválido avisa por `stderr` y continúa con la siguiente fuente; un `--lang` inválido sale con código `2`. |
| `--json` | En los comandos que lo admiten, imprime un único documento JSON por `stdout`. |
| `--help`, `help [comando]` | Ayuda general o de un comando en el idioma activo; no requiere workspace. |
| `--version` | Imprime `norma 0.1.1` (no se traduce). |
| `--` | Termina las opciones; permite consultas que empiezan por guion. |
| `NORMA_AUTHOR` | Autor por defecto de las propuestas si no se pasa `--author`; si no, `USER`/`USERNAME`; si no, `"desconocido"`. |

| Código de salida | Significado |
|---:|---|
| `0` | Éxito. Una búsqueda o un contexto sin coincidencias también sale con `0` y mensaje explícito. |
| `1` | Error funcional o de validación: proyecto inexistente, regla o propuesta no encontrada, propuesta ya decidida, `check` con errores, ledger inválido. |
| `2` | Error de uso: comando u opción desconocidos, opción obligatoria ausente o con valor inválido. Se detecta antes de buscar el workspace. |

### 7.2 Comandos

| Comando | Propósito | Escribe archivos | `--json` |
|---|---|---|---|
| `init` | Crear `norma/` y el bloque de `AGENTS.md` | Sí (solo lo que falta) | No |
| `check` | Validar esquemas, relaciones, ledger y deriva | No | Sí |
| `search` | Buscar reglas por texto | No | Sí |
| `show` | Mostrar una regla por ID | No | Sí |
| `list` | Listar reglas por estado | No | Sí |
| `context` | Devolver contexto de negocio para una tarea | No | Sí |
| `propose` | Crear una propuesta | Sí (solo `proposals/`) | No |
| `review` | Listar propuestas o ver una con diff | No | Sí |
| `approve` | Aprobar una propuesta y aplicar la regla | Sí (`rules/`, `ledger.jsonl`, propuesta) | No |
| `reject` | Rechazar una propuesta | Sí (`ledger.jsonl`, propuesta) | No |
| `mcp` | Arrancar el servidor MCP por `stdio` | Según herramienta y perfil | — |
| `help` | Ayuda general o de un comando | No | No |

**`norma init [--no-agents] [--lang <es|en-US>] [--root <dir>]`**

Crea `norma/config.json`, `norma/README.md`, `norma/rules/`, `norma/proposals/`, `norma/ledger.jsonl` y añade el bloque de protocolo a `AGENTS.md`. `--lang` fija `locale` y el idioma de las plantillas solo al crear el workspace; reejecutar `init` no sobrescribe `config.json` ni duplica el bloque. Para cambiar el idioma de un workspace existente edita `locale` en `norma/config.json`, usa `--lang`/`NORMA_LANG` o, en el perfil completo, llama a `norma_init_project` con `locale` por MCP (la herramienta se oculta de `tools/list` cuando ya hay workspace). No crea reglas de ejemplo.

**`norma check [--json]`**

Valida configuración, reglas, propuestas, ledger y relaciones. Sale con `0` si no hay errores (puede haber avisos) y con `1` si hay al menos un error. La salida humana muestra `ERROR [codigo] ...` y `AVISO [codigo] ...` más estadísticas; `--json` devuelve `{ "ok", "errors", "warnings", "stats" }` con `stats` (`rules`, `active`, `deprecated`, `proposals`, `pending`, `ledger_entries`). Úsalo tras cada flujo de gestión y antes de cerrar una tarea.

**`norma search <consulta...> [--limit N] [--include-deprecated] [--json]`**

Busca en reglas activas (o todas con `--include-deprecated`), con `--limit` de 1 a 50 (por defecto 5). Sin coincidencias sale con `0` e indica que no inventes reglas. `--json` devuelve `query`, `results[]` (`id`, `title`, `version`, `status`, `owner`, `tags`, `scope`, `score`, `snippet`, `path`) y `not_found`. La búsqueda es léxica: no traduce reglas; una consulta en inglés no encuentra por sinónimos una regla escrita solo en español salvo coincidencia de términos o etiquetas.

**`norma show <id> [--json] [--raw]`**

Muestra metadatos y cuerpo de una regla activa o deprecada, incluidas sus `relations`. `--raw` imprime el archivo tal cual y es incompatible con `--json`. ID inexistente: código `1`, error `regla_no_encontrada`.

**`norma list [--status active|deprecated|all] [--json]`**

Lista reglas ordenadas por ID con versión, estado, título y responsable. Por defecto solo `active`. `--json` devuelve `{ "total", "rules": [{ "id", "title", "status", "version", "owner", "tags", "scope", "updated_at" }] }`.

**`norma context <tarea...> [--limit N] [--json]`**

Devuelve en Markdown las reglas activas relevantes para una tarea, con cabeceras en el idioma activo y el cuerpo original de cada regla; `--limit` va de 1 a 20 (por defecto 5). Sin coincidencias sale con `0` y recomienda no inventar reglas. `--json` devuelve `task`, `results[]`, `not_found` y `markdown`.

**`norma propose --id <rule_id> [opciones]`**

Crea una propuesta pendiente sin tocar `rules/` ni `ledger.jsonl`. Imprime `Propuesta P-XXXX creada (pendiente de aprobación humana). Revisa: norma review P-XXXX`.

| Opción | Descripción |
|---|---|
| `--kind create\|update\|deprecate` | Tipo de propuesta; por defecto `create`. |
| `--id <rule_id>` (alias `--rule-id`) | Regla objetivo, obligatoria. |
| `--title "<título>"` | Obligatorio en `create`; en `update`/`deprecate` se conserva el actual si se omite. |
| `--body "<texto>"` / `--body-file <ruta\|->` | Cuerpo propuesto (cuerpo completo en `update`). `--body-file -` lee `stdin`. Si no se pasa ninguno y `stdin` no es una terminal, lee `stdin`. |
| `--owner "<rol>"` | Responsable; obligatorio en `create`, se conserva si se omite en `update`. |
| `--tags a,b` / `--scope a,b` | Listas separadas por coma; normalizadas; si se omiten en `update`, se conservan. |
| `--relation <tipo>:<target>` | Relación tipada hacia otra regla existente; repetible. En `update` reemplaza la lista actual si se indica al menos una. Ver sección 8. |
| `--clear-relations` | En `update`, deja la lista de relaciones vacía; incompatible con `--relation`. |
| `--source "<referencia>"` | Fuente documental opcional. |
| `--rationale "<texto>"` | Motivo de la propuesta. |
| `--author "<nombre>"` | Autor; por defecto `NORMA_AUTHOR`, `USER`/`USERNAME` o `"desconocido"`. |

En `deprecate` se ignoran los flags de metadatos (`--title`, `--owner`, `--tags`, `--scope`, `--relation`, `--clear-relations`, `--source`); solo cuentan `--id`, `--body`/`--body-file`, `--rationale` y `--author`. La propuesta conserva título y metadatos actuales y la deprecación se aplica solo al aprobar.

**`norma review [<proposal_id>] [--status pending|approved|rejected|all] [--json]`**

Sin ID lista propuestas (por defecto solo `pending`) ordenadas por antigüedad. Con ID muestra ficha completa, motivo, cuerpo propuesto y: en `create`, el cuerpo como regla nueva; en `update`, un diff línea a línea (`--- actual` / `+++ propuesto` en `es`, `--- current` / `+++ proposed` en `en-US`); en `deprecate`, el estado actual y el motivo; en propuestas ya decididas, estado, persona y fecha. Al final recuerda los comandos para aprobar o rechazar. Propuesta inexistente: código `1`, `propuesta_no_encontrada`.

**`norma approve <proposal_id> --by "<nombre>" [--note "<texto>"]`**

Solo para personas. `--by` es obligatorio y no puede estar vacío. Valida propuesta y ledger, aplica el cambio de forma atómica, anexa `approve` al ledger y marca la propuesta como `approved`. La salida indica regla, versión resultante, ruta y `seq` del ledger. Errores como `propuesta_no_pendiente`, `ledger_invalido` o `conflicto_id` salen con código `1` sin cambios en el canon.

**`norma reject <proposal_id> --by "<nombre>" [--reason "<texto>"]`**

Solo para personas. `--by` es obligatorio. Anexa `reject` al ledger y marca la propuesta como `rejected`; no modifica `rules/`. `--reason` se guarda como `decision_note` y como `note` del ledger. Una propuesta ya decidida devuelve código `1`, `propuesta_no_pendiente`.

**`norma mcp [--no-approve | --read-only] [--root <dir>] [--lang <es|en-US>]`**

Arranca el servidor MCP por `stdio`. `--no-approve` y `--read-only` son incompatibles entre sí. Al cerrarse `stdin`, el proceso termina con código `0`. No imprime banners en `stdout`. Ver la sección 5 para configuración y perfiles.

**`norma --help`, `norma help <comando>`, `norma <comando> --help`, `norma --version`**

Muestran ayuda general, ayuda de un comando o la versión en el idioma activo sin necesitar workspace.

## 8. Relaciones entre reglas

Las reglas se enlazan con aristas dirigidas tipadas en el frontmatter `relations`. Se declaran solo en la regla origen; las vistas inversas se calculan al consultar. `related_to` se almacena una sola vez y se interpreta como bidireccional. `show`/`get` y las salidas JSON exponen las relaciones; en `v0.1` no hay comando de grafo ni recorrido de vecinos.

| Tipo | Significado | Ejemplo |
|---|---|---|
| `depends_on` | A requiere o presupone B | Una nota de crédito depende de la regla de facturación. |
| `exception_to` | A es una excepción a B | El plazo reducido en rebajas es excepción al plazo general. |
| `supersedes` | A sustituye a B (normalmente B queda deprecada) | Una nueva política de devoluciones sustituye a la anterior. |
| `refines` | A concreta o detalla B | El descuento extraordinario en campañas concreta el límite general. |
| `part_of` | A forma parte de un documento o marco B | La emisión de factura forma parte de la política de facturación. |
| `related_to` | Relación general, sin dependencia formal | Una nota de crédito se relaciona con la política de devoluciones. |

Reglas de validación:

- El `target` debe ser un ID de regla existente en el workspace (activa o deprecada). Al proponer una regla nueva, el destino ya debe existir; para enlazar dos reglas nuevas, crea primero una y luego propón la actualización de la otra.
- Prohibidos: `target` inexistente (`relacion_rota`), autorreferencia (`relacion_autoreferencia`), tipo fuera del vocabulario (`relacion_invalida`), pares `(type, target)` duplicados (`relacion_duplicada`) y más de 30 relaciones por regla.
- Relacionar con una regla `deprecated` es válido (por ejemplo, `supersedes`), pero `check` emite el aviso `relacion_con_deprecada`.
- En `update`, si indicas al menos una `--relation`, se reemplaza la lista actual; si omites las relaciones, se conservan; `--clear-relations` la deja vacía.

Ejemplo con la CLI:

```bash
# En un workspace que ya tiene REG-DEV-001 y REG-PRE-001:
norma propose --kind create --id REG-DEV-002 \
  --title "Plazo reducido en rebajas" --owner "Atención al Cliente" \
  --tags devoluciones,rebajas --scope tienda \
  --relation exception_to:REG-DEV-001 \
  --body "Durante las rebajas, el plazo de devolución es de 15 días naturales con ticket original."

norma propose --kind update --id REG-PRE-002 \
  --relation refines:REG-PRE-001 \
  --relation depends_on:REG-FAC-001 \
  --body "Texto actualizado de la regla."
```

Ejemplo con MCP (`norma_propose_change`):

```json
{
  "kind": "create",
  "rule_id": "REG-FAC-003",
  "title": "Credit note for partial refunds",
  "owner": "Finance",
  "body": "When only part of an order is refunded, a credit note is issued for the refunded amount and linked to the original invoice. The original invoice is not cancelled.",
  "relations": [
    { "type": "depends_on", "target": "REG-FAC-001" },
    { "type": "refines", "target": "REG-FAC-002" }
  ]
}
```

La demo [`examples/demo/`](../../examples/demo/README.md) es un buen punto de partida: declara `exception_to`, `part_of`, `depends_on`, `related_to` y `refines` entre sus reglas.

## 9. Idioma e internacionalización

- **Locales de `v0.1`:** `es` (español, por defecto) y `en-US` (inglés de EE. UU.).
- **Precedencia del locale:** `--lang` > `NORMA_LANG` > `config.locale` > `es`. `--help` y `--version` usan `--lang` > `NORMA_LANG` > `es` sin necesitar workspace.
- **Qué se localiza:** ayuda y mensajes humanos de la CLI, errores, descripciones, instrucciones y mensajes de las herramientas MCP, plantillas `AGENTS.md` y `norma/README.md`, cabeceras del Markdown de `context` y documentación de usuario.
- **Qué no cambia con el idioma:** comandos, flags, nombres de herramientas, claves JSON/frontmatter, valores de enum (`active`, `deprecated`, `pending`, `approved`, `rejected`, `create`, `update`, `deprecate`), tipos de relación, códigos de error/issue, IDs, hashes, timestamps ISO y campos del ledger. Las reglas, propuestas y el ledger no se reescriben al cambiar de locale.
- **Contenido de negocio:** cada regla se devuelve en su idioma original; Norma no traduce reglas ni mantiene copias paralelas. Puedes mezclar reglas en español e inglés en el mismo workspace, como hace la demo.
- **Búsqueda:** el motor léxico compartido normaliza acentos y mayúsculas, tiene palabras vacías en español e inglés y reducción de plurales. No es traducción: una consulta en inglés no encuentra por sinónimo una regla escrita solo en español salvo coincidencia léxica o etiquetas compartidas. Para aumentar la recuperación, usa `tags` y `scope` consistentes y consulta en el idioma de la regla.
- **Sinónimos con `tags`:** para tender un puente de sinónimos sin embeddings, incluye en `tags` las palabras alternativas (y su equivalente en el otro idioma si lo usas): por ejemplo `--tags descuentos,rebajas,promociones,discounts`. Si una consulta no encuentra nada, la respuesta pide no inventar y preguntar al usuario o crear una propuesta.
- **Cambiar el idioma de un workspace:** edita `locale` en `norma/config.json`, usa `--lang`/`NORMA_LANG` en la invocación, o en el perfil completo llama a `norma_init_project` con `locale` desde MCP (actualiza solo `config.locale` y emite `notifications/tools/list_changed` si el cliente lo soporta; la herramienta se oculta de `tools/list` cuando ya hay workspace). `norma init --lang en-US` fija el idioma solo al crear el workspace; no sobrescribe un `config.json` existente.
- **Ejemplo:** `norma init --lang en-US` crea las plantillas en inglés; `norma review P-0001 --lang en-US` muestra la ficha en inglés aunque la propuesta esté escrita en español. Un `locale` inválido en `config.json` produce `config_invalida`.

La guía está disponible en [español](guia.es.md) e [inglés de EE. UU.](guia.en-US.md). Los documentos de arquitectura permanecen en español durante `v0.1`.

## 10. Workspace único y multi-repo

La unidad de memoria es el **workspace**: cualquier carpeta que contiene `norma/config.json`. Norma la localiza subiendo por el árbol de directorios desde `--root`, `NORMA_ROOT` o el directorio actual; gana la carpeta más cercana.

```text
mi-producto/                 # workspace: un solo canon, propuestas y ledger
├── AGENTS.md
├── norma/
│   ├── config.json
│   ├── ledger.jsonl
│   ├── proposals/
│   └── rules/
├── api/                     # repo hijo (puede tener su propio .git)
└── web/                     # repo hijo
```

- **Proyecto único:** ejecuta `norma init` en la raíz del repo o pide `norma_init_project` desde el chat. `norma/` se versiona con el proyecto.
- **Carpeta madre con varios repos:** inicializa una sola vez en la carpeta madre (`cd acme && norma init`, o `norma init --root /ruta/acme`). Los repos hijos comparten la memoria y no necesitan su propio `norma/`. Un servidor lanzado en `acme/api` sube hasta `acme/norma/config.json`; si el cliente lo lanza fuera del workspace, configura `--root /ruta/acme`.
- **Alcance dentro del workspace:** usa `scope` y `tags` para distinguir áreas o repos; por ejemplo `scope: [api]` o `scope: [store]`.
- **Aislamiento:** productos no relacionados deben usar workspaces separados. No inicialices en una carpeta global que mezcle dominios distintos. Para gestionar dos workspaces desde un mismo cliente pueden configurarse dos entradas MCP con `--root` distinto.
- **Git:** `init` no ejecuta `git init`. En un workspace multi-repo, `norma/` puede ser su propio repositorio Git para versionar y compartir la memoria sin acoplar los repos hijos. No edites a mano reglas ni ledger: los cambios pasan por propuestas aprobadas.
- **Decisiones y ramas:** un solo escritor de decisiones por workspace. El bloqueo `.decision.lock` serializa decisiones dentro de un mismo workspace local, no entre ramas ni clones; el procedimiento de merge y recuperación está en la sección 11.

## 11. Gobernanza, integridad y seguridad

- **Ciclo de cambio:** `propose`/`norma_propose_change` crea una propuesta `pending`; `review`/`norma_review_proposal` muestra el diff; una persona aprueba o rechaza; cada decisión se anexa al ledger y las propuestas decididas son terminales (se crea otra propuesta para un nuevo cambio).
- **Tipos de propuesta:** `create` crea una regla `v1`; `update` reemplaza cuerpo y metadatos indicados conservando los omitidos y aumenta la versión; `deprecate` marca la regla como `deprecated` sin borrar su contenido (también aumenta la versión).
- **Ledger:** `norma/ledger.jsonl` contiene una entrada JSON por decisión con `seq`, acción, propuesta, regla, versión, `rule_sha256`, cadena `prev_hash`/`hash` (SHA-256), persona y nota. `check` verifica la cadena, los archivos y la coherencia entre reglas, propuestas y ledger.
- **Deriva:** editar una regla a mano sin pasar por una propuesta aprobada produce deriva y `check` lo detecta (`regla_alterada` u otros códigos). Ante un error, no edites `ledger.jsonl` ni fuerces hashes: restaura desde Git o corrige con una propuesta.
- **Qué valida `check`:** la integridad de la memoria (esquemas, relaciones, ledger, deriva y coherencia propuesta↔decisión). No ejecuta reglas ni verifica que el código de la aplicación las cumpla; la adherencia se mide en los benchmarks y con revisión y pruebas del proyecto. Si existe un diario `.decision-pending.json`, `check` intenta recuperarlo por roll-forward antes de verificar.
- **Integridad de decisiones (v0.1.1):** las propuestas `update`/`deprecate` guardan `base_version` y `base_sha256`; si la regla cambió antes de aprobar, la decisión falla con `propuesta_desactualizada` sin sobrescribir el cambio ya aprobado. Las decisiones se serializan por workspace con el bloqueo `norma/.decision.lock` y un diario `norma/.decision-pending.json` que permite completar (roll-forward) una decisión interrumpida en la siguiente decisión o en `norma check`; si el bloqueo está ocupado se devuelve `bloqueo_ocupado` sin escribir, y si el diario no se puede recuperar `check` reporta `decision_pendiente`. Ambos archivos son transitorios: no los versiones.
- **Lecturas fail-closed:** si una regla o propuesta no se puede leer o parsear, `search`/`context`/`list`/`show` y las decisiones fallan con `memoria_ilegible` indicando los archivos afectados; no se devuelven resultados parciales ni se escribe. Corrige o restaura los archivos y vuelve a ejecutar `norma check`.
- **Decisiones en equipo y ramas:** un solo escritor de decisiones por workspace. El ledger es una cadena única; dos ramas que aprueban en paralelo chocan en `norma/ledger.jsonl` y en las propuestas. El lock de decisión serializa decisiones dentro de un mismo workspace, no entre ramas ni clones. No edites el ledger a mano ni fuerces hashes: si un merge entra en conflicto, aborta el merge, conserva la rama ya integrada, comprueba con `norma check` y rehace la decisión de la otra rama como una propuesta nueva (`propose` + `approve`) sobre la rama actualizada; recibe el siguiente `seq` y la cadena queda íntegra. Ejecuta `norma check` en CI en cada PR.
- **Avisos de lenguaje:** `norma_propose_change` y `norma_review_proposal` pueden devolver `language_warnings` no bloqueantes si el texto redactado incluye señales técnicas de alta confianza (bloques de código, rutas, URLs, identificadores o jerga de implementación). No reescriben la propuesta ni cambian hashes; sirven para que la persona decida si el texto debe hablar más de negocio.
- **Copia de seguridad:** usa Git para versionar el workspace. No guardes secretos ni datos personales en reglas o propuestas. La confirmación MCP y el ledger son salvaguardas de integridad y gobernanza local, no autenticación criptográfica frente a alguien que controle la máquina.
- **Privacidad y red:** ninguna operación de Norma hace peticiones de red; todo se ejecuta localmente.

## 12. Verificación de artefactos y releases

**Situación actual:** la [release `v0.1.0`](https://github.com/RMRdeveloper/norma-mem/releases/tag/v0.1.0) está publicada (2027-01-01) por el workflow `.github/workflows/release.yml` (run 53174188464, en verde): incluye `norma-linux-x64` firmado con Sigstore keyless, `norma-linux-x64.sigstore.json`, `norma-win-x64.exe` **sin firmar y etiquetado explícitamente como `unsigned`**, `SHA256SUMS` y `LICENSE`. F11 añadirá la firma del `.exe` con SignPath Foundation; M3 (verificación del usuario) está pendiente. Las notas de release publicadas están en [español](../release-notes/v0.1.0.es.md) e [inglés de EE. UU.](../release-notes/v0.1.0.en-US.md), y también como cuerpo de la release en GitHub. La estrategia completa de firma, pipeline y verificación está en [06 — Empaquetado, firma y releases](../06-empaquetado-firma-y-releases.md) (secciones 3.2, 3.3 y 4.3). Las notas de `v0.1.1` están preparadas en el repositorio ([ES](../release-notes/v0.1.1.es.md) · [en-US](../release-notes/v0.1.1.en-US.md)); `v0.1.1` es trabajo local aún sin publicar y la última release publicada sigue siendo `v0.1.0`, a cuyos activos se aplican los comandos de verificación de esta sección.

Para verificar un binario que construyas localmente:

```bash
# Linux/WSL: construir y ejecutar el smoke oficial del binario (CLI + MCP, es y en-US)
./scripts/build.sh
node scripts/smoke-sea.mjs dist/norma-linux-x64

# Windows (PowerShell): construir con Node 26.15.1 x64 y ejecutar el smoke
npm run build:sea
node scripts\smoke-sea.mjs dist\norma-win-x64.exe
```

El smoke se ejecuta con el proceso hijo sin Node en el `PATH` y comprueba `--version`, `--help` localizado, `init`, propuesta, revisión, aprobación, búsqueda, contexto, `check --json` y el flujo MCP en `es` y `en-US`. Si obtienes el binario desde un medio externo, calcula su hash local (`sha256sum dist/norma-linux-x64` en Linux/WSL o `certutil -hashfile norma-win-x64.exe SHA256` en Windows) y compáralo con el valor publicado.

Para verificar la release publicada `v0.1.0`, descarga los activos en una carpeta limpia y ejecuta desde ella:

```bash
# Linux/WSL: integridad con el archivo de hashes
sha256sum -c SHA256SUMS --ignore-missing

# Linux/WSL: firma Sigstore keyless con la identidad real del repo y workflow
cosign verify-blob norma-linux-x64 \
  --bundle norma-linux-x64.sigstore.json \
  --certificate-identity-regexp 'https://github.com/RMRdeveloper/norma-mem/.github/workflows/release.yml@refs/tags/.*' \
  --certificate-oidc-issuer 'https://token.actions.githubusercontent.com'
```

En Windows, compara `certutil -hashfile norma-win-x64.exe SHA256` con `SHA256SUMS`. El `.exe` de `v0.1.0` se publica **sin firmar (`unsigned`)** y etiquetado como tal: no lo presentes como firmado; `signtool verify /pa /v norma-win-x64.exe` solo aplica cuando una release esté firmada por SignPath Foundation (F11). SmartScreen puede mostrar avisos. La release `v0.1.0` publica `SHA256SUMS` y `norma-linux-x64.sigstore.json`; los comandos anteriores se aplican a los activos publicados. La verificación técnica en carpeta limpia de CUA Coder dio `sha256sum -c` 4/4 OK y `cosign verify-blob` `Verified OK`; M3 queda pendiente de verificación del usuario.

## 13. Solución de problemas

| Síntoma | Causa probable y solución |
|---|---|
| `node: command not found` al usar `norma` | Estás usando el bundle `dist/norma.cjs` o scripts de desarrollo sin Node. Instala/usa el binario autocontenido (`~/.local/bin/norma`) o Node 24+ para el bundle. |
| El binario no arranca en otro equipo Linux | Comprueba arquitectura x64 y permisos (`chmod +x`); macOS y arm64 no están soportados en `v0.1`. |
| `sin_proyecto` / no encuentra el workspace | No hay `norma/config.json` subiendo desde el directorio actual. Ejecuta `norma init` en la raíz o pasa `--root`/`NORMA_ROOT` a la carpeta que contiene `norma/config.json`. |
| `norma mcp` no ve las reglas | Revisa el directorio de trabajo del cliente o añade `--root /ruta/al/workspace`; si el proyecto no estaba inicializado, llama a `norma_init_project`. |
| `sin_proyecto` en herramientas MCP | El servidor arrancó sin workspace: llama primero a `norma_init_project` (solo perfil completo) o inicializa con `norma init`. |
| `regla_no_encontrada` / `propuesta_no_encontrada` | Verifica el ID con `norma list --status all` o `norma review --status all`. |
| `propuesta_no_pendiente` | La propuesta ya se aprobó o rechazó; las decisiones son terminales. Crea una propuesta nueva. |
| `confirmacion_requerida` por MCP | Falta `confirm: true` o la persona no confirmó tras ver el resumen y el diff. No debe omitirse la confirmación. |
| `revision_requerida` por MCP | Falta el `review_token` o ya no coincide porque la propuesta o la regla cambiaron. Llama primero a `norma_review_proposal` con `{"proposal_id":"P-0001"}`, muestra el resumen y el diff y repite con el token devuelto. |
| `propuesta_desactualizada` | La regla cambió desde que se creó la propuesta (`base_version`/`base_sha256` ya no coinciden) o la propuesta antigua no trae base. No se aplicó nada: revisa la regla vigente con `norma show` o `norma_get_rule`, crea una propuesta nueva con `norma propose` o `norma_propose_change` sobre la versión actual y decide esa. |
| `bloqueo_ocupado` | Otro proceso mantiene `norma/.decision.lock` en el mismo workspace. No se escribió nada: espera a que termine la otra decisión y reintenta la misma aprobación o rechazo; un bloqueo de un proceso muerto se retira al vencer. |
| `memoria_ilegible` | Hay reglas o propuestas que no se pueden leer o parsear; las lecturas y decisiones fallan cerradas para no devolver resultados parciales. Ejecuta `norma check` para ver los archivos, corrígelos o restáuralos desde Git y repite. |
| `decision_pendiente` en `check` | Quedó un diario `.decision-pending.json` que no se pudo recuperar (diario inválido o bloqueo no disponible). No se aplicaron más cambios: revisa `norma/.decision-pending.json` y `norma/.decision.lock`, restaura desde Git si hace falta y vuelve a ejecutar `norma check`; no edites el ledger a mano. |
| `relacion_rota`, `relacion_autoreferencia`, `relacion_duplicada`, `relacion_invalida` | El destino no existe, apuntas a la misma regla, repites el par tipo/destino o el tipo no está en la lista de la sección 8. Corrige la propuesta. |
| `check` informa `regla_alterada`, `ledger_invalido` u otro error | No edites archivos a mano. Revisa el código y el archivo que indica `check`, restaura desde Git si hay deriva accidental o crea una propuesta para formalizar el cambio. Si es un conflicto de merge en el ledger o en las propuestas, aborta el merge, conserva la rama ya integrada y rehaz la decisión de la otra rama como propuesta nueva sobre la rama actualizada (sección 11). |
| `config_invalida` | `norma/config.json` tiene un `schema_version` o `locale` no soportado. Usa `1` y `es` o `en-US`. |
| `search`/`context` no devuelven una regla que existe | La búsqueda es léxica: prueba términos del título, cuerpo, etiquetas o ámbito, revisa que la regla esté activa (`--include-deprecated` en `search` para deprecadas) y que la consulta esté en un idioma con coincidencia léxica. |
| Aviso por `NORMA_LANG` inválido | Se ignora y continúa con `config.locale` o `es`; usa `es` o `en-US`. |
| Error de uso (código `2`) | Revisa `norma help <comando>`; los flags obligatorios y combinaciones incompatibles se validan antes de tocar el workspace. |
| `language_warnings` en una propuesta | Es un aviso no bloqueante sobre posibles términos técnicos; la persona puede aprobar, rechazar o pedir que se reformule con una nueva propuesta. |

## 14. Decisión del dueño sobre la puerta de F9

El dueño declaró el 2027-01-01 que F9 se da por cubierta. Queda constancia expresa de que estas comprobaciones no se ejecutaron y el dueño las dio por cubiertas; no se afirma que hubiera revisión humana:

1. **Revisión humana de los textos `en-US`:** una persona con nivel fluido en inglés de EE. UU. revisaría `README.en-US.md`, `docs/usuario/guia.en-US.md`, `docs/release-notes/v0.1.0.en-US.md`, `examples/demo/README.en-US.md` y los mensajes en inglés que muestran las pruebas manuales. No ejecutada.
2. **Recorrido independiente de la guía de principio a fin en WSL con el binario:** una persona distinta de quien redactó la guía (o el usuario) seguiría las secciones 3 a 6 y 12, confirmaría que instala el binario sin Node, ejecutaría el flujo de la primera regla, probaría la demo y verificaría los enlaces. No ejecutado; este documento solo deja constancia de comprobaciones automatizadas y de una copia temporal.

El estado oficial de fases, evidencias y pendientes está en [12 — RoadMap de implementación](../12-roadmap-implementacion.md). La cobertura de la puerta de F9 es una decisión explícita del dueño; la release `v0.1.0` está publicada (Linux firmado con Sigstore; Windows `unsigned`), `v0.1.1` es trabajo local aún sin publicar, M3 queda pendiente de verificación del usuario y F11/F12 siguen pendientes.

## 15. Más documentación y licencia

| Documento | Contenido |
|---|---|
| [README principal](../../README.md) | Portada del proyecto en español |
| [README (en-US)](../../README.en-US.md) | Project overview in US English |
| [Guía de usuario (en-US)](guia.en-US.md) | English user guide |
| [Notas de release v0.1.1 (ES)](../release-notes/v0.1.1.es.md) · [en-US](../release-notes/v0.1.1.en-US.md) | Cambios de integridad y contrato MCP, limitaciones y verificación (fuente en el repositorio; `v0.1.1` es trabajo local, aún sin publicar) |
| [Notas de release v0.1.0 (ES)](../release-notes/v0.1.0.es.md) · [en-US](../release-notes/v0.1.0.en-US.md) | Novedades, artefactos y verificación (publicadas en la release `v0.1.0`) |
| [03 — Modelo de datos y formatos](../03-modelo-de-datos-y-formatos.md) | Reglas, propuestas, relaciones, ledger y límites |
| [04 — Contratos de CLI y MCP](../04-contratos-cli-y-mcp.md) | Comandos, opciones, herramientas, perfiles y errores |
| [05 — Gobernanza y seguridad](../05-gobernanza-y-seguridad.md) | Modelo de confianza, amenazas y límites |
| [06 — Empaquetado, firma y releases](../06-empaquetado-firma-y-releases.md) | Build SEA, Sigstore, SignPath y verificación |
| [11 — Internacionalización](../11-internacionalizacion.md) | Locales, catálogos y contrato estable |
| [12 — RoadMap de implementación](../12-roadmap-implementacion.md) | Fases, hitos, puertas y estado |
| [Demo de ejemplo](../../examples/demo/README.md) | Workspace con reglas ES/EN, relaciones y propuestas |

Norma se distribuye bajo [Apache License 2.0](../../LICENSE). Puedes usar, modificar y redistribuir el proyecto conforme a sus términos.
