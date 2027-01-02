# 06 — Empaquetado, firma y releases

**Versión:** 0.1.1 · **Fecha:** 2027-01-02 · **Estado:** estrategia de entrega y firma definida; build SEA, scripts y smoke implementados en F8 y pipeline de release ejecutado en F10. La última release publicada es [`v0.1.1`](https://github.com/RMRdeveloper/norma-mem/releases/tag/v0.1.1) (2027-01-02), release de mantenimiento de la alpha técnica con Linux/WSL firmado con Sigstore keyless y `SHA256SUMS`, y `.exe` Windows `unsigned` (sin firma; puede mostrar avisos de SmartScreen). La primera release fue `v0.1.0` (2027-01-01), conservada como historial. Versionado con Changesets (§4.4). M3 (verificación de `v0.1.1` por el usuario) pendiente; F11 (firma Windows con SignPath Foundation) en espera temporal por decisión del dueño; M5 sigue **NO-GO** y F12 no cerrada. Estado de validación: [docs/validacion-v0.1.md](validacion-v0.1.md).

## 1. Resumen ejecutivo

| Pregunta | Respuesta |
|---|---|
| ¿Qué se entrega? | Un binario único por plataforma: `norma-linux-x64` (WSL/Linux) y `norma-win-x64.exe` (Windows), más `SHA256SUMS`. Opcionalmente el bundle npm `norma-mem` con `dist/norma.cjs` (requiere Node del sistema). |
| ¿Cómo se construye? | TypeScript → bundle CJS minificado con esbuild → Node 26.15.1 LTS `--build-sea` → firma → verificación → release. |
| ¿Coste? | **USD 0** en la ruta decidida: Sigstore keyless para Linux y SignPath Foundation para Windows OSS; uso local en WSL sin firmar. |
| ¿Fácil? | WSL: minutos. Linux firmado: ~30 min de configuración de CI. Windows público: media, porque SignPath exige solicitud, requisitos y aprobación manual por release. |
| ¿macOS? | Descartado por ahora: sin Apple Developer Program ni notarización. |
| ¿Qué se firma primero? | Se firma el binario **después** de inyectar el SEA. Nunca antes. |
| ¿Primer release? | Publicado el 2027-01-01: [`v0.1.0`](https://github.com/RMRdeveloper/norma-mem/releases/tag/v0.1.0), Linux/WSL con Sigstore keyless y `SHA256SUMS`; `.exe` en CI publicado **sin firmar (`unsigned`) y etiquetado** mientras se aprueba SignPath Foundation (F11). |

## 2. Cadena de build

```mermaid
flowchart LR
    S[src/*.ts] -->|esbuild --bundle --platform=node --format=cjs --minify| B[dist/norma.cjs<br/>≈0,8 MiB]
    B -->|Node 26.15.1 Windows --build-sea| WE[dist/norma-win-x64.exe<br/>≈97 MiB]
    B -->|Node 26.15.1 Linux --build-sea| WL[dist/norma-linux-x64<br/>≈97 MiB]
    WL --> SL[Firma Sigstore keyless + SHA256SUMS]
    WE --> SW[Firma SignPath Foundation]
    SL --> R[GitHub Release]
    SW --> R
```

### 2.1 Bundle de desarrollo y de release

- Un solo punto de entrada para el binario: `src/main.ts`, punto de composición que cablea `src/cli/process.ts` y `src/mcp.ts`.
- esbuild genera `dist/norma.cjs` (CJS, Node 24+, minificado). Tamaño medido en F8: **917 784 bytes (896,3 KiB / 0,88 MiB)**; el prototipo medía 849 488 bytes (0,8 MiB).
- Dependencias empaquetadas: `@modelcontextprotocol/sdk`, `yaml`, `zod` y transitivas. El usuario final no instala nada más.
- Modo desarrollo: `npm run bundle` tarda ~0,21–0,26 s en Linux y ~0,62–0,67 s en Windows medidos en F8 (prototipo: 0,17 s); se puede ejecutar `node dist/norma.cjs ...`. Modo sin binario: publicar como paquete npm `norma-mem` (nombre disponible en el registro npm al 2027-01-01; `norma` no está disponible, pertenece a un paquete ajeno).

### 2.2 Node SEA

Configuración prevista (`sea-config.json`, generada por `scripts/build-sea.mjs` en `.cache/`):

```json
{
  "main": "dist/norma.cjs",
  "output": "dist/norma-linux-x64",
  "disableExperimentalSEAWarning": true,
  "useCodeCache": true,
  "useSnapshot": false
}
```

- **Node 26.15.1 LTS "Lithium"** (publicado 2026-12-17) es la versión de referencia del build; trae `--build-sea` oficial en un solo paso, desde Node 25.5.
- **Solo compila para la plataforma anfitriona:** el ELF Linux se produce con Node Linux (WSL o runner Ubuntu); el `.exe` con Node Windows (runner `windows-latest` o Node de Windows). El mismo `dist/norma.cjs` sirve para ambos.
- En WSL, el Node 24.18 del sistema sirve para desarrollar y probar el bundle, pero **no** para `--build-sea`; `scripts/build.sh` descarga Node 26.15.1 Linux en `.cache/` (ignorado por Git) y lo usa para compilar. `scripts/build-sea.mjs` detecta la versión y falla con error claro si se ejecuta con Node 24.
- `useCodeCache: true` con entrada CJS está soportado y se midió funcionando en el prototipo; `useSnapshot` queda en `false`.
- Los binarios SON binarios Node completos (~97 MiB en Windows y ~148 MiB en Linux; ver sección 2.4): es el precio de Node SEA, aceptado al elegir TypeScript + Node SEA.

**Scripts de build y smoke (F8):**

- `scripts/build-sea.mjs`: ejecuta `npm run bundle`, genera `.cache/sea-config.json` con `useCodeCache: true`, `useSnapshot: false` y `disableExperimentalSEAWarning: true`, y ejecuta `node --build-sea=.cache/sea-config.json`. Exige Node 26 o superior y arquitectura x64; elige `dist/norma-linux-x64` en Linux y `dist/norma-win-x64.exe` en Windows; imprime los tiempos de bundle/SEA y el tamaño resultante. Con Node 24 sale con código 1 y un mensaje que indica usar `./scripts/build.sh` o instalar Node 26.15.1.
- `scripts/build.sh` (WSL/Linux x64): si falta el Node 26.15.1 en `.cache/`, lo descarga desde `nodejs.org/dist/v26.15.1` y verifica su SHA-256 contra `SHASUMS256.txt`; ejecuta `npm ci` si no existe `node_modules`; invoca `scripts/build-sea.mjs` con ese Node. En Windows local, con Node 26.15.1 en el `PATH`, se construye con `npm ci` y `npm run build:sea`.
- `scripts/smoke-sea.mjs <ruta-al-binario>`: smoke multiplataforma de los binarios. Crea workspaces temporales y ejecuta el flujo mínimo por CLI y por MCP (JSON-RPC por stdio): `--version`, `--help` localizado, `init`, propuesta, `review`, aprobación, `search`, `show`, `context` y `check --json`; por MCP: `initialize`, `tools/list` antes de `norma_init_project` (solo `norma_init_project`) y después (10 herramientas de workspace en orden determinista), `norma_propose_change`, `norma_review_proposal`, `norma_approve_proposal` con el `review_token` devuelto y `confirm: true`, `norma_search_rules`, `norma_context` y `norma_check`. Se ejecuta en `es` y `en-US` con el proceso hijo recibiendo un `PATH` que apunta a un directorio vacío y sin variables `NORMA_*`/`NODE_*`; el propio smoke verifica que `node` no se resuelve en ese entorno.

### 2.3 Tiempos y tamaños medidos (prototipo, no producto)

Medición propia del **2027-01-01**, Windows x64, servidor MCP de prueba con el SDK oficial, `zod` y `yaml`. Mediana de 3 compilaciones en caliente (2 para `pkg`), sin chequeo de tipos. No incluye la primera descarga de herramientas. Estos números orientan la decisión; el producto final tendrá su propia medición.

| Camino | Tiempo mediano | Resultado | Tamaño |
|---|---:|---|---:|
| esbuild bundle CJS minificado | **0,17 s** | `.cjs` (requiere Node) | 0,8 MiB |
| **Node 26 `--build-sea`** | **0,32 s** | ejecutable único | 97,2 MiB |
| Bun `build --compile --minify --trim` (experimental) | 0,32 s | ejecutable único | 90,2 MiB |
| Bun `build --compile --minify` (estable) | 0,37 s | ejecutable único | 155,5 MiB |
| Bun AOT `--trim --minify` (experimental, sin cross-compile) | 1,13 s | ejecutable único | 73,2 MiB |
| Deno compile V8 `--bundle --minify` | 2,79 s | ejecutable único (cross-compile) | 80,7 MiB |
| Deno compile QuickJS | 3,79 s | falló al arrancar el MCP (panic) | 43,5 MiB |
| `@yao-pkg/pkg` Brotli | 8,94 s | ejecutable único | 90,2 MiB |
| Node 24 SEA (blob + `postject`) | 12,07 s | ejecutable único | 87,1 MiB |

- La vía antigua de Node 24 tarda ~12 s porque **10,65 s se van en `postject`**; generar el blob tarda 0,07 s y copiar Node 0,04 s. Node 26 con `--build-sea` elimina ese cuello de botella.
- Conclusión: para TypeScript + binario único, **Node 26 SEA es la vía más rápida y oficial**; esbuild es el ciclo de desarrollo más corto; el tamaño (~97 MiB) es la contrapartida frente a Go (~decenas de MiB), que no se eligió.

### 2.4 Tiempos y tamaños medidos (F8, producto)

Medición propia del **2027-01-01** en WSL2 (Ubuntu 24.04 x64) con Node **26.15.1** Linux para el ELF y Node **26.15.1** x64 de Windows ejecutado localmente sobre una copia nativa en `%TEMP%\norma-win-build` para el `.exe` (no hay cross-compile). Medianas de 3 corridas en caliente; el binario Linux también se reconstruyó desde `.cache/` vacío.

| Artefacto / paso | Tiempo medido | Resultado | Tamaño |
|---|---:|---|---:|
| `npm run bundle` (esbuild CJS minificado) | 0,22 s Linux / 0,62 s Windows | `dist/norma.cjs` | **917 784 bytes (896,3 KiB / 0,88 MiB)** |
| `node --build-sea` con `useCodeCache: true` | 5,05 s Linux / 1,49 s Windows | binario único | Linux **155 095 608 bytes (147,9 MiB)**; Windows **102 080 840 bytes (97,4 MiB)** |
| `./scripts/build.sh` con Node 26 en `.cache/` caliente (bundle + SEA) | 5,3–7,4 s Linux (mediana ≈5,3 s) | `dist/norma-linux-x64` | 147,9 MiB |
| `./scripts/build.sh` desde `.cache/` vacío (descarga + SHA-256 + extracción + bundle + SEA) | 13,05 s Linux | `dist/norma-linux-x64` | 147,9 MiB |
| Build Windows (`npm run build:sea`, Node 26 nativo; bundle + SEA) | 2,1–2,4 s (mediana ≈2,1 s) | `dist/norma-win-x64.exe` | 97,4 MiB |

- El bundle de producto crece a ~0,88 MiB frente a 0,8 MiB del prototipo. El binario Windows coincide con el orden de magnitud del prototipo (~97 MiB). El ELF Linux es mayor (~148 MiB) porque el `node` 26.15.1 Linux usado como base pesa 153 670 584 bytes (146,6 MiB), frente a 100 523 336 bytes (95,9 MiB) del `node.exe`; el SEA añade ~1–1,5 MiB de bundle/caché. La medición del prototipo de la sección 2.3 se hizo en Windows x64.
- `node --build-sea` tardó ~5 s en Linux (mediana 5,05 s; 5,47–5,66 s en compilaciones limpias) y ~1,5 s en Windows (mediana 1,49 s), por encima de los 0,32 s del prototipo; sigue siendo mucho menor que el flujo `postject` (~12 s) y no afecta al tiempo de arranque en runtime. El tamaño del ELF Linux varió unas decenas de bytes entre compilaciones (155 095 608–155 095 672 bytes, por la caché de código) y el del `.exe` se mantuvo en 102 080 840 bytes; el SHA-256 de ambos binarios varió entre compilaciones aunque el bundle fuera idéntico. Cada release deberá publicar el hash del artefacto realmente construido; no se asume reproducibilidad bit a bit del SEA.
- Smoke de binarios (`node scripts/smoke-sea.mjs <binario>`): verde para `dist/norma-linux-x64`, para `~/.local/bin/norma` (instalado en WSL) y para `dist/norma-win-x64.exe` ejecutado de forma nativa en Windows, en `es` y `en-US`, sin Node en el `PATH`. En WSL se ejecutó además el flujo manual con `PATH=~/.local/bin:/usr/bin:/bin`: `node: not found`, `init` → `propose` → `review` → `approve` → `search` → `check` con `ok: true` y `ledger_entries: 1`, y sesión MCP por stdio con las herramientas del perfil y respuestas correctas (evidencia histórica de v0.1.0; el smoke actual valida además el contrato `norma_*` y `review_token`).

## 3. Estrategia de firma y costes

### 3.1 Tabla de decisión (precios y requisitos consultados el 2027-01-01)

| Opción | Coste | Facilidad | Requisitos clave | Editor visible | Uso previsto |
|---|---|---|---|---|---|
| **Uso local en WSL / Linux sin firmar** | $0 | **Muy fácil (minutos)** | Node 26 Linux o binario liberado | — | Desarrollo y uso diario del MVP |
| **Sigstore keyless para Linux** | $0 | **Fácil** (~30 min de CI) | GitHub Actions con OIDC (`id-token: write`) | Identidad del workflow de GitHub | Release Linux: integridad y procedencia |
| **SignPath Foundation (Windows, OSS público)** | $0 | **Media** | Proyecto OSS activo, licencia OSI sin doble licencia comercial, ya publicado en el formato a firmar, binarios propios, MFA, política de firma, aprobación manual por release, solicitud aprobada | **SignPath Foundation** | Ruta recomendada para el `.exe` público |
| Certificado autofirmado + GPO (Windows interno) | $0 | Fácil | Solo equipos gestionados por GPO | Tu organización (solo si se confía en el certificado) | Alternativa si el repositorio fuera interno; **no sirve para descargas públicas** |
| Certum Open Source Code Signing in the Cloud | Desde €49/año | Media | Persona individual, proyecto público no comercial, verificación de identidad, web del proyecto | "Open Source Developer" + tu nombre | Opción si se quiere otro editor y presupuesto mínimo |
| Certificado OV comercial | ~$150–300+/año | Media | Validación de organización | Tu empresa | Solo si el proyecto deja de ser gratuito o se necesita marca propia |
| Certificado EV comercial | Superior | Media | Validación extendida | Tu empresa | **No recomendado solo para SmartScreen:** EV ya no evita el aviso de inmediato |
| Azure Artifact Signing (antes Trusted Signing) | ~$9.99/mes | Media | Organizaciones en países listados (EE. UU., Canadá, UE, Reino Unido, Australia, Nueva Zelanda, Japón, Corea del Sur, Singapur, Suiza, Noruega, Israel); individuos solo EE. UU./Canadá | Tu organización | **Descartado:** coste y elegibilidad (RD no está en la lista) |
| macOS (Apple Developer + notarización) | $99/año | Media | Apple Developer Program | — | **Descartado por el usuario** |

### 3.2 Linux / WSL: Sigstore keyless + checksums

- **Uso local:** en WSL no hace falta firmar para ejecutar un binario Linux. Para uso propio basta construir con Node 26 Linux y ejecutar.
- **Release público:** en CI, tras construir el SEA, se firma con `cosign sign-blob` sin clave gestionada (clave efímera + identidad OIDC de GitHub Actions) y se publica el **bundle** `.sigstore.json`, que incluye firma, certificado y prueba de inclusión en el registro de transparencia.
- Se publica además `SHA256SUMS` con los hashes de todos los artefactos.
- Sigstore da **integridad y procedencia verificable** del artefacto; no es code signing de Windows ni lo sustituye.
- Comando de firma en CI (implementado en `.github/workflows/release.yml`, F10):

```bash
cosign sign-blob --yes --bundle dist/norma-linux-x64.sigstore.json dist/norma-linux-x64
```

- Verificación por el usuario (con `cosign` instalado):

```bash
sha256sum -c SHA256SUMS --ignore-missing
cosign verify-blob dist/norma-linux-x64 \
  --bundle dist/norma-linux-x64.sigstore.json \
  --certificate-identity-regexp 'https://github.com/RMRdeveloper/norma-mem/.github/workflows/release.yml@refs/tags/.*' \
  --certificate-oidc-issuer 'https://token.actions.githubusercontent.com'
```

La identidad exacta del certificado queda fijada para el repositorio `RMRdeveloper/norma-mem`: regex de identidad `https://github.com/RMRdeveloper/norma-mem/.github/workflows/release.yml@refs/tags/.*` y emisor OIDC `https://token.actions.githubusercontent.com`. El propio job `build-linux` verifica la firma con `cosign verify-blob` antes de subir los artefactos; el workflow solo se ejecuta sobre tags `v*` (o `workflow_dispatch` lanzado sobre un tag `v*`). El workflow se ejecutó sobre el tag `v0.1.0` el 2027-01-01 (run `53174188464`) y publicó la release; el certificado del artefacto tiene SAN `URI:https://github.com/RMRdeveloper/norma-mem/.github/workflows/release.yml@refs/tags/v0.1.0`, emisor `sigstore-intermediate` (O = sigstore.dev), y la verificación externa en carpeta limpia con `cosign` v3.1.7 devolvió `Verified OK`.

### 3.3 Windows público: SignPath Foundation

**Qué es:** programa de firma gratuita para proyectos open source de SignPath.io. El certificado lo emite **SignPath Foundation** (no una CA al nombre del proyecto), la clave privada reside en el HSM de SignPath y la firma se ejecuta en su servicio tras aprobación humana de cada release. El editor que verán los usuarios es **"SignPath Foundation"**. SignPath no es una CA; la confianza pública del certificado se apoya en su proceso de auditoría.

**Condiciones documentadas para la suscripción gratuita (consultadas el 2027-01-01):**

- Proyecto sin malware ni programas potencialmente no deseados.
- Licencia aprobada por OSI, **sin doble licencia comercial para ningún componente** → Apache-2.0 sin licencia comercial paralela cumple.
- Sin código propietario (salvo bibliotecas del sistema).
- Proyecto activo y mantenido.
- **Ya publicado en el formato que se quiere firmar** (por eso el primer release puede ser sin firmar y la firma llega en releases posteriores).
- Funcionalidad documentada en la página de descarga o del proyecto.
- El equipo que firma es el que desarrolla y mantiene, y es dueño del repositorio.
- Solo binarios propios.
- Sin funciones diseñadas para explotar vulnerabilidades o evadir la seguridad del entorno.
- **MFA** para todos los miembros en SignPath y en el repositorio de código.
- Política de firma documentada y aprobadores designados; **cada release requiere aprobación manual** de un miembro de confianza.
- Para OSS, todos los jobs del workflow previos a la solicitud deben ejecutarse en runners hospedados por GitHub.
- Integración: instalación de la SignPath GitHub App (requerida para la evaluación del registro de auditoría) y conexión del proyecto con el sistema de build predefinido de GitHub.com.

**Cómo se integra (según la documentación de SignPath consultada):**

```yaml
- name: Subir artefacto sin firmar
  id: upload-unsigned-artifact
  uses: actions/upload-artifact@v7
  with:
    path: dist/norma-win-x64.exe

- name: Solicitar firma a SignPath Foundation
  uses: signpath/github-action-submit-signing-request@v3
  with:
    api-token: ${{ secrets.SIGNPATH_API_TOKEN }}
    organization-id: ${{ vars.SIGNPATH_ORGANIZATION_ID }}
    project-slug: ${{ vars.SIGNPATH_PROJECT_SLUG }}
    signing-policy-slug: ${{ vars.SIGNPATH_SIGNING_POLICY_SLUG }}
    github-artifact-id: ${{ steps.upload-unsigned-artifact.outputs.artifact-id }}
    wait-for-completion: true
    output-artifact-directory: dist/signed
```

- Los nombres de entradas y la versión mayor de la acción (`@v3`) son los publicados en la documentación de SignPath al 2027-01-01; se fijarán en el workflow real.
- El proyecto en SignPath necesita una **artifact configuration** que describa el `.exe` subido (el `upload-artifact` por defecto lo empaqueta en ZIP; se configurará el tipo raíz correspondiente o `archive: false` según convenga).
- Después de firmar: verificar con `signtool verify /pa /v dist/signed/norma-win-x64.exe` y solo entonces adjuntar a la release.

**Lo que SignPath no resuelve:**

- No firma antes de tener un release publicado: el primer `.exe` puede salir **sin firmar** y etiquetado como tal.
- No es instantáneo: la solicitud y cada release pasan por revisión/aprobación humana.
- No cambia el editor a tu nombre: aparece "SignPath Foundation".
- La reputación de SmartScreen se construye con el tiempo; un binario firmado puede seguir mostrando aviso al principio.

**Alternativas si se quiere otro editor en Windows:**

- **Certum Open Source Code Signing in the Cloud:** desde €49/año; solo individuos; proyecto público no comercial con web; el certificado lleva "Open Source Developer" en el nombre y "Open Source Developer" como organización; se revoca si se usa para software comercial. En la consulta del 2027-01-01 la tienda mostraba "Product is out of stock". No es opción si el proyecto se vuelve comercial.
- **Certificado autofirmado con GPO:** gratis y sencillo, pero solo para uso interno en equipos gestionados. Para descargas públicas provoca bloqueo fuerte de SmartScreen y puede ser bloqueado por antivirus.
- **OV/EV comercial:** coste anual; OV no está en el objetivo de coste $0; EV ya no da bypass inmediato de SmartScreen.

### 3.4 Regla de orden de la firma

```text
1. Construir el bundle y el SEA (inyectar el blob)
2. Firmar el binario resultante
3. Verificar la firma
4. Publicar (release, checksums, bundle Sigstore)
```

- **Nunca firmar antes de inyectar el SEA.** En la prueba con Node 24 + `postject`, la inyección posterior mostró `The signature seems corrupted!`. La documentación de Node indica firmar después de generar el ejecutable.
- Después de firmar no se toca el archivo: ni strip, ni renombrar contenido, ni reempaquetar. Se copia tal cual al release.
- El mismo orden aplica a Windows: el `.exe` firmado por SignPath es el artefacto final; no se reinyecta nada.

## 4. Pipeline CI/CD previsto (GitHub Actions)

### 4.1 `ci.yml` — en cada push y pull request

| Job | Runner | Pasos |
|---|---|---|
| `quality` (matriz) | `ubuntu-latest` y `windows-latest` | checkout, Node 24, `npm ci`, `npm run format:check`, `npm run lint`, `npm run typecheck`, `npm test` (bundle + 370 pruebas) y `npm run bundle`; `commitlint` en pull requests |
| `sea-linux` | `ubuntu-latest` | checkout, Node 26.15.1, `npm ci`, `npm run build:sea` (bundle + `--build-sea`), `node scripts/smoke-sea.mjs dist/norma-linux-x64` |
| `sea-windows` | `windows-latest` | equivalente con `node scripts/smoke-sea.mjs dist/norma-win-x64.exe` |

- Las pruebas funcionales usan `node:test` contra el bundle y un cliente MCP oficial contra `norma mcp`; el job de calidad conserva Node 24 para verificar el mínimo soportado del bundle (`engines.node >= 24`).
- Los jobs de SEA construyen con Node 26.15.1 fijado y ejecutan `scripts/smoke-sea.mjs`, que valida CLI y MCP en `es`/`en-US` con el binario arrancando sin Node externo en el `PATH`. El workflow `ci.yml` no publica artefactos ni releases; la publicación corresponde a `release.yml` (sección 4.2).

### 4.2 `release.yml` — implementado y ejecutado en F10 (primera release `v0.1.0`; última `v0.1.1`)

> **Estado (2027-01-01):** `.github/workflows/release.yml` está implementado y validado; se ejecutó sobre el tag `v0.1.0` (commit `f755e51`) en el run [53174188464](https://github.com/RMRdeveloper/norma-mem/actions/runs/53174188464), con `build-linux`, `build-windows` y `publish` en verde. La [GitHub Release `v0.1.0`](https://github.com/RMRdeveloper/norma-mem/releases/tag/v0.1.0) está publicada desde el 2027-01-01T17:37:32Z con 5 activos. M3 queda pendiente de verificación del usuario; F11/F12 siguen pendientes.
>
> **Estado actual (2027-01-02):** [`v0.1.1`](https://github.com/RMRdeveloper/norma-mem/releases/tag/v0.1.1) es la última release publicada, de mantenimiento, con Linux x64 firmado con Sigstore keyless y `SHA256SUMS`, y `.exe` Windows `unsigned`. F11 sigue en espera temporal por decisión del dueño; M3 (verificación de `v0.1.1` por el usuario) pendiente; M5 sigue **NO-GO** y F12 no cerrada.

```mermaid
flowchart TB
    T["Tag v* o workflow_dispatch sobre un tag v*"] --> BL["build-linux (ubuntu-latest)<br/>quality Node 24 + SEA Node 26.15.1 + smoke + Sigstore + SHA256SUMS"]
    T --> BW["build-windows (windows-latest)<br/>SEA Node 26.15.1 + smoke + .exe unsigned"]
    BL -->|release-linux| PUB["publish (ubuntu-latest)"]
    BW -->|release-windows-unsigned| PUB
    PUB --> REL["gh release create --verify-tag<br/>Linux + Sigstore + Windows unsigned + SHA256SUMS + LICENSE + notas bilingües"]
```

- **Disparadores:** push de tag `v*` y `workflow_dispatch`. Para una ejecución manual debe seleccionarse un tag `v*` como ref (por ejemplo `gh workflow run release.yml --ref v0.1.0`): los tres jobs comprueban al inicio que `github.ref` sea `refs/tags/v*` y fallan con mensaje claro en cualquier otra ref, para que la identidad Sigstore sea siempre `@refs/tags/<tag>`.
- **Permisos mínimos:** por defecto `contents: read`; solo `build-linux` añade `id-token: write` para Sigstore keyless; solo `publish` añade `contents: write` (y `actions: read` para descargar los artefactos del propio run). Los demás jobs no pueden escribir contenidos.
- **`build-linux` (`ubuntu-latest`):** checkout; Node 24 con `npm ci` y `npm run check` (typecheck, lint, formato, bundle y 370 pruebas); Node 26.15.1 con `npm run build:sea`; `node scripts/smoke-sea.mjs dist/norma-linux-x64`; instalación de cosign con `sigstore/cosign-installer@v3`; `cosign sign-blob --yes --bundle dist/norma-linux-x64.sigstore.json dist/norma-linux-x64`; verificación con `cosign verify-blob` contra la identidad real; `SHA256SUMS` de los artefactos Linux y subida del artefacto `release-linux`.
- **`build-windows` (`windows-latest`):** checkout; Node 26.15.1; `npm ci`; `npm run build:sea`; `node scripts/smoke-sea.mjs dist/norma-win-x64.exe`; subida del artefacto `release-windows-unsigned` (`norma-win-x64.exe`). **En `v0.1.0` el `.exe` no se firma:** se publica sin firmar y etiquetado explícitamente como `unsigned` en el nombre del job y del artefacto, en el título de la release y en las notas; SignPath queda para F11.
- **`publish` (`ubuntu-latest`):** depende de `build-linux` y `build-windows`; descarga ambos artefactos; copia `LICENSE`; regenera `SHA256SUMS` con `norma-linux-x64`, `norma-linux-x64.sigstore.json`, `norma-win-x64.exe` y `LICENSE`, y lo autoverifica con `sha256sum -c`; valida que `docs/release-notes/v0.1.0.es.md` y `v0.1.0.en-US.md` sean aptas para publicación y falla si contienen frases de release no publicada, artefactos no disponibles o autorización pendiente; compone las notas bilingües con ambos archivos; se niega a sobrescribir si `gh release view <tag>` ya existe; publica con `gh release create <tag> --verify-tag --title "Norma <tag> — Linux (Sigstore) / Windows (unsigned)" --notes-file ...` adjuntando `norma-linux-x64`, `norma-linux-x64.sigstore.json`, `norma-win-x64.exe`, `SHA256SUMS` y `LICENSE`.
- **Acciones fijadas por versión mayor:** `actions/checkout@v4`, `actions/setup-node@v4`, `actions/upload-artifact@v4`, `actions/download-artifact@v4` y `sigstore/cosign-installer@v3`, igual que en `ci.yml` (sin SHA mutable).
- **Publicación ejecutada (2027-01-01):** con autorización expresa del dueño («sigamos.») se hizo `git push origin main` (7 commits, `0347c05..f755e51`), se creó y subió el tag `v0.1.0` sobre `f755e51` y el push del tag disparó `release.yml` (run `53174188464`; no se usó `workflow_dispatch`). El CI de `main` (run `53174181771`) y el del tag (run `53174188431`) también pasaron en verde. Verificación posterior en carpeta limpia: `sha256sum -c SHA256SUMS --ignore-missing` → 4/4 `OK` y `cosign verify-blob` (cosign v3.1.7) → `Verified OK`; `Get-AuthenticodeSignature` sobre el `.exe` → `NotSigned`.
- **Secretos y variables:** Sigstore no necesita secretos propios: solo el OIDC del job Linux (`id-token: write`) y el `GITHUB_TOKEN` efímero del job `publish`. SignPath (`SIGNPATH_API_TOKEN` y variables `SIGNPATH_*`) no se usa en `v0.1.0`; se integrará en F11.
- **Protección:** tag creado por el mantenedor con MFA; rama principal protegida; `publish` usa el `GH_TOKEN` del job y falla si la release ya existe. Se puede añadir un environment con revisores para `publish` si se desea doble control.
- **Primer release (`v0.1.0`) y release actual (`v0.1.1`):** Linux firmado con Sigstore y Windows publicado **sin firmar (`unsigned`) y etiquetado**. `v0.1.1` se publicó el 2027-01-02 como release de mantenimiento con el `.exe` aún `unsigned` porque F11 quedó en espera temporal por decisión del dueño. Cuando SignPath esté activo (F11), el siguiente release llevará el `.exe` firmado; esto satisface además el requisito de "proyecto ya publicado" de SignPath Foundation.

> **Notas de release publicadas:** `docs/release-notes/v0.1.0.es.md` y `v0.1.0.en-US.md` se usaron tal cual como cuerpo de la GitHub Release (el job `publish` las concatena en ambos idiomas). No afirman que la release esté sin publicar ni que falte autorización y mantienen el aviso de que el `.exe` de Windows es `unsigned`. El job `publish` conserva la guarda que rechaza notas con frases de release no publicada, artefactos no disponibles o autorización pendiente. El cuerpo publicado tiene 224 líneas, 0 coincidencias de esas frases y coincidía byte a byte con la composición de las notas en el tag `v0.1.0` (SHA-256 `5fe1b3e9071292a6855bce8ede83bfeb426b7e4ce776faf8db0e32fb7f3d2c55`).

### 4.3 Verificación de una release por el usuario

| Plataforma | Comandos |
|---|---|
| Linux/WSL | `sha256sum -c SHA256SUMS --ignore-missing` y `cosign verify-blob ...` (sección 3.2) |
| Windows | `certutil -hashfile norma-win-x64.exe SHA256` (comparar con `SHA256SUMS`); `signtool verify /pa /v norma-win-x64.exe` solo cuando la release esté firmada por SignPath Foundation (`v0.1.1` es `unsigned`) |

**Verificación de `v0.1.0` (2027-01-01, carpeta limpia fuera del repo):** los 5 activos descargados por la API de GitHub coinciden en tamaño y SHA-256 con los declarados por la API; `sha256sum -c SHA256SUMS --ignore-missing` → 4/4 `OK`; `cosign verify-blob` (cosign v3.1.7 temporal en `/tmp`) con la identidad y el emisor de la sección 3.2 → `Verified OK`; `Get-AuthenticodeSignature` sobre `norma-win-x64.exe` → `NotSigned`. El detalle y los hashes están en [12 — RoadMap](12-roadmap-implementacion.md), sección F10.

### 4.4 Versionado con Changesets

Herramienta: `@changesets/cli` 3.2.0 como dependencia de desarrollo (requiere Node 24+ y npm 10.9+). La configuración está en [`.changeset/config.json`](../.changeset/config.json): paquete raíz privado `norma-mem`, rama base `main`, `access: "restricted"`, `changelog` por defecto (`@changesets/cli/changelog`), `format: "oxfmt"`, `commit: false`, `updateInternalDependencies: "patch"` y `privatePackages: { version: true, tag: true }` para versionar y etiquetar el paquete privado. Este flujo **no publica en npm**.

**Flujo de contribución:**

1. Cada cambio que deba figurar en el changelog añade un changeset con `npm run changeset` (interactivo) o `npm run changeset -- --empty` si no requiere bump de versión. También se puede escribir a mano un `.changeset/<slug>.md`:
   ```md
   ---
   "norma-mem": patch
   ---

   Resume the change in English.
   ```
   El resumen se escribe en inglés porque alimenta `CHANGELOG.md`; las notas oficiales bilingües siguen siendo `docs/release-notes/vX.Y.Z.es.md` y `.en-US.md`.
2. Se elige el bump semántico: `patch` para correcciones, documentación o tooling sin cambio funcional; `minor` para funcionalidad nueva compatible; `major` para cambios incompatibles. El changeset (`.changeset/*.md`) se commitea junto con el cambio.
3. `npx changeset status --allow-no-changes` muestra los changesets pendientes y el plan de versiones.

**Preparar una release (mantenedor):**

1. Partir de `main` limpio y con CI verde. Ejecutar `npm run version`: `changeset version` consume los changesets y actualiza `package.json` y `CHANGELOG.md`; `node scripts/sync-version.mjs` sincroniza `APP_VERSION` (`src/core/types.ts`), `EXPECTED_APP_VERSION` (`scripts/smoke/support.mjs`) y las expectativas de versión de `test/result.test.ts` y `test/protocol-smoke.test.ts`; y `npm install --package-lock-only --ignore-scripts --no-audit --no-fund` sincroniza `package-lock.json`.
2. Revisar el diff y ejecutar `npm run check`.
3. Crear o actualizar las notas bilingües `docs/release-notes/vX.Y.Z.es.md` y `vX.Y.Z.en-US.md` para la nueva versión. Changesets no las genera: son el cuerpo oficial de la GitHub Release y deben pasar la guarda del job `publish`.
4. Commitear (por ejemplo `chore(release): version packages` o `docs(release): vX.Y.Z`) y crear la etiqueta `vX.Y.Z`. `npm run release:tag` ejecuta `changeset publish`: al ser un paquete privado con `privatePackages.tag: true`, crea la etiqueta local `vX.Y.Z` sin publicar en npm ni hacer push. También se puede crear con `git tag vX.Y.Z`.
5. Hacer push de `main` y de la etiqueta (`git push origin main && git push origin vX.Y.Z`). El push de la etiqueta dispara `release.yml`, que construye, firma y publica la GitHub Release con los activos y las notas bilingües. `changeset publish` no hace push ni crea la GitHub Release.

`CHANGELOG.md` empieza con la historia de `0.1.0` y se actualiza en cada `npm run version`. No se usa el modo `pre` de Changesets ni la publicación en npm durante `v0.1`.

## 5. Uso rápido en WSL (flujo previsto)

Objetivo: pasar de cero a gestionar la memoria en minutos, sin firmar nada, sin tocar Windows y **sin que la persona tenga que escribir comandos**: tras una configuración inicial mínima, todo ocurre conversando con su LLM.

**Configuración inicial (una sola vez; la hace la persona o su asistente):**

1. **Obtener el binario Linux** desde la [release `v0.1.1`](https://github.com/RMRdeveloper/norma-mem/releases/tag/v0.1.1) o construirlo en WSL:
   - Descargar `norma-linux-x64` desde la release y `chmod +x`.
   - O compilar: `./scripts/build.sh` (descarga Node 26.15.1 Linux en `.cache/` si hace falta, verifica su SHA-256 contra `SHASUMS256.txt`, ejecuta `npm ci` si no hay `node_modules`, `npm run bundle` y `node --build-sea` con `.cache/sea-config.json`). Funciona en Ubuntu 24.04 x64 y muestra los tiempos y el tamaño del binario.
2. **Instalarlo en el PATH del usuario** (recomendado): `install -Dm755 dist/norma-linux-x64 ~/.local/bin/norma`. Verificar que `~/.local/bin` esté en `PATH`.
3. **Conectar el MCP en el cliente LLM:** para agentes de código usar `command: "norma", args: ["mcp", "--no-approve"]` o `--read-only` en la carpeta del workspace (documento 04, sección 5.5). El perfil completo `args: ["mcp"]` se reserva al chat de gestión de la persona. En OpenCode, Claude Code o Codex es una entrada de configuración; no hay que repetirla. Si el cliente no lanza el servidor dentro del workspace, añadir `--root /ruta/al/workspace`.

**Uso diario (solo conversación, cero CLI):**

| La persona dice en el chat | El LLM invoca | Resultado |
|---|---|---|
| "Prepara la memoria de negocio de este proyecto" | `norma_init_project` | Crea `norma/` y el bloque en `AGENTS.md` sin reiniciar el cliente |
| "Crea una regla: los descuentos manuales no superan el 15 %…" | `norma_propose_change` | Propuesta `P-0001` pendiente, sin tocar el canon |
| "Muéstrame la propuesta y el diff" | `norma_list_proposals` → `norma_review_proposal` | Resumen y diff en el chat |
| "Apruébala como <mi nombre>" | `norma_approve_proposal` con `confirm: true` y el `review_token` vigente | Regla v1 activa + entrada en el ledger |
| "Recházala porque falta dirección" | `norma_reject_proposal` con `confirm: true` y el `review_token` vigente | Propuesta rechazada + registro en el ledger |
| "Verifica la memoria" | `norma_check` | Informe de integridad |
| "¿Qué reglas tenemos sobre facturación?" | `norma_search_rules` / `norma_get_rule` | Reglas con ID y versión |

- **Varios repos en una carpeta:** abre el cliente LLM (o configura `--root`) en la carpeta madre que agrupa los repos y pide inicializar la memoria; un solo `acme/norma/` cubre todos los repos hijos, sin inicializar cada repo. Si quieres versionar la memoria compartida, `acme/norma/` puede ser su propio repositorio Git. No inicialices en una carpeta global con repos de productos no relacionados.
- **Alternativa opcional por CLI** (misma semántica, para scripts, CI o quien prefiera terminal): `norma init`, `norma propose`, `norma review P-0001`, `norma approve P-0001 --by "Tu Nombre"`, `norma check`.
- El binario Linux no firmado es suficiente para uso local en WSL.
- Para el `.exe` no se compila en WSL con Node Linux (no hay cross-compile): se construye en el runner Windows (`sea-windows`) o localmente con Node 26 de Windows (`npm ci && npm run build:sea`); la firma de Windows (cuando aplique, F11) ocurre en CI. En `v0.1.1` el `.exe` se publica sin firmar y etiquetado como `unsigned`, con aviso de SmartScreen.
- Si se usa el bundle npm (`node dist/norma.cjs`) no hace falta Node 26; basta Node 24+.

## 6. Checklist para solicitar SignPath Foundation (repo público y `v0.1.1` publicada; F11 pendiente en espera temporal)

1. Publicar el repositorio en GitHub con `LICENSE` Apache-2.0 y sin componentes propietarios ni doble licencia comercial.
2. Publicar una primera release con el `.exe` sin firmar (y el binario Linux), con documentación de descarga y funcionalidad en README.
3. Activar MFA en GitHub para todos los miembros del equipo.
4. Crear cuenta en SignPath.io con MFA; registrar la organización y el proyecto.
5. Instalar la SignPath GitHub App y darle acceso al repositorio.
6. Configurar el proyecto para usar el sistema de build predefinido GitHub.com y runners hospedados por GitHub.
7. Definir la política de firma (release signing) y los aprobadores de confianza.
8. Configurar la artifact configuration para el `.exe` de Windows (tipo de artefacto y ruta dentro del ZIP subido).
9. Guardar `SIGNPATH_API_TOKEN` como secreto y los tres slugs/ID como variables del repositorio.
10. Enviar la solicitud al programa SignPath Foundation y esperar aprobación.
11. En cada release: ejecutar el workflow, revisar la solicitud en SignPath, aprobarla manualmente, esperar el artefacto firmado, verificar con `signtool verify /pa /v` y publicar.
12. Mantener la página de descarga con la atribución que corresponda ("Free code signing provided by SignPath.io, certificate by SignPath Foundation").

## 7. Riesgos de entrega y contingencias

| Riesgo | Contingencia |
|---|---|
| SignPath tarda o rechaza la solicitud | Publicar Linux/WSL como canal principal y `.exe` sin firmar etiquetado; mejorar documentación del proyecto; evaluar Certum Open Source (€49/año) o patrocinador OSS. |
| SmartScreen sigue avisando al principio incluso firmado | Avisar en release notes; la reputación se construye con descargas; no prometer ausencia de avisos. |
| Binario de ~97 MiB | Aceptado por la decisión Node SEA; ofrecer también el bundle npm de 0,8 MiB para quienes ya tienen Node; documentar el tamaño. |
| Node SEA cambia o sigue en Stability 1.1 | Fijar Node 26.15.1 en CI y scripts; probar actualizaciones de Node en CI antes de subir versión. |
| Firma rota por reempaquetado | Orden estricto build → firmar → verificar → publicar; nunca tocar el binario tras firmar. |
| Repositorio movido o renombrado invalida identidad Sigstore | La verificación usa el nombre real del repo/workflow en la documentación de cada release; actualizar el patrón al renombrar. |
| Primer release sin `.exe` firmado genera dudas | Nombre y notas explícitas: `norma-win-x64-unsigned.exe` o nota destacada "Unsigned prerelease"; nunca presentar como firmado. |

## 8. Fuentes consultadas (todas el 2027-01-01, salvo indicación)

- **[M]** Medición propia del 2027-01-01 en Windows x64: Node 24.11.1, Node 26.15.1, Bun 1.5.0, Deno 2.9.10; servidor MCP de prueba con `@modelcontextprotocol/sdk` 1.32.3, `zod` y `yaml`; medianas de 3 corridas en caliente (2 en `pkg`).
- **[1]** *Single executable applications*. Node.js Docs. https://nodejs.org/api/single-executable-applications.html
- **[2]** *Node.js releases index* (v26.15.1, 2026-12-17, LTS "Lithium"). https://nodejs.org/dist/index.json
- **[3]** *Single-file executable*. Bun Docs. https://bun.com/docs/compiler/executables · *Smaller executables* https://bun.com/docs/compiler/size · *Ahead-of-time compilation* https://bun.com/docs/compiler/aot
- **[4]** *deno compile*. Deno Docs. https://docs.deno.com/runtime/reference/cli/compile/
- **[5]** *vercel/pkg* (archivado 2024-01-13; deprecado en 5.8.1). https://github.com/vercel/pkg · *yao-pkg/pkg*. https://github.com/yao-pkg/pkg
- **[6]** *Code signing options for Windows app developers*. Microsoft Learn. https://learn.microsoft.com/en-us/windows/apps/package-and-deploy/code-signing-options
- **[7]** *Quickstart: Set up Artifact Signing*. Microsoft Learn. https://learn.microsoft.com/en-us/azure/trusted-signing/quickstart (redirige a `/azure/artifact-signing/quickstart`)
- **[8]** *SignPath Foundation conditions for Open Source projects*. https://signpath.org/terms
- **[9]** *Free Code Signing for Open Source software*. SignPath Foundation. https://signpath.org/
- **[10]** *Trusted Build Systems: GitHub*. SignPath Docs. https://docs.signpath.io/trusted-build-systems/github
- **[11]** *Open Source Code Signing in the Cloud*. Certum Shop. https://shop.certum.eu/open-source-code-signing-on-simplysign.html
- **[12]** *Code Signing — required documents*. Certum Support. https://support.certum.eu/en/code-signing-required-documents/
- **[13]** *Signing Blobs*. Sigstore Docs. https://docs.sigstore.dev/cosign/signing/signing_with_blobs/
- **[14]** *Sigstore CI Quickstart*. Sigstore Docs. https://docs.sigstore.dev/quickstart/quickstart-ci
- **[15]** *Apple Developer Programs*. https://developer.apple.com/programs/ (solo referencia; macOS descartado)
