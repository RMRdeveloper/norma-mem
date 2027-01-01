import { CLI_OPTIONS, type CliCommandName } from "#core/types.ts";
import type { CliHelpMessages } from "#i18n/types.ts";

const general = (version: string): string =>
  `Norma ${version} — memoria local-first de reglas de negocio

Uso: norma <comando> [opciones]

Comandos:
  init      Inicializa norma/ y el bloque de AGENTS.md en la raíz del workspace
  check     Verifica la integridad de la memoria (esquemas, relaciones, ledger y deriva)
  search    Busca reglas por texto
  show      Muestra una regla por ID
  list      Lista reglas por estado
  context   Devuelve contexto de negocio para una tarea
  propose   Crea una propuesta de cambio pendiente de aprobación humana
  review    Lista propuestas o muestra una con su diff
  approve   Aprueba una propuesta y aplica la regla
  reject    Rechaza una propuesta sin modificar la regla
  mcp       Arranca el servidor MCP por stdio
  help      Muestra la ayuda general o la de un comando

Opciones globales:
  ${CLI_OPTIONS.root} <dir>         Punto de partida para resolver el workspace (o carpeta para init)
  ${CLI_OPTIONS.lang} <es|en-US>    Idioma de la interfaz (por defecto: es)
  ${CLI_OPTIONS.json}               Salida JSON en los comandos que la admiten
  ${CLI_OPTIONS.help}               Muestra esta ayuda o la del comando
  ${CLI_OPTIONS.version}            Muestra la versión

Ejemplos:
  norma init --lang es
  norma context "descuento máximo por pedido"
  norma propose --kind create --id REG-DESC-001 --title "Descuento máximo" --owner Ventas --body "Límite del 15 %."`;

const commands: Readonly<Record<CliCommandName, string>> = {
  init: `Uso: norma init [--no-agents] [--lang <es|en-US>] [--root <dir>]

Inicializa un workspace Norma en el directorio actual (o en --root): crea norma/ con config.json, README.md, rules/, proposals/ y ledger.jsonl, y añade el bloque de protocolo a AGENTS.md.

Opciones:
  --no-agents         No crea ni modifica AGENTS.md
  --lang <es|en-US>   Idioma del workspace (se guarda en config.json)
  --root <dir>        Carpeta donde inicializar (por defecto: directorio actual)
  --help              Muestra esta ayuda

Reejecutar init es idempotente: no sobrescribe config.json ni duplica el bloque de AGENTS.md.`,
  check: `Uso: norma check [--json]

Valida configuración, reglas, propuestas, ledger y relaciones.
Sale con 1 si hay errores; con 0 si no los hay (puede haber avisos).

Opciones:
  --json              Imprime el informe como un documento JSON
  --root <dir>        Punto de partida para resolver el workspace
  --lang <es|en-US>   Idioma de la interfaz
  --help              Muestra esta ayuda`,
  search: `Uso: norma search <consulta...> [--limit N] [--include-deprecated] [--json]

Busca reglas por texto con el motor léxico local.
Sale con 0 aunque no haya coincidencias.

Opciones:
  --limit N              Número máximo de resultados (1-50, por defecto 5)
  --include-deprecated   Incluye reglas deprecadas
  --json                 Imprime el resultado como JSON
  --root <dir>           Punto de partida para resolver el workspace
  --lang <es|en-US>      Idioma de la interfaz
  --help                 Muestra esta ayuda`,
  show: `Uso: norma show <id> [--json] [--raw]

Muestra los metadatos y el cuerpo de una regla activa o deprecada.

Opciones:
  --json              Imprime la regla como JSON
  --raw               Imprime el archivo tal cual (incompatible con --json)
  --root <dir>        Punto de partida para resolver el workspace
  --lang <es|en-US>   Idioma de la interfaz
  --help              Muestra esta ayuda`,
  list: `Uso: norma list [--status active|deprecated|all] [--json]

Lista reglas ordenadas por ID.

Opciones:
  --status <valor>    Filtro de estado: active (por defecto), deprecated o all
  --json              Imprime la lista como JSON
  --root <dir>        Punto de partida para resolver el workspace
  --lang <es|en-US>   Idioma de la interfaz
  --help              Muestra esta ayuda`,
  context: `Uso: norma context <tarea...> [--limit N] [--json]

Devuelve las reglas activas relevantes para una tarea en Markdown.
Sale con 0 aunque no haya coincidencias.

Opciones:
  --limit N              Número máximo de reglas (1-20, por defecto 5)
  --json                 Imprime el resultado como JSON
  --root <dir>           Punto de partida para resolver el workspace
  --lang <es|en-US>      Idioma de la interfaz
  --help                 Muestra esta ayuda`,
  propose: `Uso: norma propose --id <rule_id> --title "<título>" [opciones]

Crea una propuesta pendiente de aprobación humana. No modifica reglas ni ledger.

Opciones:
  --kind create|update|deprecate   Tipo de propuesta (por defecto: create)
  --id <rule_id>                   Regla objetivo (alias: --rule-id) (obligatorio)
  --title "<título>"               Título propuesto (obligatorio en create)
  --body "<texto>"                 Cuerpo propuesto
  --body-file <ruta|->             Lee el cuerpo de un archivo o de stdin
  --owner "<rol>"                  Responsable (obligatorio en create)
  --tags a,b                       Etiquetas separadas por coma
  --scope a,b                      Ámbito separado por coma
  --relation <tipo>:<target>       Relación tipada (repetible)
  --clear-relations                Deja vacía la lista de relaciones en update
  --source "<referencia>"          Fuente documental
  --rationale "<texto>"            Motivo de la propuesta
  --author "<nombre>"              Autor (por defecto: NORMA_AUTHOR, USER o desconocido)
  --root <dir>                     Punto de partida para resolver el workspace
  --lang <es|en-US>                Idioma de la interfaz
  --help                           Muestra esta ayuda

Si no se pasa --body ni --body-file y stdin no es una terminal, el cuerpo se lee de stdin.
Tipos de relación: depends_on, exception_to, supersedes, refines, part_of, related_to.`,
  review: `Uso: norma review [<proposal_id>] [--status pending|approved|rejected|all] [--json]

Sin ID, lista propuestas (por defecto solo las pendientes).
Con ID, muestra la ficha completa, el diff si es una actualización y los siguientes pasos.

Opciones:
  --status <valor>    Filtro al listar: pending (por defecto), approved, rejected o all
  --json              Imprime la propuesta o la lista como JSON
  --root <dir>        Punto de partida para resolver el workspace
  --lang <es|en-US>   Idioma de la interfaz
  --help              Muestra esta ayuda`,
  approve: `Uso: norma approve <proposal_id> --by "<nombre>" [--note "<texto>"]

Aprueba una propuesta pendiente: aplica la regla, anexa la entrada al ledger y marca la propuesta como approved. Solo para personas.

Opciones:
  --by "<nombre>"     Persona que aprueba (obligatorio)
  --note "<texto>"    Nota de aprobación (máximo 2000 caracteres)
  --root <dir>        Punto de partida para resolver el workspace
  --lang <es|en-US>   Idioma de la interfaz
  --help              Muestra esta ayuda`,
  reject: `Uso: norma reject <proposal_id> --by "<nombre>" [--reason "<texto>"]

Rechaza una propuesta pendiente y registra la decisión en el ledger sin modificar la regla. Solo para personas.

Opciones:
  --by "<nombre>"     Persona que rechaza (obligatorio)
  --reason "<texto>"  Motivo del rechazo (máximo 2000 caracteres)
  --root <dir>        Punto de partida para resolver el workspace
  --lang <es|en-US>   Idioma de la interfaz
  --help              Muestra esta ayuda`,
  mcp: `Uso: norma mcp [--no-approve | --read-only] [--root <dir>] [--lang <es|en-US>]

Arranca el servidor MCP por stdio. Por defecto expone todas las herramientas; --no-approve y --read-only restringen el perfil.

Opciones:
  --no-approve        Perfil sin aprobar, rechazar ni inicializar
  --read-only         Perfil de solo lectura
  --root <dir>        Carpeta de inicio para resolver o inicializar el workspace
  --lang <es|en-US>   Idioma de la interfaz
  --help              Muestra esta ayuda`,
  help: `Uso: norma help [<comando>]

Muestra la ayuda general o la de un comando.

Opciones:
  --lang <es|en-US>   Idioma de la interfaz
  --help              Muestra esta ayuda`,
};

export const esCliHelp: CliHelpMessages = { general, commands };
