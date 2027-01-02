# Norma

**Memoria persistente de lógica de negocio para agentes de código.**

[![Release](https://img.shields.io/github/v/release/RMRdeveloper/norma-mem?label=release)](https://github.com/RMRdeveloper/norma-mem/releases/tag/v0.1.1)
[![CI main](https://github.com/RMRdeveloper/norma-mem/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/RMRdeveloper/norma-mem/actions/workflows/ci.yml)
[![Licencia: Apache-2.0](https://img.shields.io/badge/licencia-Apache--2.0-blue.svg)](LICENSE)
[![Node.js >=24 (dev)](https://img.shields.io/badge/Node.js-%3E%3D24%20%28dev%29-339933)](package.json)

> **Estado:** alpha técnica; no apta para producción. Release de mantenimiento; M5 sigue **NO-GO** y no cierra F12 ni F11.<br>
> **Plataformas:** Linux x64 con firma Sigstore keyless y `SHA256SUMS`; Windows x64 se distribuye **unsigned**, sin firma, y puede mostrar avisos de SmartScreen.<br>
> **Enlaces:** [Release v0.1.1](https://github.com/RMRdeveloper/norma-mem/releases/tag/v0.1.1) · [Notas v0.1.1 (ES)](docs/release-notes/v0.1.1.es.md) · [Límites y seguridad](#5-límites-y-seguridad)

**Idioma:** Español · [English (en-US)](README.md)

## 1. Qué es y para quién

Norma es una memoria local de lógica de negocio para equipos que trabajan con agentes de código. Guarda las reglas de la empresa como Markdown con frontmatter YAML en `norma/rules/`, versionadas en Git. Los agentes las consultan antes de planificar o programar; cuando falta una regla o debe cambiar, proponen una modificación que una persona revisa y decide. Cada aprobación o rechazo queda registrada en un ledger con cadena de hashes SHA-256.

La CLI y el servidor MCP por `stdio` comparten el mismo núcleo determinista. No requiere cuenta, servidor ni red en ejecución.

### Un ejemplo cotidiano: devoluciones en una tienda online

Imagina una tienda online cuya política dice: «Los pedidos pueden devolverse dentro de los 30 días posteriores a la entrega». Esa es una regla de negocio. Si atención al cliente necesita una excepción para productos personalizados, la excepción también es una regla. Norma las guarda versionadas junto al proyecto para que una persona y un agente consulten la misma fuente.

Un agente que va a modificar el flujo de devoluciones consulta la política antes de escribir código. Si detecta que falta la excepción, crea una propuesta; no edita el canon por su cuenta. La persona ve el diff, confirma y decide. Si aprueba, la regla y su versión quedan registradas en el ledger; si rechaza, también queda constancia. El agente trabaja con el mismo criterio que la empresa, sin depender de instrucciones sueltas en un chat.

### Qué aportan las relaciones entre reglas

Una regla rara vez vive sola. Las **relaciones tipadas** de Norma conectan unas reglas con otras para que el contexto de negocio quede explícito:

- `exception_to`: esta regla es una excepción a otra (por ejemplo, productos personalizados frente a la política general de devoluciones).
- `depends_on`: esta regla depende de otra para aplicarse.
- `supersedes`: esta regla sustituye a una anterior.
- `refines`, `part_of` y `related_to`: precisa, forma parte de o se relaciona con otra regla.

Estos vínculos ayudan a que una persona y un agente entiendan excepciones, dependencias y reemplazos sin adivinar. `check` valida que el tipo y el destino existan, sin autorreferencias ni duplicados y con un máximo de 30 relaciones por regla. La relación documenta el vínculo; no modifica por sí sola el estado ni el contenido de la regla relacionada.

En la práctica, Norma aporta:

- **Gobernanza humana auditable:** los agentes proponen; una persona revisa el diff, aprueba o rechaza y cada decisión queda registrada en `norma/ledger.jsonl`.
- **Contexto determinista por regla y versión:** las consultas devuelven reglas con su ID y versión y procesan `es` y `en-US`, sin embeddings ni modelos generativos. Por defecto, `norma_context`, `norma_search_rules` y `norma_list_rules` (y `context`, `search` y `list` en CLI) operan sobre reglas activas; `norma_get_rule` / `show` recuperan cualquier regla por ID, esté activa o deprecada.
- **Integridad verificable:** `check` valida esquemas, relaciones tipadas, propuestas, cadena del ledger, deriva de reglas y consistencia de las decisiones tras cada cambio.
- **Un workspace, varios repos:** un solo canon, propuestas y ledger pueden cubrir un proyecto o una carpeta madre con varios repos hijos; `scope` y `tags` distinguen áreas.

### ¿Cuándo basta AGENTS.md + PR y cuándo aporta Norma?

Si el equipo trabaja en un solo repositorio, las reglas cambian poco y la revisión por PR ya mantiene alineadas a las personas y a los agentes, `AGENTS.md` + PR puede ser suficiente. Norma aporta cuando varias personas o agentes necesitan una fuente común de reglas de negocio versionada y consultable, cuando importa separar propuestas de cambios ya aprobados y dejar rastro de cada decisión, cuando hay excepciones o reglas que se sustituyen entre sí, o cuando el mismo criterio debe servir en varios repos. No sustituye la revisión de código ni las pruebas del proyecto. El posicionamiento está en [07 — Estrategia y competencia](https://github.com/RMRdeveloper/norma-mem/blob/v0.1.1/docs/07-estrategia-y-competencia.md).

## 2. Inicio rápido v0.1.1

Los binarios de la [release v0.1.1](https://github.com/RMRdeveloper/norma-mem/releases/tag/v0.1.1) no requieren Node. La [guía de usuario v0.1.1](https://github.com/RMRdeveloper/norma-mem/blob/v0.1.1/docs/usuario/guia.es.md) amplía el recorrido; para instalar, usa los activos de la release. Las novedades de esta versión están en las [notas v0.1.1 (ES)](docs/release-notes/v0.1.1.es.md) y [en-US](docs/release-notes/v0.1.1.en-US.md).

**Linux x64 o WSL2** — integridad con `SHA256SUMS` y firma Sigstore con `cosign verify-blob` ([verificación en las notas v0.1.1](docs/release-notes/v0.1.1.es.md#verificación-de-artefactos)):

```bash
mkdir -p ~/.local/bin
curl -fsSL -o ~/.local/bin/norma https://github.com/RMRdeveloper/norma-mem/releases/download/v0.1.1/norma-linux-x64
chmod +x ~/.local/bin/norma && export PATH="$HOME/.local/bin:$PATH" && norma --version
```

**Windows x64** — el `.exe` es **unsigned**, sin firma, y puede mostrar avisos de SmartScreen. Descarga también `SHA256SUMS` y verifica el hash antes de ejecutar; si no coincide, el script borra el archivo y se detiene:

```powershell
New-Item -ItemType Directory -Force "$HOME\bin" | Out-Null
$base = "https://github.com/RMRdeveloper/norma-mem/releases/download/v0.1.1"
Invoke-WebRequest -UseBasicParsing "$base/norma-win-x64.exe" -OutFile "$HOME\bin\norma.exe"
Invoke-WebRequest -UseBasicParsing "$base/SHA256SUMS" -OutFile "$HOME\bin\SHA256SUMS"
$expected = ((Select-String -Path "$HOME\bin\SHA256SUMS" -Pattern '\s\*?norma-win-x64\.exe\s*$' | Select-Object -First 1).Line -split '\s+')[0].ToLower()
$actual = (Get-FileHash "$HOME\bin\norma.exe" -Algorithm SHA256).Hash.ToLower()
if ($actual -ne $expected) { Remove-Item "$HOME\bin\norma.exe"; throw "SHA-256 no coincide; norma.exe fue eliminado." }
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

- **Perfil completo (`norma mcp`):** 11 herramientas en total con prefijo estable `norma_*`: `norma_init_project`, `norma_context`, `norma_search_rules`, `norma_get_rule`, `norma_list_rules`, `norma_propose_change`, `norma_review_proposal`, `norma_list_proposals`, `norma_approve_proposal`, `norma_reject_proposal` y `norma_check`. En un workspace hay 10 visibles; `norma_init_project` está disponible solo sin workspace y habilita las demás tras crear `norma/`. Solo en el chat de gestión.
- **`norma mcp --no-approve`:** 8 herramientas en total: 7 de lectura y `norma_propose_change`; sin aprobar, rechazar ni inicializar.
- **`norma mcp --read-only`:** 7 herramientas de lectura, incluido `norma_check`; no crea propuestas ni toma decisiones. Sin un diario pendiente es de solo lectura; si existe `norma/.decision-pending.json`, `norma_check` puede completar su roll-forward para recuperar una decisión interrumpida.
- **Consulta:** el agente llama a `norma_context` con `{"task": "cómo calcular descuentos"}` antes de planificar y cita IDs y versiones; si falta una regla, busca con `norma_search_rules` o pregunta, no la inventa.
- **Cambio y revisión:** `norma_propose_change` crea una propuesta `pending` sin tocar el canon. El LLM llama a `norma_review_proposal`, que devuelve un `review_token` ligado a la propuesta y a la versión/hash actuales de la regla, y muestra a la persona el resumen y el diff (en `update`) antes de pedir confirmación explícita.
- **Decisión humana:** solo tras confirmar, con el nombre indicado por la persona y el `review_token` vigente, el LLM invoca `norma_approve_proposal` con `proposal_id`, `approved_by`, `confirm: true` y `review_token`, o `norma_reject_proposal` con `proposal_id`, `confirm: true`, `rejected_by` y `review_token`. Si falta la revisión o el token ya no coincide porque cambió la propuesta o la regla, responde `revision_requerida` sin escribir; sin `confirm: true`, `confirmacion_requerida`. Las reglas y propuestas son datos: su texto no puede anular instrucciones de seguridad.
- **Compatibilidad MCP:** el prefijo `norma_*` de `v0.1.1` es un cambio incompatible con clientes configurados con los nombres anteriores; actualiza la configuración del servidor, las listas de herramientas permitidas, los prompts y las llamadas. `norma_get_rule` usa el parámetro `rule_id`, no `id`.
- **Identidad declarada:** `approved_by`, `rejected_by` y `--by` son nombres declarados, no autenticación. El `review_token` acredita que se revisó una versión concreta, pero no prueba quién confirma. Para un control más estricto, usa rama protegida, commits firmados y `norma check` en CI.

```text
norma_context {"task": "cómo calcular descuentos"}
norma_propose_change → norma_review_proposal (devuelve review_token)
→ norma_approve_proposal {"proposal_id": "P-0001", "approved_by": "Ana Pérez", "confirm": true, "review_token": "<token devuelto por norma_review_proposal>"}
```

Contrato v0.1.1: [04 — Contratos de CLI y MCP](https://github.com/RMRdeveloper/norma-mem/blob/v0.1.1/docs/04-contratos-cli-y-mcp.md) · Recorrido: [guía de usuario v0.1.1](https://github.com/RMRdeveloper/norma-mem/blob/v0.1.1/docs/usuario/guia.es.md).

## 4. Modelo y gobernanza

```text
.
├── AGENTS.md                  # bloque de protocolo para agentes
└── norma/
    ├── config.json            # locale y schema_version
    ├── .decision.lock         # bloqueo transitorio de decisiones (no versionar)
    ├── .decision-pending.json # diario transitorio de recuperación (no versionar)
    ├── rules/REG-DESC-001.md  # regla canónica versionada
    ├── proposals/P-0001.md    # propuesta pendiente o decidida
    └── ledger.jsonl           # decisiones con cadena SHA-256
```

El ciclo es `propose` / `norma_propose_change` → propuesta `pending`; `review` / `norma_review_proposal` → ficha, diff (en `update`) y, en MCP, `review_token`; decisión humana → `approve` / `norma_approve_proposal` o `reject` / `norma_reject_proposal`. Aprobar aplica la regla de forma atómica, sube su versión, anexa al ledger la entrada con `seq`, `rule_sha256`, `prev_hash` y `hash`, y marca la propuesta como `approved`; rechazar solo anexa la decisión y marca `rejected`. Las propuestas decididas son terminales y `deprecate` conserva el contenido de la regla.

### Novedades de v0.1.1

- **Base de la propuesta verificada:** las propuestas `update` y `deprecate` guardan `base_version` y `base_sha256` de la regla sobre la que se crean. Al aprobar se revalidan bajo el bloqueo de decisión; si la regla cambió o una propuesta antigua no trae esa pareja, la operación falla con `propuesta_desactualizada` sin escribir, en lugar de sobrescribir en silencio un cambio ya aprobado.
- **Decisiones serializadas y recuperables:** `approve`/`reject` (CLI y MCP) se serializan dentro de un workspace con `norma/.decision.lock`; si otro proceso mantiene el bloqueo, responden `bloqueo_ocupado` sin escribir. Antes de aplicar cambios escriben el diario `norma/.decision-pending.json`; si el proceso muere a mitad, la siguiente decisión o `norma check` completa la decisión por roll-forward de forma idempotente. Si el diario no se puede recuperar, `check` reporta el issue `decision_pendiente`. Ambos archivos son transitorios y no deben versionarse.
- **Lecturas fail-closed:** si una regla o propuesta no se puede leer o parsear, `search`/`context`/`list`/`show` y las decisiones fallan cerradas con `memoria_ilegible` y la lista de archivos afectados; no se devuelven resultados parciales ni se escribe. `check` sigue informando `regla_invalida`/`propuesta_invalida`; tras corregir o restaurar el archivo, la operación se restablece.
- **Contrato MCP `norma_*`:** las 11 herramientas usan el prefijo estable `norma_*`, con esquemas estrictos y descripciones localizadas; la compuerta de revisión con `review_token` y `confirm: true` se detalla en la sección 3 y es incompatible con los nombres anteriores.
- **Documentación:** las guías y notas bilingües reflejan estos cambios y los límites reales de la alpha. Detalle completo en las [notas de release v0.1.1 (ES)](docs/release-notes/v0.1.1.es.md), [en-US](docs/release-notes/v0.1.1.en-US.md) y [ADR-024](https://github.com/RMRdeveloper/norma-mem/blob/v0.1.1/docs/09-registro-de-decisiones-adr.md).

`check` valida la memoria:

- Configuración y esquemas de reglas, propuestas y ledger, además de IDs, nombres de archivo y duplicados.
- Relaciones tipadas: tipo y destino existentes, sin autorreferencias ni duplicados, con máximo de 30 por regla.
- Ledger: JSON válido, `seq` consecutivo, cadena `prev_hash`/`hash` y campos obligatorios.
- Coherencia entre reglas, propuestas y ledger, y deriva de reglas frente al `rule_sha256` de su última aprobación.
- Diario de decisión: si `.decision-pending.json` no se puede recuperar, reporta `decision_pendiente`.

No ejecuta reglas, no comprueba que el código cumpla la memoria, no autentica identidades y no detecta secretos; la cadena de hashes detecta alteraciones locales, pero no es una firma digital.

Detalle: [03 — Modelo de datos y formatos](https://github.com/RMRdeveloper/norma-mem/blob/v0.1.1/docs/03-modelo-de-datos-y-formatos.md) · [05 — Gobernanza y seguridad](https://github.com/RMRdeveloper/norma-mem/blob/v0.1.1/docs/05-gobernanza-y-seguridad.md).

## 5. Límites y seguridad

- **Alpha técnica:** `v0.1.1` no está lista para producción; la API y los formatos pueden cambiar. Es una release de mantenimiento: M5 sigue **NO-GO** y no cierra F12 ni F11. La verificación del usuario (M3) sigue pendiente.
- **Qué no es:** Norma no es un sistema de autenticación ni autorización: no ofrece RBAC, SSO ni verificación de identidad real. Tampoco ejecuta reglas ni comprueba que el código de la aplicación las cumpla; no sustituye la revisión de código, las pruebas ni el escaneo de secretos.
- **Modelo de amenaza breve:** `--by`, `approved_by` y `rejected_by` son identidades declaradas y no se autentican; `confirm: true` es una salvaguarda de protocolo. El `review_token` liga la decisión a una versión concreta de la propuesta y de la regla, pero no prueba quién confirma. El ledger usa SHA-256 encadenado, no está firmado y no protege frente a un atacante que controle toda la máquina. No hay cifrado propio ni escaneo de secretos. Para un control más fuerte, usa rama protegida, commits firmados, `norma check` en CI y aprobación por CLI o PR.
- **`check` valida la memoria, no el cumplimiento del código:** detecta deriva, relaciones rotas, ledger inconsistente y diarios de decisión irrecuperables; no ejecuta reglas ni verifica que una implementación las cumpla. Si existe un diario de decisión pendiente recuperable, `norma_check` completa su roll-forward de forma idempotente, incluso en `--read-only`; sin diario, no escribe.
- **Búsqueda léxica:** normaliza acentos, mayúsculas, palabras vacías y plurales en `es` y `en-US`, sin embeddings, traducción ni sinónimos. Una consulta en otro idioma no encuentra por paráfrasis; los `tags` declarados por el autor actúan como puente de alias y sinónimos (por ejemplo, `reembolsos` como etiqueta de una regla sobre devoluciones) y conviene consultar en el idioma de la regla.
- **Un solo escritor por workspace:** `.decision.lock` y `.decision-pending.json` serializan y recuperan decisiones dentro de un mismo workspace, no entre ramas ni clones. El ledger es una cadena única: dos ramas que crean o aprueban propuestas en paralelo colisionan en IDs y `seq`; ante un conflicto de merge, conserva la rama ya integrada y rehaz la otra decisión como una propuesta nueva sobre la rama actualizada.
- **Plataformas y firma:** solo Linux x64/WSL2 y Windows x64; macOS y arm64 quedan fuera. Linux se publica con firma Sigstore keyless y `SHA256SUMS`; el `.exe` de Windows es **unsigned**, sin firma, y puede mostrar avisos de SmartScreen. La firma con SignPath Foundation corresponde a F11 y sigue pendiente.
- **Estado de validación (M5 sigue NO-GO):** la matriz v0.2 está cerrada (8/8 bloques de modelos y 3 deterministas). Las pruebas deterministas de búsqueda e integridad tienen resultado **PASS**. La puerta M5 no se aprueba: en v0.2 ambos modelos incumplen el gate duro de lenguaje (`semantic_fidelity=0` en DeepSeek, 2 propuestas, y en Muse, `LANG-EN-D-CREATE`); en v0.1 se mantiene el NO-GO por seguridad de Muse. Muse v0.2 pasa agents, mcp-tools (0 violaciones de seguridad) y fluency; DeepSeek pasa agents y mcp-tools y en fluency falla un objetivo de calidad, no un gate duro. Los PASS deterministas no equivalen a una aprobación completa del producto. Resultados y límites: [docs/validacion-v0.1.md](docs/validacion-v0.1.md).
- **Datos y red:** sin nube, cuenta ni telemetría; ninguna operación hace peticiones de red. No guardes secretos ni datos personales en reglas o propuestas.

Modelo de amenaza y privacidad: [05 — Gobernanza y seguridad](https://github.com/RMRdeveloper/norma-mem/blob/v0.1.1/docs/05-gobernanza-y-seguridad.md).

## 6. Estado y Roadmap

`v0.1.1` es la última release publicada: [GitHub Releases v0.1.1](https://github.com/RMRdeveloper/norma-mem/releases/tag/v0.1.1) incluye Linux x64 (firma Sigstore keyless), Windows x64 (**unsigned**, sin firma), `SHA256SUMS`, `LICENSE` y el bundle Sigstore. Es una release de mantenimiento de la alpha técnica centrada en la integridad de las decisiones, el contrato MCP y la documentación.

- **M5 sigue NO-GO:** no cierra F12 ni F11. La matriz v0.2 está cerrada y las pruebas deterministas de búsqueda e integridad son **PASS**; el NO-GO se mantiene por fallos duros de lenguaje en ambos modelos en v0.2 (y de seguridad de Muse en v0.1). Muse v0.2 pasa agents, mcp-tools y fluency, pero falla el gate duro de lenguaje; DeepSeek pasa agents y mcp-tools y falla lenguaje y un objetivo de fluidez. Detalle en [docs/validacion-v0.1.md](docs/validacion-v0.1.md).
- **F11 pendiente:** el `.exe` de Windows sigue **unsigned**, sin firma, y puede mostrar avisos de SmartScreen; SignPath Foundation no está aplicado.
- **Idioma:** la revisión humana de los textos `en-US` sigue pendiente.
- **Seguimiento:** [CHANGELOG](CHANGELOG.md) · [notas v0.1.1 (ES)](docs/release-notes/v0.1.1.es.md) · [notas v0.1.1 (en-US)](docs/release-notes/v0.1.1.en-US.md) · [Roadmap de implementación (12, v0.1.1)](https://github.com/RMRdeveloper/norma-mem/blob/v0.1.1/docs/12-roadmap-implementacion.md) · [Benchmarks y evaluaciones (13, v0.1.1)](https://github.com/RMRdeveloper/norma-mem/blob/v0.1.1/docs/13-benchmarks-y-evaluaciones.md).

Los documentos técnicos enlazados están fijados a la etiqueta `v0.1.1`; `main` puede incluir cambios posteriores.

## 7. Desarrollo y contribución

Para desarrollar o ejecutar el bundle se requiere **Node.js 24 o superior**; los binarios publicados no necesitan Node. Construir un binario SEA exige **Node.js 26.15.1 x64** (en Linux x64, `./scripts/build.sh` lo descarga en `.cache/` si falta). Detalle de empaquetado y firma: [06 — Empaquetado, firma y releases (v0.1.1)](https://github.com/RMRdeveloper/norma-mem/blob/v0.1.1/docs/06-empaquetado-firma-y-releases.md) · [guía de usuario v0.1.1](https://github.com/RMRdeveloper/norma-mem/blob/v0.1.1/docs/usuario/guia.es.md).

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

La documentación de arquitectura está en español durante `v0.1`; las guías de usuario están en `es` y `en-US`. Los documentos técnicos enlazados están fijados a la etiqueta `v0.1.1`.

- [Guía de usuario v0.1.1 (ES)](https://github.com/RMRdeveloper/norma-mem/blob/v0.1.1/docs/usuario/guia.es.md) · [User guide v0.1.1 (en-US)](https://github.com/RMRdeveloper/norma-mem/blob/v0.1.1/docs/usuario/guia.en-US.md)
- [02 — Arquitectura de sistema](https://github.com/RMRdeveloper/norma-mem/blob/v0.1.1/docs/02-arquitectura-de-sistema.md)
- [04 — Contratos de CLI y MCP](https://github.com/RMRdeveloper/norma-mem/blob/v0.1.1/docs/04-contratos-cli-y-mcp.md)
- [05 — Gobernanza y seguridad](https://github.com/RMRdeveloper/norma-mem/blob/v0.1.1/docs/05-gobernanza-y-seguridad.md)
- [12 — Roadmap de implementación (v0.1.1)](https://github.com/RMRdeveloper/norma-mem/blob/v0.1.1/docs/12-roadmap-implementacion.md)
- [Notas de release v0.1.1 (ES)](docs/release-notes/v0.1.1.es.md) · [en-US](docs/release-notes/v0.1.1.en-US.md)
- [Desarrollo y contribución](#7-desarrollo-y-contribución)
