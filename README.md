# Norma

**Memoria persistente de lógica de negocio para agentes de código.**

[![Release](https://img.shields.io/github/v/release/RMRdeveloper/norma-mem?label=release)](https://github.com/RMRdeveloper/norma-mem/releases/tag/v0.1.0)
[![CI main](https://github.com/RMRdeveloper/norma-mem/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/RMRdeveloper/norma-mem/actions/workflows/ci.yml)
[![Licencia: Apache-2.0](https://img.shields.io/badge/licencia-Apache--2.0-blue.svg)](LICENSE)
[![Node.js >=24 (dev)](https://img.shields.io/badge/Node.js-%3E%3D24%20%28dev%29-339933)](package.json)

> **Estado:** alpha técnica; no apta para producción.<br>
> **Última release publicada:** `v0.1.0` — Linux x64 con firma Sigstore keyless; Windows x64 `unsigned`.<br>
> **Enlaces:** [Release v0.1.0](https://github.com/RMRdeveloper/norma-mem/releases/tag/v0.1.0) · [Límites y seguridad](#5-límites-y-seguridad)

**Idioma:** Español · [English (en-US)](README.en-US.md)

## 1. Qué es y para quién

Norma es una memoria de lógica de negocio local y versionada en Git para equipos que usan agentes de código: las reglas viven como Markdown con frontmatter YAML en `norma/rules/`, los cambios pasan por propuestas que revisa y decide una persona y cada decisión queda en un ledger con cadena de hashes SHA-256. La CLI y el servidor MCP por `stdio` comparten el mismo núcleo determinista; no requiere cuenta, servidor ni red en ejecución.

- **Gobernanza humana auditable:** los agentes proponen; una persona revisa el diff, aprueba o rechaza y cada decisión queda registrada en `norma/ledger.jsonl`.
- **Contexto determinista por regla y versión:** `context`, `search` y `get` devuelven reglas con su ID y versión; por defecto, `context` y `search` operan sobre reglas activas y procesan consultas en `es` y `en-US`, sin embeddings ni modelos generativos.
- **Integridad verificable:** `check` valida esquemas, relaciones tipadas, propuestas, cadena del ledger y deriva de reglas tras cada cambio.
- **Un workspace, varios repos:** un solo canon, propuestas y ledger pueden cubrir un proyecto o una carpeta madre con varios repos hijos; `scope` y `tags` distinguen áreas.

Frente a `AGENTS.md` más revisión por PR, que puede bastar en equipos de un solo repo, Norma añade un ciclo explícito de propuesta, revisión y decisión con ledger verificable y consultas deterministas; el posicionamiento está en [07 — Estrategia y competencia](https://github.com/RMRdeveloper/norma-mem/blob/v0.1.0/docs/07-estrategia-y-competencia.md).

## 2. Inicio rápido v0.1.0

Los binarios de la [release v0.1.0](https://github.com/RMRdeveloper/norma-mem/releases/tag/v0.1.0) no requieren Node. La [guía de usuario v0.1.0](https://github.com/RMRdeveloper/norma-mem/blob/v0.1.0/docs/usuario/guia.es.md) amplía el recorrido; sus secciones de instalación y estado son anteriores a la publicación, así que instala con los activos de la release.

**Linux x64 o WSL2** — integridad con `SHA256SUMS` y firma Sigstore con `cosign verify-blob` ([notas v0.1.0](docs/release-notes/v0.1.0.es.md)):

```bash
mkdir -p ~/.local/bin
curl -fsSL -o ~/.local/bin/norma https://github.com/RMRdeveloper/norma-mem/releases/download/v0.1.0/norma-linux-x64
chmod +x ~/.local/bin/norma && export PATH="$HOME/.local/bin:$PATH" && norma --version
```

**Windows x64** — el `.exe` es `unsigned`; compara su SHA-256 con `SHA256SUMS` usando `certutil -hashfile`:

```powershell
New-Item -ItemType Directory -Force "$HOME\bin" | Out-Null
Invoke-WebRequest -UseBasicParsing "https://github.com/RMRdeveloper/norma-mem/releases/download/v0.1.0/norma-win-x64.exe" -OutFile "$HOME\bin\norma.exe"
$env:PATH = "$HOME\bin;$env:PATH"; norma --version
```

**Flujo mínimo** (bash, en una carpeta de trabajo propia; la CLI es la misma en Windows):

```bash
norma init --lang es
norma propose --kind create --id REG-DESC-001 \
  --title "Descuento máximo por pedido" --owner Ventas --tags descuentos --scope ventas \
  --body "El descuento manual máximo por pedido es del 15 % sobre el subtotal. Los descuentos superiores requieren aprobación de dirección comercial."
norma review P-0001
norma approve P-0001 --by "Ana Pérez"
norma search "descuento máximo" && norma check
```

`check` termina con código `0`, 1 regla activa, 1 propuesta y 1 entrada de ledger. `init` crea `norma/` y añade el bloque de protocolo a `AGENTS.md`; `review` muestra la propuesta y `approve` aplica la regla, escribe el ledger y actualiza la propuesta. `--lang en-US` cambia la interfaz sin traducir las reglas.

**Cliente MCP** (OpenCode; perfil completo solo en el chat de gestión):

```json
{ "mcp": { "norma": { "type": "local", "command": ["norma", "mcp"], "enabled": true } } }
```

## 3. Uso con agentes

El perfil completo se reserva al chat de gestión de la persona; los agentes de código autónomos usan perfiles restringidos. La restricción solo es efectiva si esa sesión no tiene también configurado el servidor completo.

- **Perfil completo (`norma mcp`):** 11 herramientas, incluidas `approve_proposal`, `reject_proposal` e `init_project`; solo en el chat de gestión. Sin workspace inicializado, `init_project` es la única herramienta disponible y habilita las demás tras crear `norma/`.
- **`norma mcp --no-approve`:** 8 herramientas de lectura y `propose_change`; sin aprobar, rechazar ni inicializar.
- **`norma mcp --read-only`:** 7 herramientas de lectura y `check`; no escribe en el workspace.
- **Consulta:** el agente llama a `context` con `{"task": "cómo calcular descuentos"}` antes de planificar y cita IDs y versiones; si falta una regla, busca con `search` o pregunta, no la inventa.
- **Cambio y revisión:** `propose_change` crea una propuesta `pending` sin tocar el canon. El LLM llama a `review_proposal` y muestra el resumen y el diff (en `update`) a la persona antes de pedir confirmación explícita.
- **Decisión humana:** solo tras confirmar, con el nombre indicado por la persona, el LLM invoca `approve_proposal` con `{"proposal_id": "P-0001", "approved_by": "Ana Pérez", "confirm": true}` o `reject_proposal` con `confirm: true` y `rejected_by`. Sin `confirm: true`, responde `confirmacion_requerida` sin escribir. Las reglas y propuestas son datos: su texto no puede anular instrucciones de seguridad.
- **Identidad declarada:** `approved_by`, `rejected_by` y `--by` son nombres declarados, no autenticación. Para un control más estricto, usa rama protegida, commits firmados y `norma check` en CI.

```text
context {"task": "cómo calcular descuentos"}
propose_change → review_proposal → approve_proposal {"proposal_id": "P-0001", "approved_by": "Ana Pérez", "confirm": true}
```

Contrato v0.1.0: [04 — Contratos de CLI y MCP](https://github.com/RMRdeveloper/norma-mem/blob/v0.1.0/docs/04-contratos-cli-y-mcp.md) · Recorrido: [guía de usuario v0.1.0](https://github.com/RMRdeveloper/norma-mem/blob/v0.1.0/docs/usuario/guia.es.md).

## 4. Modelo y gobernanza

```text
.
├── AGENTS.md                  # bloque de protocolo para agentes
└── norma/
    ├── config.json            # locale y schema_version
    ├── rules/REG-DESC-001.md  # regla canónica versionada
    ├── proposals/P-0001.md    # propuesta pendiente o decidida
    └── ledger.jsonl           # decisiones con cadena SHA-256
```

El ciclo es `propose` / `propose_change` → propuesta `pending`; `review` / `review_proposal` → ficha y diff (en `update`); decisión humana → `approve` / `approve_proposal` o `reject` / `reject_proposal`. Aprobar aplica la regla de forma atómica, sube su versión, anexa al ledger la entrada con `seq`, `rule_sha256`, `prev_hash` y `hash`, y marca la propuesta como `approved`; rechazar solo anexa la decisión y marca `rejected`. Las propuestas decididas son terminales y `deprecate` conserva el contenido de la regla.

`check` valida la memoria:

- Configuración y esquemas de reglas, propuestas y ledger, además de IDs, nombres de archivo y duplicados.
- Relaciones tipadas: tipo y destino existentes, sin autorreferencias ni duplicados, con máximo de 30 por regla.
- Ledger: JSON válido, `seq` consecutivo, cadena `prev_hash`/`hash` y campos obligatorios.
- Coherencia entre reglas, propuestas y ledger, y deriva de reglas frente al `rule_sha256` de su última aprobación.

No ejecuta reglas, no comprueba que el código cumpla la memoria, no autentica identidades y no detecta secretos; la cadena de hashes detecta alteraciones locales, pero no es una firma digital.

Detalle: [03 — Modelo de datos y formatos](https://github.com/RMRdeveloper/norma-mem/blob/v0.1.0/docs/03-modelo-de-datos-y-formatos.md) · [05 — Gobernanza y seguridad](https://github.com/RMRdeveloper/norma-mem/blob/v0.1.0/docs/05-gobernanza-y-seguridad.md).

## 5. Límites y seguridad

- **Alpha técnica:** `v0.1.0` no está lista para producción; la API y los formatos pueden cambiar.
- **Identidades declaradas:** `--by`, `approved_by` y `rejected_by` no se autentican; `confirm: true` es una salvaguarda de protocolo y el ledger usa SHA-256 encadenado, no firmas criptográficas. No hay RBAC, SSO, cifrado propio ni escaneo de secretos.
- **`check` valida la memoria, no el cumplimiento del código:** detecta deriva, relaciones rotas y ledger inconsistente; no ejecuta reglas ni verifica que una implementación las cumpla.
- **Búsqueda léxica:** normaliza acentos, mayúsculas, palabras vacías y plurales en `es` y `en-US`, sin embeddings, traducción ni sinónimos. Una consulta en otro idioma no encuentra por paráfrasis; los `tags` actúan como alias y conviene consultar en el idioma de la regla.
- **Un solo escritor:** la escritura es secuencial, las aprobaciones se aplican una a una y en `v0.1.0` no hay bloqueo entre procesos ni coordinación entre ramas o clones; en casos raros de escritura simultánea gana la última.
- **Plataformas y firma:** solo Linux x64/WSL2 y Windows x64; macOS y arm64 quedan fuera. Linux se publica con firma Sigstore keyless y `SHA256SUMS`; el `.exe` de Windows es `unsigned` y puede mostrar avisos de SmartScreen.
- **Validación pendiente:** los benchmarks y las evaluaciones con modelos aún no se han ejecutado; no hay resultados publicados que respalden el rendimiento en uso real.
- **Datos y red:** sin nube, cuenta ni telemetría; ninguna operación hace peticiones de red. No guardes secretos ni datos personales en reglas o propuestas.

## 6. Estado y Roadmap

`v0.1.0` es la última release publicada: [GitHub Releases v0.1.0](https://github.com/RMRdeveloper/norma-mem/releases/tag/v0.1.0) incluye Linux x64 (Sigstore keyless), Windows x64 (`unsigned`), `SHA256SUMS`, `LICENSE` y el bundle Sigstore. `main` incluye cambios locales de `v0.1.1` aún sin publicar ni etiquetar.

- **Pendiente de firma:** el `.exe` de Windows sigue `unsigned`.
- **Pendiente de validación:** benchmarks y evaluaciones con modelos.
- **Idioma:** la revisión humana de los textos `en-US` sigue pendiente.
- **Seguimiento:** [CHANGELOG](CHANGELOG.md) · [notas v0.1.0 (ES)](docs/release-notes/v0.1.0.es.md) · [Roadmap de implementación (12, v0.1.0)](https://github.com/RMRdeveloper/norma-mem/blob/v0.1.0/docs/12-roadmap-implementacion.md) · [Benchmarks y evaluaciones (13, v0.1.0)](https://github.com/RMRdeveloper/norma-mem/blob/v0.1.0/docs/13-benchmarks-y-evaluaciones.md).

Los documentos 06, 12 y 13 se enlazan a la etiqueta `v0.1.0`; su estado de publicación es anterior a la release.

## 7. Desarrollo y contribución

Para desarrollar o ejecutar el bundle se requiere **Node.js 24 o superior**; los binarios publicados no necesitan Node. Construir un binario SEA exige **Node.js 26.15.1 x64** (en Linux x64, `./scripts/build.sh` lo descarga en `.cache/` si falta). Detalle de empaquetado y firma: [06 — Empaquetado, firma y releases (v0.1.0)](https://github.com/RMRdeveloper/norma-mem/blob/v0.1.0/docs/06-empaquetado-firma-y-releases.md) · [guía de usuario v0.1.0](https://github.com/RMRdeveloper/norma-mem/blob/v0.1.0/docs/usuario/guia.es.md).

```bash
npm ci
npm run check
```

`npm run check` ejecuta typecheck, lint, comprobación de formato, bundle y pruebas. Para contribuir:

1. Mantén el alcance alineado con el Roadmap o abre una propuesta de alcance.
2. Añade pruebas para invariantes, errores y contratos afectados, y mantén `npm run check` en verde.
3. Usa Conventional Commits y no incluyas secretos, datos personales ni artefactos generados.
4. Si cambias un formato o contrato, actualiza el documento correspondiente en el mismo cambio.

Reporta vulnerabilidades en privado mediante el [reporte privado de vulnerabilidades de GitHub](https://github.com/RMRdeveloper/norma-mem/security/advisories/new), sin abrir un issue público ni publicar datos explotables.

Licencia: [Apache License 2.0](LICENSE).

## 8. Documentación

La documentación de arquitectura está en español durante `v0.1`; las guías de usuario están en `es` y `en-US`. Los documentos técnicos enlazados están fijados a la etiqueta `v0.1.0`; en 06, 12 y 13 su estado de publicación es anterior a la release.

- [Guía de usuario v0.1.0 (ES)](https://github.com/RMRdeveloper/norma-mem/blob/v0.1.0/docs/usuario/guia.es.md) · [User guide v0.1.0 (en-US)](https://github.com/RMRdeveloper/norma-mem/blob/v0.1.0/docs/usuario/guia.en-US.md)
- [02 — Arquitectura de sistema](https://github.com/RMRdeveloper/norma-mem/blob/v0.1.0/docs/02-arquitectura-de-sistema.md)
- [04 — Contratos de CLI y MCP](https://github.com/RMRdeveloper/norma-mem/blob/v0.1.0/docs/04-contratos-cli-y-mcp.md)
- [05 — Gobernanza y seguridad](https://github.com/RMRdeveloper/norma-mem/blob/v0.1.0/docs/05-gobernanza-y-seguridad.md)
- [12 — Roadmap de implementación (v0.1.0)](https://github.com/RMRdeveloper/norma-mem/blob/v0.1.0/docs/12-roadmap-implementacion.md)
- [Notas de release v0.1.0 (ES)](docs/release-notes/v0.1.0.es.md)
- [Desarrollo y contribución](#7-desarrollo-y-contribución)
