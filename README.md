# Norma

**Memoria persistente de lógica de negocio para agentes de código.**

[![CI](https://github.com/RMRdeveloper/norma-mem/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/RMRdeveloper/norma-mem/actions/workflows/ci.yml)
[![Licencia: Apache-2.0](https://img.shields.io/badge/licencia-Apache--2.0-blue.svg)](LICENSE)
[![Node.js >= 24](https://img.shields.io/badge/Node.js-%3E%3D24-339933)](package.json)
[![MCP stdio](https://img.shields.io/badge/interfaz-MCP%20stdio-111827)](docs/04-contratos-cli-y-mcp.md)

> **Estado: alpha técnica (`v0.1.1` en trabajo local; última release publicada: `v0.1.0`).** El núcleo, la CLI, el servidor MCP, el soporte multi-repo y los binarios autocontenidos están implementados y revisados (F1–F8). El hito M2 (alpha usable por chat) quedó validado el 2027-01-01: el propietario delegó la demostración en Research Desk, que verificó CI remoto verde en `0347c05`, el binario Linux en WSL sin Node y el `.exe` en Windows sin Node, con smoke de CLI y MCP en `es` y `en-US`. La documentación bilingüe, las notas de release y la demo están completadas en F9; la puerta de F9 queda cubierta por decisión explícita del dueño (2027-01-01), sin que se haya ejecutado la revisión humana de los textos `en-US` ni el recorrido independiente de la guía. La release `v0.1.0` (F10) está publicada en [GitHub Releases](https://github.com/RMRdeveloper/norma-mem/releases/tag/v0.1.0): Linux/WSL firmado con Sigstore keyless y `.exe` Windows `unsigned`; M3 (verificación del usuario) está pendiente. La firma de Windows (F11) y los benchmarks (F12) siguen pendientes. `v0.1.1` reúne en local los arreglos P0 de integridad (base de propuesta, bloqueo de decisión con diario y lecturas fail-closed), la alineación del contrato MCP con `REG-MCP-001` y la documentación; todavía no se ha publicado ni etiquetado y M3 sigue pendiente de verificación del usuario. No está listo para producción.
>
> **Idioma:** esta portada está en español; [README.en-US.md](README.en-US.md) es la versión en inglés de EE. UU. Guías de usuario: [español](docs/usuario/guia.es.md) · [en-US](docs/usuario/guia.en-US.md). Notas de release: [v0.1.1 (ES)](docs/release-notes/v0.1.1.es.md) · [en-US](docs/release-notes/v0.1.1.en-US.md) (fuente local; `v0.1.1` aún sin publicar) · [v0.1.0 (ES)](docs/release-notes/v0.1.0.es.md) · [en-US](docs/release-notes/v0.1.0.en-US.md) (publicada).

## Tabla de contenidos

- [Por qué Norma](#por-qué-norma)
- [Qué incluye](#qué-incluye)
- [Arquitectura en una vista](#arquitectura-en-una-vista)
- [Inicio rápido](#inicio-rápido)
- [Uso desde el MCP de tu LLM](#uso-desde-el-mcp-de-tu-llm)
- [Demo y guía de usuario](#demo-y-guía-de-usuario)
- [Trabajo con un proyecto o varios repos](#trabajo-con-un-proyecto-o-varios-repos)
- [Modelo de datos y gobernanza](#modelo-de-datos-y-gobernanza)
- [Relaciones entre reglas](#relaciones-entre-reglas)
- [Internacionalización](#internacionalización)
- [Verificación de releases y artefactos](#verificación-de-releases-y-artefactos)
- [Desarrollo y calidad](#desarrollo-y-calidad)
- [Estado del proyecto y RoadMap](#estado-del-proyecto-y-roadmap)
- [Documentación](#documentación)
- [Contribuir y reportar problemas](#contribuir-y-reportar-problemas)
- [Licencia](#licencia)

## Por qué Norma

Las reglas que sostienen un producto —cómo se factura, quién puede aprobar un descuento, cuándo se acepta una devolución— suelen vivir dispersas entre chats, documentos y conocimiento tácito. Los agentes de código escriben rápido, pero no tienen una fuente fiable y versionada de esas decisiones.

Norma convierte la lógica de negocio en un **canon legible y versionado en Git** que las personas revisan y que los agentes consultan antes de planificar o programar. No es una base de datos ni un servicio en la nube: es una convención de archivos, un motor determinista y dos adaptadores —MCP y CLI— sobre el mismo núcleo.

Principios de diseño:

- **Local-first:** todo funciona en tu máquina; sin cuenta, sin servidor propio y sin coste operativo obligatorio.
- **MCP-first:** la persona gestiona la memoria desde el chat de su LLM. La CLI ofrece las mismas operaciones para scripts, CI y diagnóstico.
- **Gobernanza humana:** los agentes proponen; una persona revisa el diff y confirma la aprobación o el rechazo. Cada decisión queda registrada.
- **Markdown + YAML + Git:** las reglas se leen, se revisan y se versionan como cualquier otro documento del repositorio.
- **Determinista y ligero:** búsqueda léxica en memoria, sin embeddings, sin base de datos, sin LLM propio y sin Electron/Chromium.
- **Bilingüe desde el diseño:** interfaz, mensajes y plantillas en `es` y `en-US`; la búsqueda entiende ambos idiomas sin traducir las reglas.

### ¿Cuándo basta AGENTS.md + PR y cuándo aporta Norma?

Norma es una capa de gobernanza y contexto sobre Git: complementa la revisión por PR, no la sustituye. **Si tu equipo es pequeño, trabaja en un solo repositorio, ya tiene rama protegida y CI, y los agentes obedecen `AGENTS.md`**, puede bastar con un `AGENTS.md` y una carpeta de reglas en Markdown revisada por PR: tenéis canon legible, `git diff`, historial y revisión humana sin instalar nada más.

**Norma aporta valor cuando necesitas, además:**

- un ciclo explícito de propuesta → revisión con diff → aprobación o rechazo registrado en un ledger encadenado y verificable con `norma check`;
- versión por regla y relaciones tipadas (`depends_on`, `exception_to`, `supersedes`…);
- búsqueda y contexto deterministas y bilingües (`es`/`en-US`) que devuelven las reglas con su ID y versión;
- un workspace con varios repos compartiendo un canon;
- gestionar la memoria desde el chat vía MCP (con la CLI como alternativa) y un bloque de protocolo listo para los agentes.

**Lo que Norma no hace (v0.1):** no autentica la identidad de quien aprueba —la confirmación MCP y `--by`/`approved_by` son declaraciones; para control fuerte usa rama protegida, commits firmados y `norma check` en CI—, no ejecuta reglas ni verifica que el código las cumpla (`check` valida la memoria), no ofrece RBAC/SSO ni búsqueda semántica. Ver [07 — Estrategia y competencia](docs/07-estrategia-y-competencia.md).

## Qué incluye

| Capacidad | Estado en `v0.1.1` |
|---|---|
| Canon en `norma/rules/*.md` con frontmatter YAML y versión por regla | Implementado |
| Propuestas `create`, `update`, `deprecate` con diff antes de decidir | Implementado |
| Libro de decisiones `norma/ledger.jsonl` con cadena de hashes SHA-256 | Implementado |
| Verificación integral con `check`: esquemas, relaciones, ledger y deriva | Implementado |
| Integridad de decisiones: base `base_version`/`base_sha256`, bloqueo `.decision.lock`, diario roll-forward y lecturas fail-closed (`memoria_ilegible`) | Implementado en `v0.1.1` (trabajo local) |
| Contrato MCP alineado con `REG-MCP-001`: herramientas `norma_*`, esquemas estrictos, compuerta `review_token` y errores accionables | Implementado en `v0.1.1` (trabajo local); evaluación con modelos débiles pendiente en F12 |
| Relaciones tipadas entre reglas: `depends_on`, `exception_to`, `supersedes`, `refines`, `part_of`, `related_to` | Implementado |
| Búsqueda léxica bilingüe (`es` / `en-US`) y contexto listo para un plan | Implementado |
| Workspace único o carpeta madre multi-repo con detección ascendente | Implementado |
| Servidor MCP por `stdio` con 11 herramientas y 3 perfiles de permisos | Implementado |
| CLI completa con salida humana y JSON, códigos de salida e i18n | Implementado |
| Catálogos tipados en `es` y `en-US`; locale independiente de los datos | Implementado |
| Binarios Node SEA para Linux x64 y Windows x64 | Implementado; publicados en `v0.1.0` (Linux firmado con Sigstore; Windows `unsigned`) |
| CI en GitHub Actions con quality gate y smoke de binarios | Configurado |
| README, guía de usuario y notas de release bilingües; workspace de ejemplo | Completado en F9; puerta cubierta por decisión del dueño (2027-01-01); revisión humana de `en-US` y recorrido independiente no ejecutados |
| Release pública, firma y benchmark | F10 completada: [`v0.1.0` publicada](https://github.com/RMRdeveloper/norma-mem/releases/tag/v0.1.0) el 2027-01-01 (M3 pendiente de verificación del usuario); `v0.1.1` preparada en local y aún sin publicar; firma Windows (F11) y benchmark (F12) pendientes |

## Arquitectura en una vista

```mermaid
flowchart LR
    P["Persona + LLM"] -->|"MCP stdio"| M["Adaptador MCP"]
    A["Agentes de código"] -->|"MCP o CLI"| C["Adaptador CLI"]
    M --> N["Núcleo Norma"]
    C --> N
    N --> R["norma/rules/*.md"]
    N --> Q["norma/proposals/*.md"]
    N --> L["norma/ledger.jsonl"]
```

El **núcleo** concentra dominio, validación, búsqueda, gobernanza y verificación. Los adaptadores MCP y CLI son delgados: traducen la conversación o los argumentos a casos de uso y presentan el resultado en el idioma activo. El almacenamiento es el sistema de archivos; Git actúa como historial y mecanismo de distribución.

Más detalle: [02 — Arquitectura de sistema](docs/02-arquitectura-de-sistema.md) y [10 — Patrones de diseño de código](docs/10-patrones-diseno-codigo.md).

## Inicio rápido

### Requisitos

- **Node.js 24 o superior** para desarrollo, pruebas y ejecución del bundle.
- **Node.js 26.15.1 LTS** para construir binarios SEA con `--build-sea` (o `scripts/build.sh` en Linux x64, que descarga esa versión en `.cache/`).
- **Linux x64 / WSL (Ubuntu 24.04)** o **Windows x64**. macOS no está soportado en `v0.1`.

> La release [`v0.1.0`](https://github.com/RMRdeveloper/norma-mem/releases/tag/v0.1.0) está publicada en GitHub Releases (Linux/WSL firmado con Sigstore keyless; `.exe` Windows `unsigned`). También puedes construir el binario desde el código fuente; funciona sin Node en el `PATH`.

### Construir, instalar y verificar (WSL/Linux)

```bash
git clone https://github.com/RMRdeveloper/norma-mem.git
cd norma-mem
npm ci
npm run check

# Linux / WSL x64: descarga Node 26.15.1 si hace falta y genera dist/norma-linux-x64
./scripts/build.sh

# Smoke oficial del binario (CLI y MCP en es y en-US, sin Node en el PATH del proceso hijo)
node scripts/smoke-sea.mjs dist/norma-linux-x64

# Instalación local en el PATH del usuario
install -m 755 dist/norma-linux-x64 ~/.local/bin/norma
export PATH="$HOME/.local/bin:$PATH"
norma --version
```

Si ya tienes Node 26.15.1 activo (Linux o Windows), puedes construir con `npm run build:sea`. En Windows (PowerShell):

```powershell
npm ci
npm run build:sea
node scripts\smoke-sea.mjs dist\norma-win-x64.exe
.\dist\norma-win-x64.exe --version
```

Los artefactos quedan en `dist/norma-linux-x64` o `dist/norma-win-x64.exe`. El binario incluye el runtime y no requiere Node en el `PATH`. El recorrido completo de instalación, uso por chat y demo está en la [guía de usuario (ES)](docs/usuario/guia.es.md) y en la [guía en inglés (en-US)](docs/usuario/guia.en-US.md).

### Primer flujo con la CLI

Crea un directorio de trabajo y ejecuta:

```bash
norma init --lang es

norma propose --kind create \
  --id REG-DESC-001 \
  --title "Descuento máximo por pedido" \
  --owner Ventas \
  --tags descuentos --scope ventas \
  --body "El descuento manual máximo por pedido es del 15 % sobre el subtotal. Los descuentos superiores requieren aprobación de dirección comercial."

norma review P-0001
norma approve P-0001 --by "Ana Pérez"
norma search "descuento máximo"
norma context "cómo calcular descuentos"
norma check
```

`norma init` crea `norma/` y añade un bloque de protocolo en `AGENTS.md` en la raíz del workspace. Es idempotente: volver a ejecutarlo no sobrescribe reglas ni duplica el bloque. La aprobación aplica la regla, anexa la entrada al ledger y actualiza la propuesta; hasta ese momento la propuesta no modifica el canon. Para interfaces en inglés, ejecuta `norma init --lang en-US` y usa `--lang en-US` en cualquier comando; las reglas conservan su idioma original.

## Uso desde el MCP de tu LLM

El flujo principal de Norma es conversar con tu LLM. El servidor MCP se lanza por `stdio` y expone las operaciones de consulta, propuesta, revisión, decisión y verificación.

**Elige el perfil según quién controla la sesión:** los agentes de código autónomos deben configurarse con `norma mcp --no-approve` (lectura y propuestas) o `norma mcp --read-only` (solo lectura). El perfil completo `norma mcp` (por defecto, con aprobación y rechazo) es solo para el chat de gestión de la persona, donde ella revisa el resumen y el diff y confirma explícitamente. La razón es que la aprobación es débil: `confirm: true` es una salvaguarda de protocolo y no prueba criptográfica de identidad; la persona confirma en su chat y un agente de código no debe tener capacidad de decidir por iniciativa propia. La restricción por perfil solo es efectiva si esa sesión no tiene también configurado el servidor completo.

### Configuración orientativa

**Agentes de código (perfil restringido obligatorio):**

OpenCode (`opencode.json`):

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

Si el agente solo consulta y verifica, cambia `--no-approve` por `--read-only`. Ambos perfiles ocultan aprobar, rechazar e inicializar.

Claude Code, desde la raíz del workspace:

```bash
claude mcp add norma -- norma mcp --no-approve
```

Codex (`~/.codex/config.toml`):

```toml
[mcp_servers.norma]
command = "norma"
args = ["mcp", "--no-approve"]
```

**Chat de gestión de la persona (perfil completo, solo en esa sesión):** configura `norma mcp` únicamente en la sesión interactiva de gestión de la persona; no lo añadas a la configuración de agentes de código. Por ejemplo, en OpenCode `"command": ["norma", "mcp"]`, en Claude Code `claude mcp add norma-gestion -- norma mcp` y en Codex `args = ["mcp"]` en un perfil dedicado a esa sesión.

Si el cliente lanza el servidor fuera del workspace, pasa `--root "<ruta-del-workspace>"` (o define `NORMA_ROOT`) al final de los argumentos del perfil elegido. Si el binario no está en el `PATH`, usa su ruta absoluta (en Windows, la del `.exe`). Verifica los ejemplos contra la versión instalada de cada cliente.

### Perfiles de herramientas

| Invocación | Herramientas | Uso previsto |
|---|---:|---|
| `norma mcp` | 10 en un workspace inicializado; sin workspace solo `norma_init_project` | Perfil completo: solo el chat de gestión de la persona, incluidas las decisiones |
| `norma mcp --no-approve` | 8 | Agentes de código: lectura y propuestas, sin aprobar, rechazar ni inicializar |
| `norma mcp --read-only` | 7 | Agentes o consultas de solo lectura: consulta y verificación sin escribir |

El total es de 11 herramientas, pero `norma_init_project` solo aparece en `tools/list` cuando aún no existe workspace en el perfil completo y se oculta después. En un workspace inicializado, el orden determinista de `tools/list` es el siguiente:

| Herramienta | Propósito |
|---|---|
| `norma_context` | Devolver las reglas activas relevantes para una tarea, en Markdown |
| `norma_search_rules` | Buscar reglas por texto con ranking léxico determinista |
| `norma_get_rule` | Leer una regla por su `rule_id` |
| `norma_list_rules` | Listar reglas por estado |
| `norma_propose_change` | Crear una propuesta `create`, `update` o `deprecate`; admite `relations` y devuelve avisos de lenguaje no bloqueantes |
| `norma_review_proposal` | Revisar una propuesta con su cuerpo actual, diff, próximos pasos y `review_token` |
| `norma_list_proposals` | Listar propuestas; admite todas o solo pendientes |
| `norma_approve_proposal` | Aprobar una propuesta; exige `confirm: true`, `review_token` vigente y el nombre de la persona |
| `norma_reject_proposal` | Rechazar una propuesta con motivo; exige `confirm: true`, `review_token` vigente y el nombre de la persona |
| `norma_check` | Verificar integridad, relaciones, ledger y deriva |

`norma_init_project` inicializa `norma/` y el bloque de `AGENTS.md` en un proyecto único o en la carpeta madre de un workspace multi-repo; si ya existe workspace y se invoca en el perfil completo, es idempotente y con `locale` actualiza solo `config.locale`.

### Flujo de aprobación

1. El agente consulta con `norma_context` o `norma_search_rules`. Si no hay una regla aplicable, no debe inventarla.
2. Para un cambio, llama a `norma_propose_change`. La propuesta queda `pending` y el canon no cambia.
3. `norma_review_proposal` devuelve el estado actual, el diff, los avisos de lenguaje no bloqueantes, los siguientes pasos y el `review_token` ligado a la propuesta y a la versión actual de su regla.
4. El LLM presenta el resumen y el diff a la persona y pide confirmación explícita.
5. Solo tras esa confirmación, la persona indica su nombre y el LLM invoca `norma_approve_proposal` o `norma_reject_proposal` con `confirm: true`, el `review_token` vigente y ese nombre. Si falta la revisión previa o el token ya no coincide porque cambió la propuesta o la regla, el servidor responde `revision_requerida` sin escribir; hay que revisar de nuevo, mostrar el resumen y el diff y repetir con el token nuevo.
6. La aprobación escribe la regla de forma atómica, anexa la decisión al ledger y actualiza la propuesta. El rechazo no modifica la regla.
7. `norma_check` verifica la integridad resultante.

La confirmación es una salvaguarda de protocolo y de perfil, no una firma criptográfica: `confirm: true` no prueba la identidad de la persona. El `review_token` demuestra que se revisó esa versión concreta, pero la confianza depende de que la persona confirme en su chat. El ledger permite detectar alteraciones posteriores, pero no protege frente a un atacante que controle toda la máquina. No guardes secretos en reglas ni en propuestas.

### Conversación de ejemplo

Sin escribir comandos en la terminal, en un workspace ya abierto en el chat de gestión de la persona:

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
     Propuesta P-0001 (crear REG-DESC-001 — "Descuento máximo por pedido"):
     el descuento manual máximo es del 15 % del subtotal; los superiores
     requieren aprobación de dirección comercial. ¿La apruebo? Si sí, ¿con qué nombre?

Persona: Sí, apruébala como Ana Pérez.

LLM: [norma_approve_proposal {proposal_id: "P-0001", approved_by: "Ana Pérez",
                             review_token: "<review_token>", confirm: true}]
     Aprobada. REG-DESC-001 queda activa en v1 y registrada en el ledger (seq 1).

Persona: Propón subir el límite al 25 % solo en campañas de enero.

LLM: [norma_propose_change kind=update rule_id=REG-DESC-001 ...]
     Creé la propuesta P-0002. ¿Quieres ver el diff?

Persona: Sí, muéstrame el diff y luego recházala: falta la aprobación de dirección.

LLM: [norma_review_proposal P-0002] -> (muestra el diff y pide confirmación)
     [norma_reject_proposal {proposal_id: "P-0002", rejected_by: "Ana Pérez",
                             review_token: "<review_token>", confirm: true,
                             reason: "Falta la aprobación de dirección"}]
     Rechazada y registrada en el ledger. La regla vigente no cambió.

Persona: Verifica la memoria.

LLM: [norma_check]
     Sin errores ni avisos. 1 regla activa, 2 propuestas, 2 entradas del ledger.
```

La persona solo conversa y confirma; el LLM elige y ejecuta las herramientas. El flujo es idéntico en `en-US` (hay una conversación de ejemplo en inglés en la [guía de usuario en-US](docs/usuario/guia.en-US.md)) y el contrato completo de herramientas está en [04 — Contratos de CLI y MCP](docs/04-contratos-cli-y-mcp.md).

## Demo y guía de usuario

- **Guía de usuario (ES):** [docs/usuario/guia.es.md](docs/usuario/guia.es.md) · **User guide (en-US):** [docs/usuario/guia.en-US.md](docs/usuario/guia.en-US.md). Incluyen instalación en WSL, primer flujo, configuración MCP por cliente, conversación de ejemplo, referencia de la CLI, relaciones, multi-repo, idioma, verificación de artefactos y solución de problemas.
- **Notas de release:** [v0.1.1 (ES)](docs/release-notes/v0.1.1.es.md) · [en-US](docs/release-notes/v0.1.1.en-US.md) (fuente en el repositorio; `v0.1.1` es trabajo local y aún no está publicada). **Publicadas en la release [`v0.1.0`](https://github.com/RMRdeveloper/norma-mem/releases/tag/v0.1.0):** [v0.1.0 (ES)](docs/release-notes/v0.1.0.es.md) · [v0.1.0 (en-US)](docs/release-notes/v0.1.0.en-US.md).
- **Workspace de ejemplo:** [`examples/demo/`](examples/demo/README.md) (en inglés: [README.en-US.md](examples/demo/README.en-US.md)). Es un workspace Norma real fuera de cualquier `norma/` del producto, con 7 reglas activas en español e inglés, 5 tipos de relación, una regla en v2, 12 propuestas (3 pendientes) y 9 entradas de ledger. Los datos son ficticios.

Para probar la demo sin modificar el repositorio:

```bash
cp -R examples/demo /tmp/norma-demo
cd /tmp/norma-demo
norma check
norma review                 # muestra P-0010, P-0011 y P-0012 pendientes
norma review P-0010          # diff de actualización de REG-PRE-001
norma approve P-0010 --by "Tu Nombre"
norma check
```

Las propuestas pendientes son `P-0010` (actualizar `REG-PRE-001` del 15 % al 20 %), `P-0011` (crear `REG-FAC-003` en inglés con relaciones) y `P-0012` (deprecar `REG-PRE-002`). La demo no se coloca dentro de `norma/` para no mezclarla con la memoria local del repositorio.

## Trabajo con un proyecto o varios repos

La unidad de memoria es el **workspace**: cualquier carpeta que contiene `norma/config.json`. Norma la localiza subiendo por el árbol de directorios desde `--root`, `NORMA_ROOT` o el directorio actual; gana la más cercana.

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

- **Proyecto único:** inicializa en la raíz del repo. `norma/` se versiona con el proyecto.
- **Carpeta madre con varios repos:** inicializa una sola vez en la carpeta madre. Los repos hijos comparten la memoria y no necesitan su propio `norma/`. Un servidor o comando lanzado desde `api/` sube hasta `acme/norma/config.json`; si el cliente lanza el servidor fuera del workspace, añade `--root /ruta/a/acme` a su configuración.
- **Aislamiento:** productos no relacionados deben usar workspaces separados. No inicialices en una carpeta global que mezcle dominios distintos. Para gestionar dos workspaces desde un mismo cliente pueden configurarse dos entradas MCP con distinto `--root`.
- **Alcance dentro del workspace:** usa `scope` y `tags` para distinguir áreas o repos; por ejemplo, `scope: [api]`.
- **Git:** `init` no ejecuta `git init`. En un workspace multi-repo, `norma/` puede ser un repositorio propio para versionar y compartir la memoria sin acoplar los repos hijos.

## Modelo de datos y gobernanza

### Estructura generada

```text
<workspace>/
├── AGENTS.md                # protocolo para agentes; bloque gestionado por Norma
└── norma/
    ├── config.json          # schema_version y locale opcional
    ├── README.md            # guía breve de uso
    ├── ledger.jsonl         # decisiones aprobadas y rechazadas
    ├── proposals/           # P-0001.md, P-0002.md, ...
    └── rules/               # REG-*.md
```

### Reglas

Una regla es Markdown con frontmatter YAML. Campos principales: `id`, `title`, `status`, `version`, `owner`, `tags`, `scope`, `relations` opcional, `updated_at`, `approved_by` y `source` opcional.

```markdown
---
id: REG-FAC-001
title: Facturación mensual
status: active
version: 1
owner: Finanzas
tags: [facturacion]
scope: [billing]
updated_at: "2027-01-01"
approved_by: "Ana Pérez"
---

Las facturas se emiten el último día hábil de cada mes.
```

- Las reglas activas son la fuente de verdad para `search` y `context`.
- Las reglas `deprecated` se conservan para auditoría y pueden consultarse con `show`.
- Editar una regla a mano sin pasar por el flujo de propuestas produce **deriva**: `check` lo detecta.
- `relations` enlaza reglas existentes; se explica en [Relaciones entre reglas](#relaciones-entre-reglas).

### Propuestas y ledger

- Una propuesta es un archivo `norma/proposals/P-XXXX.md` con estado `pending`, `approved` o `rejected`.
- `create` crea una regla `v1`; `update` sustituye cuerpo y metadatos conservando los omitidos y aumenta la versión; `deprecate` marca la regla como `deprecated` sin borrar su contenido.
- `norma/ledger.jsonl` contiene una entrada JSON por decisión, con `seq`, acción, propuesta, regla, versión, hash de la regla y cadena `prev_hash`/`hash` (SHA-256). `check` verifica la cadena, los archivos y la coherencia entre reglas, propuestas y ledger.
- Las decisiones son terminales: una propuesta decidida no se reabre; se crea otra propuesta.
- Las propuestas `update`/`deprecate` guardan `base_version` y `base_sha256` de la regla; si la regla cambió antes de aprobar, la decisión falla con `propuesta_desactualizada` sin sobrescribir el cambio ya aprobado.
- Las decisiones se serializan por workspace con un bloqueo de archivo (`norma/.decision.lock`) y un diario roll-forward (`norma/.decision-pending.json`): una decisión interrumpida se completa en la siguiente decisión o en `norma check`; un bloqueo ocupado devuelve `bloqueo_ocupado` y ambos archivos son transitorios (no se versionan).
- Si una regla o propuesta no se puede leer o parsear, `search`/`context`/`list`/`show` y las decisiones fallan cerradas con `memoria_ilegible` y los archivos afectados, en lugar de omitirla en silencio.

**Qué valida `check` (y qué no):** verifica la integridad de la memoria —configuración, esquemas de reglas y propuestas, relaciones, cadena del ledger, deriva de reglas y coherencia entre propuestas y decisiones—. No ejecuta reglas ni comprueba que el código de tu aplicación las cumpla: la adherencia del agente se evalúa en los benchmarks y con revisión de código y pruebas del proyecto.

### Decisiones en equipo y ramas (v0.1)

Un workspace tiene **un solo escritor de decisiones**. El ledger es una cadena única: si dos ramas crean o aprueban propuestas en paralelo, asignan el mismo número de propuesta y el mismo `seq` y chocarán al fusionarse. El bloqueo `.decision.lock` de `v0.1.1` serializa decisiones dentro de un mismo workspace, pero no entre ramas ni clones. Mientras no exista un ledger apto para ramas (v0.2):

- aprueba en `main` o integra tu rama antes de decidir; si dos ramas tienen decisiones pendientes, integra una y vuelve a proponer y decidir la otra sobre la rama actualizada;
- si un merge produce conflicto en `norma/ledger.jsonl` o en `norma/proposals/`, no edites el ledger a mano ni fuerces hashes: aborta el merge, conserva la versión de la rama ya integrada, comprueba con `norma check` y rehaz la decisión de la otra rama como una propuesta nueva (`propose` + `approve`) sobre la rama actualizada; recibe el siguiente `seq` y deja la cadena íntegra;
- ejecuta `norma check` en CI en cada PR.

El contrato completo de formatos, límites, invariantes y códigos de `check` está en [03 — Modelo de datos y formatos](docs/03-modelo-de-datos-y-formatos.md).

## Relaciones entre reglas

Las relaciones son aristas dirigidas tipadas declaradas en el frontmatter `relations` de la regla origen. Se validan al proponer y al aprobar, se exponen en `show`/`get` y en las salidas JSON, y forman la base de un futuro grafo. En `v0.1` no hay consultas de grafo ni recorrido de vecinos.

| Tipo | Significado | Ejemplo |
|---|---|---|
| `depends_on` | A requiere o presupone B | Una nota de crédito depende de la regla de facturación. |
| `exception_to` | A es una excepción a B | El plazo reducido en rebajas es excepción al plazo general. |
| `supersedes` | A sustituye a B (normalmente B queda deprecada) | Una nueva política de devoluciones sustituye a la anterior. |
| `refines` | A concreta o detalla B | El descuento extraordinario en campañas concreta el límite general. |
| `part_of` | A forma parte de un documento o marco B | La emisión de factura forma parte de la política de facturación. |
| `related_to` | Relación general, sin dependencia formal | Una nota de crédito se relaciona con la política de devoluciones. |

Con la CLI se declara con `--relation <tipo>:<destino>` (repetible) al proponer o actualizar:

```bash
norma propose --kind create --id REG-DEV-002 \
  --title "Plazo reducido en rebajas" --owner "Atención al Cliente" \
  --tags devoluciones,rebajas --scope tienda \
  --relation exception_to:REG-DEV-001 \
  --body "Durante las rebajas, el plazo de devolución es de 15 días naturales con ticket original."
```

Por MCP, `norma_propose_change` acepta `relations: [{ "type": "depends_on", "target": "REG-FAC-001" }]`. Reglas de validación:

- El `target` debe existir en el workspace (activo o deprecado); no se permiten autorreferencias, pares `(type, target)` duplicados, tipos fuera del vocabulario ni más de 30 relaciones por regla.
- En `update`, indicar una o más `--relation` reemplaza la lista; omitirlas las conserva; `--clear-relations` la deja vacía (incompatible con `--relation`).
- Enlazar con una regla `deprecated` es válido (por ejemplo `supersedes`), pero `check` emite el aviso `relacion_con_deprecada`.

La demo [`examples/demo/`](examples/demo/README.md) declara `exception_to`, `part_of`, `depends_on`, `related_to` y `refines` entre reglas en español e inglés. Detalle de formato en [03 — Modelo de datos y formatos](docs/03-modelo-de-datos-y-formatos.md), sección 2.2.1.

## Internacionalización

- **Locales de `v0.1`:** `es` (español, por defecto) y `en-US` (inglés de EE. UU.).
- **Precedencia:** `--lang` > `NORMA_LANG` > `config.locale` > `es`.
- **Qué se localiza:** ayuda y mensajes de CLI, errores, descripciones e instrucciones de MCP, plantillas `AGENTS.md` y `norma/README.md`, textos legibles de salida, README, guía de usuario y notas de release.
- **Qué no cambia:** comandos, flags, nombres de herramientas, claves JSON/frontmatter, valores de enum, tipos de relación, códigos de error/issue, IDs, hashes y campos del ledger.
- **Reglas:** el cuerpo de una regla se devuelve tal cual en su idioma original. La búsqueda léxica soporta consultas y documentos en `es` y `en-US`, con stopwords y reducción de plurales propios; no traduce reglas ni usa un modelo. Puedes mezclar reglas en ambos idiomas en un mismo workspace.
- **Búsqueda léxica: límites y sinónimos con `tags`:** no entiende sinónimos ni traduce consultas entre idiomas. Para que una consulta con otras palabras encuentre la regla, añade esos sinónimos a `tags` (por ejemplo `--tags descuentos,rebajas,promociones`; si quieres cubrir también una consulta en el otro idioma, incluye el término en ese idioma, p. ej. `discounts`). `tags` pesa en la búsqueda y actúa como alias. Una consulta sin coincidencia devuelve `not_found: true` con el aviso de no inventar reglas: reformula, revisa `tags`/`scope`, pregunta al usuario o crea una propuesta.
- **Cambiar el idioma:** edita `locale` en `norma/config.json`, usa `--lang`/`NORMA_LANG`, o en el perfil completo llama a `norma_init_project` con `locale` desde MCP (la herramienta se oculta de `tools/list` cuando ya existe workspace). El cambio no modifica reglas, propuestas, ledger ni hashes. `norma init --lang en-US` fija el idioma solo al crear el workspace; no sobrescribe un `config.json` existente.

Guías: [español](docs/usuario/guia.es.md) · [en-US](docs/usuario/guia.en-US.md). Detalle técnico: [11 — Internacionalización](docs/11-internacionalizacion.md). La puerta de F9 quedó cubierta por decisión explícita del dueño (2027-01-01); la revisión humana de los textos `en-US` y el recorrido independiente de la guía no se ejecutaron.

## Verificación de releases y artefactos

**La release [`v0.1.0`](https://github.com/RMRdeveloper/norma-mem/releases/tag/v0.1.0) está publicada** (2027-01-01) con 5 activos: `norma-linux-x64` (Linux/WSL x64, firmado con Sigstore keyless), `norma-linux-x64.sigstore.json`, `norma-win-x64.exe` (Windows x64, **sin firmar y etiquetado `unsigned`**), `SHA256SUMS` y `LICENSE`. El workflow `.github/workflows/release.yml` se ejecutó sobre el tag `v0.1.0` (run [53174188464](https://github.com/RMRdeveloper/norma-mem/actions/runs/53174188464), en verde) y el CI de `main` pasó en [53174181771](https://github.com/RMRdeveloper/norma-mem/actions/runs/53174181771). M3 queda pendiente de verificación del usuario; F11 (firma de Windows con SignPath Foundation) y F12 (benchmarks) siguen pendientes. Para construir y verificar tu propio binario localmente:

```bash
./scripts/build.sh
node scripts/smoke-sea.mjs dist/norma-linux-x64
sha256sum dist/norma-linux-x64
```

Para verificar los activos descargados de `v0.1.0` (Linux/WSL con Sigstore keyless y `SHA256SUMS`; `.exe` de Windows `unsigned`), usa una carpeta limpia. F11 añadirá la firma de Windows con SignPath Foundation:

```bash
# Linux/WSL: integridad frente a SHA256SUMS
sha256sum -c SHA256SUMS --ignore-missing

# Linux/WSL: firma Sigstore keyless con la identidad real del repo y workflow
cosign verify-blob norma-linux-x64 \
  --bundle norma-linux-x64.sigstore.json \
  --certificate-identity-regexp 'https://github.com/RMRdeveloper/norma-mem/.github/workflows/release.yml@refs/tags/.*' \
  --certificate-oidc-issuer 'https://token.actions.githubusercontent.com'
```

En Windows: `certutil -hashfile norma-win-x64.exe SHA256` y compara con `SHA256SUMS`. El `.exe` de `v0.1.0` se publicó **sin firmar (`unsigned`)** y etiquetado como tal: no lo presentes como firmado; `signtool verify /pa /v norma-win-x64.exe` solo aplica cuando una release esté firmada por SignPath Foundation (F11). SmartScreen puede mostrar avisos.

Documentación de firma y verificación: [06 — Empaquetado, firma y releases](docs/06-empaquetado-firma-y-releases.md) (secciones 3.2, 3.3 y 4.3). Novedades y artefactos publicados en [`v0.1.0`](https://github.com/RMRdeveloper/norma-mem/releases/tag/v0.1.0); fuente bilingüe: [notas de release v0.1.0 (ES)](docs/release-notes/v0.1.0.es.md) · [en-US](docs/release-notes/v0.1.0.en-US.md). Procedimiento paso a paso en la guía: [Verificación de artefactos y releases (ES)](docs/usuario/guia.es.md#12-verificación-de-artefactos-y-releases).

Las notas bilingües de `v0.1.1` están en el repositorio ([ES](docs/release-notes/v0.1.1.es.md) · [en-US](docs/release-notes/v0.1.1.en-US.md)); `v0.1.1` es la versión local en preparación y la última release publicada sigue siendo `v0.1.0`, cuyos activos y comandos se describen en esta sección.

## Desarrollo y calidad

### Scripts principales

| Script | Qué hace |
|---|---|
| `npm run check` | Puerta de calidad: `typecheck`, `oxlint --deny-warnings`, `oxfmt --check`, bundle y pruebas |
| `npm test` | Construye el bundle y ejecuta la suite con `node:test` |
| `npm run typecheck` | Comprobación estricta de TypeScript (`tsc --noEmit`) |
| `npm run lint` | Lint estricto con `oxlint` |
| `npm run format` / `format:check` | Formatea o verifica con `oxfmt` |
| `npm run bundle` | Genera `dist/norma.cjs` con esbuild |
| `npm run build:sea` | Construye el binario SEA de la plataforma anfitriona (Node 26+) |
| `npm run changeset` | Crea un changeset para la próxima release; `npm run changeset -- --empty` si no requiere bump de versión |
| `npm run version` | Consume los changesets y actualiza `package.json`, `package-lock.json`, `CHANGELOG.md` y las constantes de versión del código y las pruebas |
| `npm run release:tag` | Crea la etiqueta local `vX.Y.Z` con `changeset publish` (paquete privado: no publica en npm ni hace push) |

La suite cubre dominio, formatos, workspace, búsqueda, ledger, gobernanza, contratos CLI y MCP, protocolo `stdio`, multi-repo, integridad inducida, internacionalización y arquitectura. El CI ejecuta la puerta de calidad en Ubuntu y Windows, construye los binarios SEA de ambas plataformas y ejecuta sus smoke tests.

### Organización del código

```text
src/
├── core/       # dominio y casos de uso puros; única puerta de E/S: config.ts y store.ts
├── cli/        # adaptador y comandos de la CLI
├── mcp/        # adaptador MCP, registro declarativo de herramientas y esquemas
├── i18n/       # catálogos tipados es/en-US y formateadores
├── main.ts     # despacho de entrada CLI/MCP
└── mcp.ts      # entrada del servidor MCP
scripts/        # build SEA, smoke tests de los binarios y sincronización de versión
examples/demo/  # workspace de ejemplo con reglas ES/EN, relaciones y propuestas
test/           # pruebas unitarias, de contrato, integración e integridad
docs/           # arquitectura, contratos, gobernanza, guía de usuario, notas de release y RoadMap
```

Convenciones: TypeScript estricto; núcleo funcional con adaptadores delgados; `Result<T, NormaError>` para errores esperados; constructores validados; uniones discriminadas; dependencias inyectadas para reloj e IDs; Conventional Commits; sin `any`, `enum` ni `namespace`. Las contribuciones deben mantener `npm run check` en verde.

## Estado del proyecto y RoadMap

| Fase | Alcance | Estado |
|---|---|---|
| F1–F4 | Tooling e i18n, dominio y workspace, búsqueda/contexto/ledger, gobernanza y `check` | Completadas y revisadas |
| F5–F6 | Adaptador CLI y servidor MCP-first con perfiles y confirmación humana | Completadas y revisadas |
| F7–F8 | Contrato, integridad, multi-repo y binarios SEA Linux/Windows | Completadas y revisadas |
| M2 | Revisión de la alpha usable por chat | **Validada el 2027-01-01** por demostración delegada en Research Desk: CI remoto verde en `0347c05`, binario Linux en WSL sin Node, `.exe` en Windows sin Node y smoke CLI/MCP en `es` y `en-US` |
| F9 | Documentación bilingüe de usuario, guía, notas de release y demo | **Completada; puerta cubierta por decisión explícita del dueño (2027-01-01)**; revisión humana de `en-US` y recorrido independiente de la guía no ejecutados |
| F10 | Release `v0.1.0` Linux con Sigstore y `SHA256SUMS` | **Completada; [`v0.1.0` publicada](https://github.com/RMRdeveloper/norma-mem/releases/tag/v0.1.0) el 2027-01-01** (run `53174188464` y CI `53174181771` en verde; 5 activos; checksums y firma Sigstore verificados en carpeta limpia); M3 pendiente de verificación del usuario |
| `v0.1.1` (trabajo local) | Integridad P0 (base, lock/diario, lecturas fail-closed), alineación MCP `REG-MCP-001` y documentación | **Preparada en local; sin publicar** (versionado con Changesets; M3 pendiente de verificación del usuario; F11/F12 pendientes) |
| F11 | Firma del `.exe` de Windows con SignPath Foundation | Pendiente |
| F12 | Benchmarks, evaluaciones y prueba de fluidez MCP-first | Pendiente (plan operativo en el documento 13; ejecución en DSH + MCP con usuario simulado, ADR-022) |

El plan oficial, con tareas, puertas, hitos y evidencia, es [12 — RoadMap de implementación](docs/12-roadmap-implementacion.md). Los criterios de aceptación están en [08 — Validación y criterios de aceptación](docs/08-roadmap-y-validacion.md).

## Documentación

| Documento | Contenido |
|---|---|
| [01 — Visión y alcance](docs/01-vision-y-alcance.md) | Problema, propuesta de valor, principios y no-objetivos |
| [02 — Arquitectura de sistema](docs/02-arquitectura-de-sistema.md) | Componentes, flujos, workspace y despliegue |
| [03 — Modelo de datos y formatos](docs/03-modelo-de-datos-y-formatos.md) | Reglas, propuestas, relaciones, ledger y límites |
| [04 — Contratos de CLI y MCP](docs/04-contratos-cli-y-mcp.md) | Comandos, opciones, 11 herramientas, perfiles y errores |
| [05 — Gobernanza y seguridad](docs/05-gobernanza-y-seguridad.md) | Modelo de confianza, amenazas y límites |
| [06 — Empaquetado, firma y releases](docs/06-empaquetado-firma-y-releases.md) | SEA, CI/CD, Sigstore, SignPath, verificación de artefactos y versionado con Changesets |
| [07 — Estrategia y competencia](docs/07-estrategia-y-competencia.md) | Posicionamiento y diferenciadores |
| [08 — Validación y criterios de aceptación](docs/08-roadmap-y-validacion.md) | Criterios, umbrales y benchmark |
| [09 — Registro de decisiones (ADR)](docs/09-registro-de-decisiones-adr.md) | Decisiones de arquitectura y producto |
| [10 — Patrones de diseño de código](docs/10-patrones-diseno-codigo.md) | Capas, convenciones, pruebas y checklist |
| [11 — Internacionalización](docs/11-internacionalizacion.md) | Locales, catálogos, contrato estable y búsqueda bilingüe |
| [12 — RoadMap de implementación](docs/12-roadmap-implementacion.md) | Fases F0–F12, hitos, puertas y tablero de avance |
| [13 — Benchmarks y evaluaciones](docs/13-benchmarks-y-evaluaciones.md) | Protocolo de benchmarks, evaluaciones con modelos y evidencia reproducible (DSH + MCP, usuario simulado) |
| [Guía de usuario (ES)](docs/usuario/guia.es.md) · [en-US](docs/usuario/guia.en-US.md) | Instalación en WSL, uso por chat MCP, referencia CLI, demo y verificación |
| [Notas de release v0.1.1 (ES)](docs/release-notes/v0.1.1.es.md) · [en-US](docs/release-notes/v0.1.1.en-US.md) | Cambios de integridad y contrato MCP, limitaciones y verificación (fuente en el repositorio; `v0.1.1` es trabajo local, aún sin publicar) |
| [Notas de release v0.1.0 (ES)](docs/release-notes/v0.1.0.es.md) · [en-US](docs/release-notes/v0.1.0.en-US.md) | Novedades, artefactos, verificación y limitaciones (publicadas en la release `v0.1.0`) |
| [CHANGELOG.md](CHANGELOG.md) | Historial de versiones generado por Changesets a partir de los changesets |
| [Demo de ejemplo](examples/demo/README.md) · [en-US](examples/demo/README.en-US.md) | Workspace para probar reglas ES/EN, relaciones, propuestas y ledger |

La documentación de arquitectura está en español durante `v0.1`. La documentación de usuario existe en `es` y `en-US`; la puerta de F9 quedó cubierta por decisión explícita del dueño (2027-01-01) sin que se ejecutaran la revisión humana de los textos `en-US` ni el recorrido independiente de la guía.

## Contribuir y reportar problemas

Las contribuciones son bienvenidas mediante issues y pull requests. Antes de abrir un cambio:

1. Mantén el alcance alineado con el RoadMap o discute primero una propuesta de alcance.
2. Ejecuta `npm run check` y añade pruebas para invariantes, errores y contratos afectados.
3. Usa Conventional Commits y no incluyas secretos, datos personales, rutas locales ni artefactos generados.
4. Añade un changeset con `npm run changeset` cuando el cambio deba figurar en la próxima versión; el procedimiento está en [06 — §4.4](docs/06-empaquetado-firma-y-releases.md#44-versionado-con-changesets).
5. Si cambias un formato o contrato, actualiza el documento correspondiente en el mismo cambio.

Para vulnerabilidades, usa el reporte privado de vulnerabilidades de GitHub en este repositorio en lugar de abrir un issue público. No publiques datos explotables en issues.

## Licencia

Norma se distribuye bajo [Apache License 2.0](LICENSE). Puedes usar, modificar y redistribuir el proyecto conforme a sus términos.
