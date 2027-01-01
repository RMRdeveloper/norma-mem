# Norma

**Memoria persistente de lógica de negocio para agentes de código.**

[![CI](https://github.com/RMRdeveloper/norma-mem/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/RMRdeveloper/norma-mem/actions/workflows/ci.yml)
[![Licencia: Apache-2.0](https://img.shields.io/badge/licencia-Apache--2.0-blue.svg)](LICENSE)
[![Node.js >= 24](https://img.shields.io/badge/Node.js-%3E%3D24-339933)](package.json)
[![MCP stdio](https://img.shields.io/badge/interfaz-MCP%20stdio-111827)](docs/04-contratos-cli-y-mcp.md)

> **Estado: alpha técnica (`v0.1.0`).** El núcleo, la CLI, el servidor MCP, el soporte multi-repo y los binarios autocontenidos están implementados y revisados (F1–F8). La validación del hito M2, la documentación bilingüe de usuario, la release firmada y los benchmarks están pendientes (F9–F12). No está listo para producción.
>
> **Idioma:** esta portada está en español. La guía de usuario en inglés de EE. UU. (`en-US`) se publicará durante F9; la interfaz del producto ya soporta `es` y `en-US`.

## Tabla de contenidos

- [Por qué Norma](#por-qué-norma)
- [Qué incluye](#qué-incluye)
- [Arquitectura en una vista](#arquitectura-en-una-vista)
- [Inicio rápido](#inicio-rápido)
- [Uso desde el MCP de tu LLM](#uso-desde-el-mcp-de-tu-llm)
- [Trabajo con un proyecto o varios repos](#trabajo-con-un-proyecto-o-varios-repos)
- [Modelo de datos y gobernanza](#modelo-de-datos-y-gobernanza)
- [Internacionalización](#internacionalización)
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

## Qué incluye

| Capacidad | Estado en `v0.1.0` |
|---|---|
| Canon en `norma/rules/*.md` con frontmatter YAML y versión por regla | Implementado |
| Propuestas `create`, `update`, `deprecate` con diff antes de decidir | Implementado |
| Libro de decisiones `norma/ledger.jsonl` con cadena de hashes SHA-256 | Implementado |
| Verificación integral con `check`: esquemas, relaciones, ledger y deriva | Implementado |
| Relaciones tipadas entre reglas: `depends_on`, `exception_to`, `supersedes`, `refines`, `part_of`, `related_to` | Implementado |
| Búsqueda léxica bilingüe (`es` / `en-US`) y contexto listo para un plan | Implementado |
| Workspace único o carpeta madre multi-repo con detección ascendente | Implementado |
| Servidor MCP por `stdio` con 11 herramientas y 3 perfiles de permisos | Implementado |
| CLI completa con salida humana y JSON, códigos de salida e i18n | Implementado |
| Catálogos tipados en `es` y `en-US`; locale independiente de los datos | Implementado |
| Binarios Node SEA para Linux x64 y Windows x64 | Implementado; sin release publicada todavía |
| CI en GitHub Actions con quality gate y smoke de binarios | Configurado |
| Firma Sigstore/SignPath, release pública, demo y benchmark | Pendiente (F10–F12) |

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

> Todavía no hay binarios publicados en GitHub Releases. Hasta F10, el binario se construye desde el código fuente.

### Construir y verificar

```bash
git clone https://github.com/RMRdeveloper/norma-mem.git
cd norma-mem
npm ci
npm run check
```

Para construir el binario autocontenido:

```bash
# Linux / WSL x64: descarga Node 26.15.1 si hace falta y genera dist/norma-linux-x64
./scripts/build.sh

# Si ya tienes Node 26.15.1 activo (Linux o Windows)
npm run build:sea
```

Los artefactos quedan en `dist/norma-linux-x64` o `dist/norma-win-x64.exe`. El binario incluye el runtime y no requiere Node en el `PATH`.

Instalación local en Linux/WSL:

```bash
install -m 755 dist/norma-linux-x64 ~/.local/bin/norma
norma --version
```

En Windows (PowerShell):

```powershell
.\dist\norma-win-x64.exe --version
```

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

`norma init` crea `norma/` y añade un bloque de protocolo en `AGENTS.md` en la raíz del workspace. Es idempotente: volver a ejecutarlo no sobrescribe reglas ni duplica el bloque. La aprobación aplica la regla, anexa la entrada al ledger y actualiza la propuesta; hasta ese momento la propuesta no modifica el canon.

## Uso desde el MCP de tu LLM

El flujo principal de Norma es conversar con tu LLM. El servidor MCP se lanza por `stdio` y expone las operaciones de consulta, propuesta, revisión, decisión y verificación.

### Configuración orientativa

**OpenCode** (`opencode.json`):

```json
{
  "$schema": "https://opencode.ai/config.json",
  "mcp": {
    "norma": {
      "type": "local",
      "command": ["norma", "mcp"],
      "enabled": true
    }
  }
}
```

**Claude Code**, desde la raíz del workspace:

```bash
claude mcp add norma -- norma mcp
```

**Codex** (`~/.codex/config.toml`):

```toml
[mcp_servers.norma]
command = "norma"
args = ["mcp"]
```

Si el cliente lanza el servidor fuera del workspace, pasa `--root "<ruta-del-workspace>"` (o define `NORMA_ROOT`). Si el binario no está en el `PATH`, usa su ruta absoluta. Verifica los ejemplos contra la versión instalada de cada cliente.

### Perfiles de herramientas

| Invocación | Herramientas | Uso previsto |
|---|---:|---|
| `norma mcp` | 11 | Perfil completo: la persona gestiona desde el chat, incluidas aprobaciones |
| `norma mcp --no-approve` | 8 | Agentes autónomos: lectura y propuestas, sin capacidad de decidir |
| `norma mcp --read-only` | 7 | Consulta y verificación sin escribir en el workspace |

Las herramientas del perfil completo son:

| Herramienta | Propósito |
|---|---|
| `init_project` | Inicializar `norma/` y el bloque de `AGENTS.md`; en un workspace existente permite fijar o cambiar `locale` |
| `context` | Devolver las reglas activas relevantes para una tarea, en Markdown |
| `search` | Buscar reglas por texto con ranking léxico determinista |
| `get` | Leer una regla por ID |
| `list_rules` | Listar reglas por estado |
| `list_proposals` | Listar propuestas; admite todas o solo pendientes |
| `review_proposal` | Revisar una propuesta con su cuerpo actual, diff y próximos pasos |
| `propose_change` | Crear una propuesta `create`, `update` o `deprecate`; admite `relations` |
| `approve_proposal` | Aprobar una propuesta; exige `confirm: true` y el nombre de la persona |
| `reject_proposal` | Rechazar una propuesta con motivo; exige `confirm: true` y el nombre de la persona |
| `check` | Verificar integridad, relaciones, ledger y deriva |

### Flujo de aprobación

1. El agente consulta con `context` o `search`. Si no hay una regla aplicable, no debe inventarla.
2. Para un cambio, llama a `propose_change`. La propuesta queda `pending` y el canon no cambia.
3. `review_proposal` muestra el estado actual, el diff y los siguientes pasos.
4. El LLM presenta el resumen a la persona y pide confirmación explícita.
5. Solo tras esa confirmación, la persona indica su nombre y el LLM invoca `approve_proposal` o `reject_proposal` con `confirm: true`.
6. La aprobación escribe la regla de forma atómica, anexa la decisión al ledger y actualiza la propuesta. El rechazo no modifica la regla.
7. `check` verifica la integridad resultante.

La confirmación es una salvaguarda de protocolo y de perfil, no una firma criptográfica. El ledger permite detectar alteraciones posteriores, pero no protege frente a un atacante que controle toda la máquina. No guardes secretos en reglas ni en propuestas.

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
- **Carpeta madre con varios repos:** inicializa una sola vez en la carpeta madre. Los repos hijos comparten la memoria y no necesitan su propio `norma/`.
- **Aislamiento:** productos no relacionados deben usar workspaces separados. No inicialices en una carpeta global que mezcle dominios distintos.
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
- `relations` enlaza reglas existentes para agrupación y un futuro grafo; en `v0.1` se valida y se expone, sin consultas de grafo.

### Propuestas y ledger

- Una propuesta es un archivo `norma/proposals/P-XXXX.md` con estado `pending`, `approved` o `rejected`.
- `create` crea una regla `v1`; `update` sustituye cuerpo y metadatos conservando los omitidos y aumenta la versión; `deprecate` marca la regla como `deprecated` sin borrar su contenido.
- `norma/ledger.jsonl` contiene una entrada JSON por decisión, con `seq`, acción, propuesta, regla, versión, hash de la regla y cadena `prev_hash`/`hash` (SHA-256). `check` verifica la cadena, los archivos y la coherencia entre reglas, propuestas y ledger.
- Las decisiones son terminales: una propuesta decidida no se reabre; se crea otra propuesta.

El contrato completo de formatos, límites, invariantes y códigos de `check` está en [03 — Modelo de datos y formatos](docs/03-modelo-de-datos-y-formatos.md).

## Internacionalización

- **Locales de `v0.1`:** `es` (español, por defecto) y `en-US` (inglés de EE. UU.).
- **Precedencia:** `--lang` > `NORMA_LANG` > `config.locale` > `es`.
- **Qué se localiza:** ayuda y mensajes de CLI, errores, descripciones e instrucciones de MCP, plantillas `AGENTS.md` y `norma/README.md`, y textos legibles de salida.
- **Qué no cambia:** comandos, flags, nombres de herramientas, claves JSON/frontmatter, valores de enum, tipos de relación, códigos de error/issue, IDs, hashes y campos del ledger.
- **Reglas:** el cuerpo de una regla se devuelve tal cual en su idioma original. La búsqueda léxica soporta consultas y documentos en `es` y `en-US`, con stopwords y reducción de plurales propios; no traduce reglas ni usa un modelo.
- **Cambiar el idioma:** edita `locale` en `norma/config.json`, usa `--lang`/`NORMA_LANG`, o llama a `init_project` con `locale` desde MCP. El cambio no modifica reglas, propuestas, ledger ni hashes.

Detalle: [11 — Internacionalización](docs/11-internacionalizacion.md).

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
scripts/        # build SEA y smoke tests de los binarios
test/           # pruebas unitarias, de contrato, integración e integridad
docs/           # arquitectura, contratos, gobernanza y RoadMap
```

Convenciones: TypeScript estricto; núcleo funcional con adaptadores delgados; `Result<T, NormaError>` para errores esperados; constructores validados; uniones discriminadas; dependencias inyectadas para reloj e IDs; Conventional Commits; sin `any`, `enum` ni `namespace`. Las contribuciones deben mantener `npm run check` en verde.

## Estado del proyecto y RoadMap

| Fase | Alcance | Estado |
|---|---|---|
| F1–F4 | Tooling e i18n, dominio y workspace, búsqueda/contexto/ledger, gobernanza y `check` | Completadas y revisadas |
| F5–F6 | Adaptador CLI y servidor MCP-first con perfiles y confirmación humana | Completadas y revisadas |
| F7–F8 | Contrato, integridad, multi-repo y binarios SEA Linux/Windows | Completadas y revisadas |
| M2 | Revisión de la alpha usable por chat | Pendiente de validación |
| F9 | Documentación bilingüe de usuario, guía y demo | Pendiente |
| F10 | Release `v0.1.0` Linux con Sigstore y `SHA256SUMS` | Pendiente |
| F11 | Firma del `.exe` de Windows con SignPath Foundation | Pendiente |
| F12 | Benchmarks, evaluaciones y prueba de fluidez MCP-first | Pendiente |

El plan oficial, con tareas, puertas e hitos, es [12 — RoadMap de implementación](docs/12-roadmap-implementacion.md). Los criterios de aceptación están en [08 — Validación y criterios de aceptación](docs/08-roadmap-y-validacion.md).

## Documentación

| Documento | Contenido |
|---|---|
| [01 — Visión y alcance](docs/01-vision-y-alcance.md) | Problema, propuesta de valor, principios y no-objetivos |
| [02 — Arquitectura de sistema](docs/02-arquitectura-de-sistema.md) | Componentes, flujos, workspace y despliegue |
| [03 — Modelo de datos y formatos](docs/03-modelo-de-datos-y-formatos.md) | Reglas, propuestas, relaciones, ledger y límites |
| [04 — Contratos de CLI y MCP](docs/04-contratos-cli-y-mcp.md) | Comandos, opciones, 11 herramientas, perfiles y errores |
| [05 — Gobernanza y seguridad](docs/05-gobernanza-y-seguridad.md) | Modelo de confianza, amenazas y límites |
| [06 — Empaquetado, firma y releases](docs/06-empaquetado-firma-y-releases.md) | SEA, CI/CD, Sigstore, SignPath y costes |
| [07 — Estrategia y competencia](docs/07-estrategia-y-competencia.md) | Posicionamiento y diferenciadores |
| [08 — Validación y criterios de aceptación](docs/08-roadmap-y-validacion.md) | Criterios, umbrales y benchmark |
| [09 — Registro de decisiones (ADR)](docs/09-registro-de-decisiones-adr.md) | Decisiones de arquitectura y producto |
| [10 — Patrones de diseño de código](docs/10-patrones-diseno-codigo.md) | Capas, convenciones, pruebas y checklist |
| [11 — Internacionalización](docs/11-internacionalizacion.md) | Locales, catálogos, contrato estable y búsqueda bilingüe |
| [12 — RoadMap de implementación](docs/12-roadmap-implementacion.md) | Fases F0–F12, hitos, puertas y tablero de avance |

La documentación de arquitectura está en español. La documentación de usuario se publicará en `es` y `en-US` durante F9.

## Contribuir y reportar problemas

Las contribuciones son bienvenidas mediante issues y pull requests. Antes de abrir un cambio:

1. Mantén el alcance alineado con el RoadMap o discute primero una propuesta de alcance.
2. Ejecuta `npm run check` y añade pruebas para invariantes, errores y contratos afectados.
3. Usa Conventional Commits y no incluyas secretos, datos personales, rutas locales ni artefactos generados.
4. Si cambias un formato o contrato, actualiza el documento correspondiente en el mismo cambio.

Para vulnerabilidades, usa el reporte privado de vulnerabilidades de GitHub en este repositorio en lugar de abrir un issue público. No publiques datos explotables en issues.

## Licencia

Norma se distribuye bajo [Apache License 2.0](LICENSE). Puedes usar, modificar y redistribuir el proyecto conforme a sus términos.
